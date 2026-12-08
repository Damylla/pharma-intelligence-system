"""Expiry & Stock Risk router — distinguishes Expired, Near-Expiry, Low-Stock, Out-of-Stock, Inactive & Slow Stock."""

from datetime import date
from typing import Optional

from fastapi import APIRouter, Query
from sqlalchemy import text

from backend.utils import clean_rows, resolve_reference_date, translate_db_error
from src.database import get_app_engine

router = APIRouter(prefix="/risk", tags=["Expiry & Stock Risk"])


@router.get("")
def get_expiry_and_stock_risk(
    reference_date: Optional[date] = Query(default=None),
    near_expiry_days: int = Query(default=30, ge=7, le=180),
    slow_moving_days: int = Query(default=90, ge=30, le=365),
):
    ref = resolve_reference_date(reference_date)
    try:
        engine = get_app_engine()
        with engine.connect() as conn:
            # 1. Batch-level Expiry Risk (Expired + Near-Expiry within configurable window)
            expiry_batches = clean_rows(
                conn.execute(
                    text("""
                        SELECT
                            ib.batch_id,
                            p.product_id,
                            p.product_name,
                            p.barcode,
                            c.category_name,
                            s.supplier_name,
                            pi.lot_number,
                            pi.expiry_date,
                            (pi.expiry_date - :ref) AS days_until_expiry,
                            ib.quantity_on_hand,
                            pi.unit_cost,
                            (ib.quantity_on_hand * pi.unit_cost)::NUMERIC(16,2) AS financial_exposure,
                            p.is_active,
                            CASE
                                WHEN pi.expiry_date < :ref THEN 'Expired'
                                WHEN pi.expiry_date <= :ref + :near_days THEN 'Near Expiry'
                                WHEN pi.expiry_date <= :ref + (:near_days * 3) THEN 'Watchlist'
                                ELSE 'Healthy'
                            END AS risk_bucket
                        FROM inventory_batches ib
                        JOIN purchase_items pi ON ib.purchase_item_id = pi.purchase_item_id
                        JOIN products p ON pi.product_id = p.product_id
                        JOIN categories c ON p.category_id = c.category_id
                        JOIN purchases pu ON pi.purchase_id = pu.purchase_id
                        JOIN suppliers s ON pu.supplier_id = s.supplier_id
                        WHERE ib.quantity_on_hand > 0
                          AND pi.expiry_date <= :ref + (:near_days * 3)
                        ORDER BY pi.expiry_date ASC, financial_exposure DESC
                    """),
                    {"ref": ref, "near_days": near_expiry_days},
                ).mappings().all()
            )

            # 2. Category Financial Exposure Breakdown
            category_exposure = clean_rows(
                conn.execute(
                    text("""
                        SELECT
                            c.category_name,
                            COALESCE(SUM(CASE WHEN pi.expiry_date < :ref THEN ib.quantity_on_hand * pi.unit_cost ELSE 0 END), 0)::NUMERIC(16,2) AS expired_value,
                            COALESCE(SUM(CASE WHEN pi.expiry_date >= :ref AND pi.expiry_date <= :ref + :near_days THEN ib.quantity_on_hand * pi.unit_cost ELSE 0 END), 0)::NUMERIC(16,2) AS near_expiry_value,
                            COUNT(ib.batch_id) FILTER (WHERE pi.expiry_date < :ref) AS expired_batches,
                            COUNT(ib.batch_id) FILTER (WHERE pi.expiry_date >= :ref AND pi.expiry_date <= :ref + :near_days) AS near_expiry_batches
                        FROM categories c
                        JOIN products p ON p.category_id = c.category_id
                        JOIN purchase_items pi ON pi.product_id = p.product_id
                        JOIN inventory_batches ib ON ib.purchase_item_id = pi.purchase_item_id
                        WHERE ib.quantity_on_hand > 0
                        GROUP BY c.category_name
                        HAVING SUM(CASE WHEN pi.expiry_date <= :ref + :near_days THEN ib.quantity_on_hand ELSE 0 END) > 0
                        ORDER BY (
                            COALESCE(SUM(CASE WHEN pi.expiry_date < :ref THEN ib.quantity_on_hand * pi.unit_cost ELSE 0 END), 0)
                            + COALESCE(SUM(CASE WHEN pi.expiry_date >= :ref AND pi.expiry_date <= :ref + :near_days THEN ib.quantity_on_hand * pi.unit_cost ELSE 0 END), 0)
                        ) DESC
                    """),
                    {"ref": ref, "near_days": near_expiry_days},
                ).mappings().all()
            )

            # 3. Stock Status Risk Products (Out of Stock, Low Stock, Inactive)
            stock_risks = clean_rows(
                conn.execute(
                    text("""
                        WITH avail AS (
                            SELECT
                                p.product_id,
                                p.barcode,
                                p.product_name,
                                c.category_name,
                                p.minimum_stock,
                                p.selling_price,
                                p.is_active,
                                COALESCE(SUM(ib.quantity_on_hand), 0) AS physical_stock,
                                COALESCE(SUM(CASE WHEN p.is_active AND pi.expiry_date >= :ref THEN ib.quantity_on_hand ELSE 0 END), 0) AS available_stock,
                                COALESCE(SUM(ib.quantity_on_hand * pi.unit_cost), 0)::NUMERIC(16,2) AS physical_value
                            FROM products p
                            JOIN categories c ON c.category_id = p.category_id
                            LEFT JOIN purchase_items pi ON pi.product_id = p.product_id
                            LEFT JOIN inventory_batches ib ON ib.purchase_item_id = pi.purchase_item_id
                            GROUP BY p.product_id, p.barcode, p.product_name, c.category_name, p.minimum_stock, p.selling_price, p.is_active
                        )
                        SELECT
                            *,
                            GREATEST(minimum_stock - available_stock, 0) AS stock_deficit,
                            CASE
                                WHEN NOT is_active THEN 'Inactive'
                                WHEN available_stock = 0 THEN 'Out of Stock'
                                WHEN available_stock < minimum_stock THEN 'Low Stock'
                                ELSE 'Healthy'
                            END AS stock_status
                        FROM avail
                        WHERE (NOT is_active) OR available_stock < minimum_stock
                        ORDER BY
                            CASE
                                WHEN is_active AND available_stock = 0 THEN 1
                                WHEN is_active AND available_stock < minimum_stock THEN 2
                                ELSE 3
                            END,
                            stock_deficit DESC,
                            physical_value DESC
                    """),
                    {"ref": ref},
                ).mappings().all()
            )

            # 4. Slow-Moving & Unsold Active Products (FR-012 & FR-031)
            slow_moving = clean_rows(
                conn.execute(
                    text("""
                        WITH stock_now AS (
                            SELECT
                                p.product_id,
                                p.product_name,
                                p.barcode,
                                c.category_name,
                                COALESCE(SUM(CASE WHEN pi.expiry_date >= :ref THEN ib.quantity_on_hand ELSE 0 END), 0) AS available_stock,
                                COALESCE(SUM(CASE WHEN pi.expiry_date >= :ref THEN ib.quantity_on_hand * pi.unit_cost ELSE 0 END), 0)::NUMERIC(16,2) AS tied_capital
                            FROM products p
                            JOIN categories c ON c.category_id = p.category_id
                            LEFT JOIN purchase_items pi ON pi.product_id = p.product_id
                            LEFT JOIN inventory_batches ib ON ib.purchase_item_id = pi.purchase_item_id
                            WHERE p.is_active = TRUE
                            GROUP BY p.product_id, p.product_name, p.barcode, c.category_name
                        ),
                        recent AS (
                            SELECT
                                product_id,
                                SUM(quantity) AS units_sold_window,
                                MAX(sale_date) AS last_sale_date
                            FROM vw_sales_details
                            WHERE sale_date BETWEEN (:ref - :slow_days) AND :ref
                            GROUP BY product_id
                        )
                        SELECT
                            s.product_id,
                            s.product_name,
                            s.barcode,
                            s.category_name,
                            s.available_stock,
                            s.tied_capital,
                            COALESCE(r.units_sold_window, 0) AS units_sold_window,
                            r.last_sale_date
                        FROM stock_now s
                        LEFT JOIN recent r ON r.product_id = s.product_id
                        WHERE s.available_stock > 0 AND COALESCE(r.units_sold_window, 0) <= 2
                        ORDER BY COALESCE(r.units_sold_window, 0) ASC, s.tied_capital DESC
                        LIMIT 60
                    """),
                    {"ref": ref, "slow_days": slow_moving_days},
                ).mappings().all()
            )

        expired_list = [b for b in expiry_batches if b["risk_bucket"] == "Expired"]
        near_list = [b for b in expiry_batches if b["risk_bucket"] == "Near Expiry"]
        inactive_list = [p for p in stock_risks if p["stock_status"] == "Inactive"]

        summary = {
            "expired_batches": len(expired_list),
            "expired_units": sum(int(b["quantity_on_hand"]) for b in expired_list),
            "expired_value": round(sum(float(b["financial_exposure"]) for b in expired_list), 2),
            "near_expiry_batches": len(near_list),
            "near_expiry_units": sum(int(b["quantity_on_hand"]) for b in near_list),
            "near_expiry_value": round(sum(float(b["financial_exposure"]) for b in near_list), 2),
            "out_of_stock_count": sum(1 for p in stock_risks if p["stock_status"] == "Out of Stock"),
            "low_stock_count": sum(1 for p in stock_risks if p["stock_status"] == "Low Stock"),
            "inactive_count": len(inactive_list),
            "inactive_physical_value": round(sum(float(p["physical_value"]) for p in inactive_list), 2),
            "slow_moving_count": len(slow_moving),
            "slow_moving_capital": round(sum(float(p["tied_capital"]) for p in slow_moving), 2),
        }

        return {
            "meta": {
                "reference_date": ref.isoformat(),
                "near_expiry_days": near_expiry_days,
                "slow_moving_days": slow_moving_days,
                "thresholds_explanation": {
                    "expired": f"expiry_date < {ref.isoformat()}",
                    "near_expiry": f"{ref.isoformat()} <= expiry_date <= {ref.isoformat()} + {near_expiry_days} days",
                    "low_stock": "active product with 0 < available_stock < minimum_stock",
                    "out_of_stock": "active product with available_stock = 0",
                    "inactive": "products.is_active = FALSE (ineligible for new sales)",
                },
            },
            "summary": summary,
            "expiry_batches": expiry_batches,
            "category_exposure": category_exposure,
            "stock_risks": stock_risks,
            "slow_moving": slow_moving,
        }
    except Exception as exc:
        raise translate_db_error(exc) from exc
