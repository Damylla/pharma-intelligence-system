"""Supplier Intelligence router — spend, volume, concentration (HHI), and equivalent-SKU cost comparisons."""

from datetime import date
from typing import Optional

from fastapi import APIRouter, Query
from sqlalchemy import text

from backend.utils import clean_rows, resolve_date_range, translate_db_error
from src.database import get_app_engine

router = APIRouter(prefix="/suppliers", tags=["Supplier Intelligence"])


@router.get("")
def get_supplier_intelligence(
    start_date: Optional[date] = Query(default=None),
    end_date: Optional[date] = Query(default=None),
    reference_date: Optional[date] = Query(default=None),
):
    start, end, ref = resolve_date_range(start_date, end_date, reference_date)
    try:
        engine = get_app_engine()
        with engine.connect() as conn:
            # 1. Supplier Summary (spend, order count, units acquired, SKUs, share)
            suppliers = clean_rows(
                conn.execute(
                    text("""
                        WITH sup_agg AS (
                            SELECT
                                s.supplier_id,
                                s.supplier_name,
                                COUNT(DISTINCT pu.purchase_id) AS purchase_orders,
                                COUNT(DISTINCT pi.product_id) AS distinct_products,
                                COUNT(DISTINCT p.category_id) AS categories_covered,
                                COALESCE(SUM(pi.quantity), 0) AS units_purchased,
                                COALESCE(SUM(pi.quantity * pi.unit_cost), 0)::NUMERIC(16,2) AS total_spend,
                                ROUND(
                                    COALESCE(SUM(pi.quantity * pi.unit_cost), 0) / NULLIF(SUM(pi.quantity), 0),
                                    2
                                ) AS weighted_avg_unit_cost
                            FROM suppliers s
                            LEFT JOIN purchases pu
                                ON pu.supplier_id = s.supplier_id
                               AND (pu.purchased_at AT TIME ZONE 'Europe/Istanbul')::DATE BETWEEN :s AND :e
                            LEFT JOIN purchase_items pi ON pi.purchase_id = pu.purchase_id
                            LEFT JOIN products p ON p.product_id = pi.product_id
                            GROUP BY s.supplier_id, s.supplier_name
                        )
                        SELECT
                            *,
                            COALESCE(ROUND(total_spend / NULLIF(SUM(total_spend) OVER (), 0) * 100, 2), 0) AS spend_share_pct
                        FROM sup_agg
                        ORDER BY total_spend DESC
                    """),
                    {"s": start, "e": end},
                ).mappings().all()
            )

            # 2. Monthly Procurement Expenditure Trend
            monthly_spend = clean_rows(
                conn.execute(
                    text("""
                        SELECT
                            TO_CHAR(DATE_TRUNC('month', pu.purchased_at AT TIME ZONE 'Europe/Istanbul'), 'YYYY-MM') AS month,
                            COUNT(DISTINCT pu.purchase_id) AS purchase_orders,
                            SUM(pi.quantity) AS units_purchased,
                            SUM(pi.quantity * pi.unit_cost)::NUMERIC(16,2) AS total_spend
                        FROM purchases pu
                        JOIN purchase_items pi ON pi.purchase_id = pu.purchase_id
                        WHERE (pu.purchased_at AT TIME ZONE 'Europe/Istanbul')::DATE BETWEEN :s AND :e
                        GROUP BY DATE_TRUNC('month', pu.purchased_at AT TIME ZONE 'Europe/Istanbul')
                        ORDER BY DATE_TRUNC('month', pu.purchased_at AT TIME ZONE 'Europe/Istanbul')
                    """),
                    {"s": start, "e": end},
                ).mappings().all()
            )

            # 3. Apples-to-Apples Historical Unit Cost Comparison (BR-044: same product across >= 2 suppliers)
            cost_comparisons = clean_rows(
                conn.execute(
                    text("""
                        WITH sku_sup AS (
                            SELECT
                                p.product_id,
                                p.product_name,
                                c.category_name,
                                s.supplier_name,
                                COUNT(*) AS batch_count,
                                SUM(pi.quantity) AS units_bought,
                                ROUND(SUM(pi.quantity * pi.unit_cost) / NULLIF(SUM(pi.quantity), 0), 2) AS avg_unit_cost
                            FROM purchase_items pi
                            JOIN purchases pu ON pu.purchase_id = pi.purchase_id
                            JOIN suppliers s ON s.supplier_id = pu.supplier_id
                            JOIN products p ON p.product_id = pi.product_id
                            JOIN categories c ON c.category_id = p.category_id
                            WHERE (pu.purchased_at AT TIME ZONE 'Europe/Istanbul')::DATE BETWEEN :s AND :e
                            GROUP BY p.product_id, p.product_name, c.category_name, s.supplier_name
                        ),
                        multi_sup AS (
                            SELECT
                                product_id,
                                product_name,
                                category_name,
                                COUNT(*) AS supplier_count,
                                MIN(avg_unit_cost) AS lowest_cost,
                                MAX(avg_unit_cost) AS highest_cost,
                                SUM(units_bought) AS total_units
                            FROM sku_sup
                            GROUP BY product_id, product_name, category_name
                            HAVING COUNT(*) >= 2
                        )
                        SELECT
                            m.product_id,
                            m.product_name,
                            m.category_name,
                            m.supplier_count,
                            m.total_units,
                            m.lowest_cost,
                            m.highest_cost,
                            ROUND((m.highest_cost - m.lowest_cost) / NULLIF(m.lowest_cost, 0) * 100, 2) AS cost_spread_pct,
                            (SELECT ss.supplier_name FROM sku_sup ss WHERE ss.product_id = m.product_id ORDER BY ss.avg_unit_cost ASC LIMIT 1) AS lowest_cost_supplier,
                            (SELECT ss.supplier_name FROM sku_sup ss WHERE ss.product_id = m.product_id ORDER BY ss.avg_unit_cost DESC LIMIT 1) AS highest_cost_supplier
                        FROM multi_sup m
                        ORDER BY (m.highest_cost - m.lowest_cost) * m.total_units DESC
                        LIMIT 60
                    """),
                    {"s": start, "e": end},
                ).mappings().all()
            )

            # 4. Supplier-Category Spend Breakdown (Top pairings)
            supplier_categories = clean_rows(
                conn.execute(
                    text("""
                        SELECT
                            s.supplier_name,
                            c.category_name,
                            COUNT(DISTINCT pu.purchase_id) AS orders,
                            SUM(pi.quantity) AS units_purchased,
                            SUM(pi.quantity * pi.unit_cost)::NUMERIC(16,2) AS spend
                        FROM purchases pu
                        JOIN suppliers s ON s.supplier_id = pu.supplier_id
                        JOIN purchase_items pi ON pi.purchase_id = pu.purchase_id
                        JOIN products p ON p.product_id = pi.product_id
                        JOIN categories c ON c.category_id = p.category_id
                        WHERE (pu.purchased_at AT TIME ZONE 'Europe/Istanbul')::DATE BETWEEN :s AND :e
                        GROUP BY s.supplier_name, c.category_name
                        ORDER BY spend DESC
                        LIMIT 45
                    """),
                    {"s": start, "e": end},
                ).mappings().all()
            )

        total_spend = round(sum(float(s["total_spend"]) for s in suppliers), 2)
        total_orders = sum(int(s["purchase_orders"]) for s in suppliers)
        total_units = sum(int(s["units_purchased"]) for s in suppliers)
        # Herfindahl-Hirschman Index (0..10,000) measuring supplier spend concentration
        hhi = round(sum((float(s["spend_share_pct"]) ** 2) for s in suppliers), 1)
        top3_share = round(sum(float(s["spend_share_pct"]) for s in suppliers[:3]), 2)

        return {
            "meta": {
                "start_date": start.isoformat(),
                "end_date": end.isoformat(),
                "reference_date": ref.isoformat(),
                "schema_scope_note": (
                    "Metrics are derived strictly from purchases, purchase_items, products, and suppliers. "
                    "Lead time, on-time delivery, and defect-return rates are intentionally excluded because "
                    "those attributes are outside the relational schema."
                ),
            },
            "kpis": {
                "total_spend": total_spend,
                "total_orders": total_orders,
                "total_units": total_units,
                "active_suppliers": sum(1 for s in suppliers if int(s["purchase_orders"]) > 0),
                "hhi_concentration": hhi,
                "top3_spend_share_pct": top3_share,
            },
            "suppliers": suppliers,
            "monthly_spend": monthly_spend,
            "cost_comparisons": cost_comparisons,
            "supplier_categories": supplier_categories,
        }
    except Exception as exc:
        raise translate_db_error(exc) from exc
