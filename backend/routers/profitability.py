"""Profitability Analytics router — strictly uses historical transaction unit_price and unit_cost snapshots."""

from datetime import date
from typing import Optional

from fastapi import APIRouter, Query
from sqlalchemy import text

from backend.utils import clean_rows, resolve_date_range, translate_db_error
from src.database import get_app_engine

router = APIRouter(prefix="/profitability", tags=["Profitability Analytics"])


@router.get("")
def get_profitability_analytics(
    start_date: Optional[date] = Query(default=None),
    end_date: Optional[date] = Query(default=None),
    reference_date: Optional[date] = Query(default=None),
):
    start, end, ref = resolve_date_range(start_date, end_date, reference_date)
    try:
        engine = get_app_engine()
        with engine.connect() as conn:
            # 1. Headline Historical Profitability (BR-033 to BR-036, BR-041)
            kpi = dict(
                conn.execute(
                    text("""
                        SELECT
                            COALESCE(SUM(revenue), 0)::NUMERIC(16,2) AS revenue,
                            COALESCE(SUM(cogs), 0)::NUMERIC(16,2) AS cogs,
                            COALESCE(SUM(gross_profit), 0)::NUMERIC(16,2) AS gross_profit,
                            COALESCE(ROUND(SUM(gross_profit) / NULLIF(SUM(revenue), 0) * 100, 2), 0) AS gross_margin_pct,
                            COALESCE(SUM(quantity), 0) AS units_sold,
                            COUNT(DISTINCT sale_id) AS transactions
                        FROM vw_sales_details
                        WHERE sale_date BETWEEN :s AND :e
                    """),
                    {"s": start, "e": end},
                ).mappings().one()
            )

            # 2. Monthly Profitability & Margin Trajectory
            monthly = clean_rows(
                conn.execute(
                    text("""
                        SELECT
                            TO_CHAR(DATE_TRUNC('month', sale_date), 'YYYY-MM') AS month,
                            SUM(revenue)::NUMERIC(16,2) AS revenue,
                            SUM(cogs)::NUMERIC(16,2) AS cogs,
                            SUM(gross_profit)::NUMERIC(16,2) AS gross_profit,
                            ROUND(SUM(gross_profit) / NULLIF(SUM(revenue), 0) * 100, 2) AS gross_margin_pct
                        FROM vw_sales_details
                        WHERE sale_date BETWEEN :s AND :e
                        GROUP BY DATE_TRUNC('month', sale_date)
                        ORDER BY DATE_TRUNC('month', sale_date)
                    """),
                    {"s": start, "e": end},
                ).mappings().all()
            )

            # 3. Category Profitability & Profit Contribution Share
            categories = clean_rows(
                conn.execute(
                    text("""
                        SELECT
                            category_name,
                            COUNT(DISTINCT product_id) AS active_skus,
                            SUM(quantity) AS units_sold,
                            SUM(revenue)::NUMERIC(16,2) AS revenue,
                            SUM(cogs)::NUMERIC(16,2) AS cogs,
                            SUM(gross_profit)::NUMERIC(16,2) AS gross_profit,
                            ROUND(SUM(gross_profit) / NULLIF(SUM(revenue), 0) * 100, 2) AS gross_margin_pct,
                            ROUND(SUM(gross_profit) / NULLIF(SUM(SUM(gross_profit)) OVER (), 0) * 100, 2) AS profit_share_pct
                        FROM vw_sales_details
                        WHERE sale_date BETWEEN :s AND :e
                        GROUP BY category_name
                        ORDER BY gross_profit DESC
                    """),
                    {"s": start, "e": end},
                ).mappings().all()
            )

            # 4. Product Profitability Table (also shows historical vs current price proof!)
            products = clean_rows(
                conn.execute(
                    text("""
                        WITH prod_perf AS (
                            SELECT
                                vsd.product_id,
                                vsd.product_name,
                                vsd.category_name,
                                p.selling_price AS current_catalog_price,
                                ROUND(AVG(vsd.unit_price), 2) AS avg_historical_price,
                                ROUND(AVG(vsd.unit_cost), 2) AS avg_historical_cost,
                                SUM(vsd.quantity) AS units_sold,
                                SUM(vsd.revenue)::NUMERIC(16,2) AS revenue,
                                SUM(vsd.cogs)::NUMERIC(16,2) AS cogs,
                                SUM(vsd.gross_profit)::NUMERIC(16,2) AS gross_profit,
                                ROUND(SUM(vsd.gross_profit) / NULLIF(SUM(vsd.revenue), 0) * 100, 2) AS gross_margin_pct
                            FROM vw_sales_details vsd
                            JOIN products p ON p.product_id = vsd.product_id
                            WHERE vsd.sale_date BETWEEN :s AND :e
                            GROUP BY vsd.product_id, vsd.product_name, vsd.category_name, p.selling_price
                        )
                        SELECT
                            *,
                            ROUND(gross_profit / NULLIF(SUM(gross_profit) OVER (), 0) * 100, 3) AS profit_contribution_pct
                        FROM prod_perf
                        ORDER BY gross_profit DESC
                        LIMIT 150
                    """),
                    {"s": start, "e": end},
                ).mappings().all()
            )

        return {
            "meta": {
                "start_date": start.isoformat(),
                "end_date": end.isoformat(),
                "reference_date": ref.isoformat(),
                "methodology_note": (
                    "All revenue, COGS, and gross profit figures use preserved historical "
                    "sale_items.unit_price and sale_items.unit_cost snapshots rather than current catalog prices."
                ),
            },
            "kpis": {k: float(v) if k not in ("units_sold", "transactions") else int(v) for k, v in kpi.items()},
            "monthly": monthly,
            "categories": categories,
            "products": products,
        }
    except Exception as exc:
        raise translate_db_error(exc) from exc
