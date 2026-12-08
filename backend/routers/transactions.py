"""Transaction Center router — atomic multi-product register_purchase and FEFO register_sale with live preview."""

from datetime import date, datetime
import json
from typing import Optional

from fastapi import APIRouter, Query
from sqlalchemy import text

from backend.schemas import PurchaseCreateRequest, SaleCreateRequest
from backend.utils import ISTANBUL_TZ, clean_rows, istanbul_today, resolve_reference_date, translate_db_error
from src.database import get_app_engine

router = APIRouter(prefix="/transactions", tags=["Transaction Center"])


@router.get("/recent")
def get_recent_transactions(limit: int = Query(default=25, ge=5, le=100)):
    try:
        engine = get_app_engine()
        with engine.connect() as conn:
            recent_sales = clean_rows(
                conn.execute(
                    text("""
                        SELECT
                            s.sale_id,
                            s.sold_at,
                            COUNT(DISTINCT pi.product_id) AS distinct_products,
                            COUNT(si.sale_item_id) AS batch_allocations,
                            SUM(si.quantity) AS total_units,
                            SUM(si.quantity * si.unit_price)::NUMERIC(16,2) AS total_revenue,
                            SUM(si.quantity * si.unit_cost)::NUMERIC(16,2) AS total_cogs,
                            SUM(si.quantity * (si.unit_price - si.unit_cost))::NUMERIC(16,2) AS gross_profit
                        FROM sales s
                        JOIN sale_items si ON si.sale_id = s.sale_id
                        JOIN inventory_batches ib ON ib.batch_id = si.batch_id
                        JOIN purchase_items pi ON pi.purchase_item_id = ib.purchase_item_id
                        GROUP BY s.sale_id, s.sold_at
                        ORDER BY s.sold_at DESC, s.sale_id DESC
                        LIMIT :lim
                    """),
                    {"lim": limit},
                ).mappings().all()
            )

            recent_purchases = clean_rows(
                conn.execute(
                    text("""
                        SELECT
                            pu.purchase_id,
                            pu.purchased_at,
                            s.supplier_name,
                            COUNT(pi.purchase_item_id) AS batch_count,
                            SUM(pi.quantity) AS total_units,
                            SUM(pi.quantity * pi.unit_cost)::NUMERIC(16,2) AS total_cost
                        FROM purchases pu
                        JOIN suppliers s ON s.supplier_id = pu.supplier_id
                        JOIN purchase_items pi ON pi.purchase_id = pu.purchase_id
                        GROUP BY pu.purchase_id, pu.purchased_at, s.supplier_name
                        ORDER BY pu.purchased_at DESC, pu.purchase_id DESC
                        LIMIT :lim
                    """),
                    {"lim": limit},
                ).mappings().all()
            )

            recent_movements = clean_rows(
                conn.execute(
                    text("""
                        SELECT
                            sm.movement_id,
                            sm.movement_at,
                            sm.movement_type,
                            sm.quantity_change,
                            sm.batch_id,
                            pi.lot_number,
                            p.product_name,
                            p.barcode
                        FROM stock_movements sm
                        JOIN inventory_batches ib ON ib.batch_id = sm.batch_id
                        JOIN purchase_items pi ON pi.purchase_item_id = ib.purchase_item_id
                        JOIN products p ON p.product_id = pi.product_id
                        ORDER BY sm.movement_at DESC, sm.movement_id DESC
                        LIMIT :lim
                    """),
                    {"lim": limit},
                ).mappings().all()
            )

        return {
            "recent_sales": recent_sales,
            "recent_purchases": recent_purchases,
            "recent_movements": recent_movements,
        }
    except Exception as exc:
        raise translate_db_error(exc) from exc


@router.post("/sales/preview")
def preview_fefo_sale(payload: SaleCreateRequest):
    """Simulate FEFO batch allocation read-only so pharmacy staff see exact batches & totals before committing."""
    sold_at = payload.sold_at or datetime.now(ISTANBUL_TZ)
    if sold_at.tzinfo is None:
        sold_at = sold_at.replace(tzinfo=ISTANBUL_TZ)
    sale_date = sold_at.astimezone(ISTANBUL_TZ).date()

    try:
        engine = get_app_engine()
        lines = []
        total_revenue = 0.0
        total_cogs = 0.0
        can_commit = True
        issues = []

        with engine.connect() as conn:
            for item in payload.items:
                prod = conn.execute(
                    text("""
                        SELECT product_id, product_name, barcode, selling_price, is_active
                        FROM products WHERE product_id = :pid
                    """),
                    {"pid": item.product_id},
                ).mappings().first()

                if not prod:
                    can_commit = False
                    issues.append(f"Product ID {item.product_id} does not exist.")
                    continue

                if not prod["is_active"]:
                    can_commit = False
                    issues.append(f"{prod['product_name']} is inactive and cannot be sold.")

                batches = conn.execute(
                    text("""
                        SELECT
                            ib.batch_id,
                            pi.lot_number,
                            pi.expiry_date,
                            ib.quantity_on_hand,
                            pi.unit_cost
                        FROM inventory_batches ib
                        JOIN purchase_items pi ON ib.purchase_item_id = pi.purchase_item_id
                        JOIN purchases pu ON pi.purchase_id = pu.purchase_id
                        WHERE pi.product_id = :pid
                          AND ib.quantity_on_hand > 0
                          AND pi.expiry_date >= :sdate
                          AND pu.purchased_at <= :sold_at
                        ORDER BY pi.expiry_date ASC, ib.batch_id ASC
                    """),
                    {"pid": item.product_id, "sdate": sale_date, "sold_at": sold_at},
                ).mappings().all()

                remaining = item.quantity
                allocations = []
                price = float(prod["selling_price"])
                for b in batches:
                    if remaining == 0:
                        break
                    take = min(remaining, int(b["quantity_on_hand"]))
                    cost = float(b["unit_cost"])
                    allocations.append(
                        {
                            "batch_id": int(b["batch_id"]),
                            "lot_number": b["lot_number"],
                            "expiry_date": b["expiry_date"].isoformat(),
                            "allocated_quantity": take,
                            "unit_price": price,
                            "unit_cost": cost,
                            "line_revenue": round(take * price, 2),
                            "line_cogs": round(take * cost, 2),
                        }
                    )
                    total_revenue += take * price
                    total_cogs += take * cost
                    remaining -= take

                if remaining > 0:
                    can_commit = False
                    issues.append(
                        f"Insufficient eligible stock for {prod['product_name']}: "
                        f"requested {item.quantity}, short by {remaining} unit(s)."
                    )

                lines.append(
                    {
                        "product_id": int(prod["product_id"]),
                        "product_name": prod["product_name"],
                        "barcode": prod["barcode"],
                        "is_active": bool(prod["is_active"]),
                        "requested_quantity": item.quantity,
                        "shortage": remaining,
                        "unit_price": price,
                        "allocations": allocations,
                    }
                )

        return {
            "sold_at": sold_at.isoformat(),
            "can_commit": can_commit,
            "issues": issues,
            "total_revenue": round(total_revenue, 2),
            "total_cogs": round(total_cogs, 2),
            "estimated_gross_profit": round(total_revenue - total_cogs, 2),
            "lines": lines,
        }
    except Exception as exc:
        raise translate_db_error(exc) from exc


@router.post("/sales", status_code=201)
def create_sale(payload: SaleCreateRequest):
    """Execute atomic multi-product FEFO sale via PostgreSQL register_sale()."""
    sold_at = payload.sold_at or datetime.now(ISTANBUL_TZ)
    if sold_at.tzinfo is None:
        sold_at = sold_at.replace(tzinfo=ISTANBUL_TZ)

    items_json = json.dumps(
        [{"product_id": i.product_id, "quantity": i.quantity} for i in payload.items]
    )
    try:
        engine = get_app_engine()
        with engine.begin() as conn:
            sale_id = conn.execute(
                text("SELECT register_sale(CAST(:items AS JSONB), :sold_at)"),
                {"items": items_json, "sold_at": sold_at},
            ).scalar_one()

            summary = dict(
                conn.execute(
                    text("""
                        SELECT
                            COUNT(sale_item_id) AS allocated_batches,
                            SUM(quantity) AS total_units,
                            SUM(revenue)::NUMERIC(16,2) AS total_revenue,
                            SUM(cogs)::NUMERIC(16,2) AS total_cogs,
                            SUM(gross_profit)::NUMERIC(16,2) AS gross_profit
                        FROM vw_sales_details
                        WHERE sale_id = :sid
                    """),
                    {"sid": sale_id},
                ).mappings().one()
            )

        return {
            "sale_id": int(sale_id),
            "sold_at": sold_at.isoformat(),
            "allocated_batches": int(summary["allocated_batches"]),
            "total_units": int(summary["total_units"]),
            "total_revenue": float(summary["total_revenue"]),
            "total_cogs": float(summary["total_cogs"]),
            "gross_profit": float(summary["gross_profit"]),
            "message": f"Sale #{sale_id} committed atomically with FEFO batch allocation.",
        }
    except Exception as exc:
        raise translate_db_error(exc) from exc


@router.post("/purchases", status_code=201)
def create_purchase(payload: PurchaseCreateRequest):
    """Execute atomic multi-product procurement via PostgreSQL register_purchase()."""
    purchased_at = payload.purchased_at or datetime.now(ISTANBUL_TZ)
    if purchased_at.tzinfo is None:
        purchased_at = purchased_at.replace(tzinfo=ISTANBUL_TZ)

    items_json = json.dumps(
        [
            {
                "product_id": i.product_id,
                "lot_number": i.lot_number,
                "expiry_date": i.expiry_date.isoformat(),
                "quantity": i.quantity,
                "unit_cost": float(i.unit_cost),
            }
            for i in payload.items
        ]
    )
    try:
        engine = get_app_engine()
        with engine.begin() as conn:
            purchase_id = conn.execute(
                text("SELECT register_purchase(:sup_id, CAST(:items AS JSONB), :purchased_at)"),
                {
                    "sup_id": payload.supplier_id,
                    "items": items_json,
                    "purchased_at": purchased_at,
                },
            ).scalar_one()

            summary = dict(
                conn.execute(
                    text("""
                        SELECT
                            COUNT(purchase_item_id) AS created_batches,
                            SUM(quantity) AS total_units,
                            SUM(quantity * unit_cost)::NUMERIC(16,2) AS total_cost
                        FROM purchase_items
                        WHERE purchase_id = :pid
                    """),
                    {"pid": purchase_id},
                ).mappings().one()
            )

        return {
            "purchase_id": int(purchase_id),
            "purchased_at": purchased_at.isoformat(),
            "created_batches": int(summary["created_batches"]),
            "total_units": int(summary["total_units"]),
            "total_cost": float(summary["total_cost"]),
            "message": f"Purchase #{purchase_id} recorded with automatic batch & movement creation.",
        }
    except Exception as exc:
        raise translate_db_error(exc) from exc
