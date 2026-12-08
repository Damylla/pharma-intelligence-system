"""Inventory Management router — batch/product inventory, FEFO visibility, and audited master-data CRUD."""

from datetime import date
from typing import Optional

from fastapi import APIRouter, Query
from sqlalchemy import text

from backend.schemas import MasterEntityCreate, ProductCreate, ProductUpdate
from backend.utils import clean_rows, resolve_reference_date, translate_db_error
from src.database import get_app_engine

router = APIRouter(prefix="/inventory", tags=["Inventory Management"])


@router.get("/lookups")
def get_inventory_lookups():
    try:
        engine = get_app_engine()
        with engine.connect() as conn:
            categories = clean_rows(
                conn.execute(text("SELECT category_id, category_name FROM categories ORDER BY category_name")).mappings().all()
            )
            manufacturers = clean_rows(
                conn.execute(text("SELECT manufacturer_id, manufacturer_name FROM manufacturers ORDER BY manufacturer_name")).mappings().all()
            )
            suppliers = clean_rows(
                conn.execute(text("SELECT supplier_id, supplier_name FROM suppliers ORDER BY supplier_name")).mappings().all()
            )
        return {
            "categories": categories,
            "manufacturers": manufacturers,
            "suppliers": suppliers,
        }
    except Exception as exc:
        raise translate_db_error(exc) from exc


@router.get("/products")
def list_inventory_products(
    reference_date: Optional[date] = Query(default=None),
    category_id: Optional[int] = Query(default=None),
    status: Optional[str] = Query(default=None),
    search: Optional[str] = Query(default=None),
):
    ref = resolve_reference_date(reference_date)
    try:
        engine = get_app_engine()
        with engine.connect() as conn:
            sql = text("""
                WITH batch_agg AS (
                    SELECT
                        pi.product_id,
                        COALESCE(SUM(ib.quantity_on_hand), 0) AS physical_stock,
                        COALESCE(SUM(CASE WHEN pi.expiry_date >= :ref THEN ib.quantity_on_hand ELSE 0 END), 0) AS non_expired_stock,
                        COALESCE(SUM(CASE WHEN pi.expiry_date < :ref THEN ib.quantity_on_hand ELSE 0 END), 0) AS expired_stock,
                        COALESCE(SUM(ib.quantity_on_hand * pi.unit_cost), 0)::NUMERIC(16,2) AS inventory_value,
                        COUNT(ib.batch_id) FILTER (WHERE ib.quantity_on_hand > 0) AS active_batches,
                        MIN(pi.expiry_date) FILTER (WHERE ib.quantity_on_hand > 0 AND pi.expiry_date >= :ref) AS next_fefo_expiry
                    FROM purchase_items pi
                    JOIN inventory_batches ib ON ib.purchase_item_id = pi.purchase_item_id
                    GROUP BY pi.product_id
                ),
                enriched AS (
                    SELECT
                        p.product_id,
                        p.barcode,
                        p.product_name,
                        p.category_id,
                        c.category_name,
                        p.manufacturer_id,
                        m.manufacturer_name,
                        p.selling_price,
                        p.minimum_stock,
                        p.is_active,
                        COALESCE(b.physical_stock, 0) AS physical_stock,
                        CASE WHEN p.is_active THEN COALESCE(b.non_expired_stock, 0) ELSE 0 END AS available_stock,
                        COALESCE(b.expired_stock, 0) AS expired_stock,
                        COALESCE(b.inventory_value, 0)::NUMERIC(16,2) AS inventory_value,
                        COALESCE(b.active_batches, 0) AS active_batches,
                        b.next_fefo_expiry,
                        CASE
                            WHEN NOT p.is_active THEN 'Inactive'
                            WHEN COALESCE(b.non_expired_stock, 0) = 0 THEN 'Out of Stock'
                            WHEN COALESCE(b.non_expired_stock, 0) < p.minimum_stock THEN 'Low Stock'
                            ELSE 'In Stock'
                        END AS stock_status,
                        EXISTS (SELECT 1 FROM purchase_items pi2 WHERE pi2.product_id = p.product_id) AS has_history
                    FROM products p
                    JOIN categories c ON c.category_id = p.category_id
                    JOIN manufacturers m ON m.manufacturer_id = p.manufacturer_id
                    LEFT JOIN batch_agg b ON b.product_id = p.product_id
                )
                SELECT *
                FROM enriched
                WHERE (:cat_id IS NULL OR category_id = :cat_id)
                  AND (:status IS NULL OR stock_status = :status)
                  AND (:q IS NULL OR product_name ILIKE :q OR barcode ILIKE :q OR category_name ILIKE :q)
                ORDER BY product_id ASC
            """)
            q_pat = f"%{search.strip()}%" if search and search.strip() else None
            rows = clean_rows(
                conn.execute(
                    sql,
                    {"ref": ref, "cat_id": category_id, "status": status or None, "q": q_pat},
                ).mappings().all()
            )

        summary = {
            "total_products": len(rows),
            "total_physical_units": sum(int(r["physical_stock"]) for r in rows),
            "total_available_units": sum(int(r["available_stock"]) for r in rows),
            "total_inventory_value": round(sum(float(r["inventory_value"]) for r in rows), 2),
            "in_stock": sum(1 for r in rows if r["stock_status"] == "In Stock"),
            "low_stock": sum(1 for r in rows if r["stock_status"] == "Low Stock"),
            "out_of_stock": sum(1 for r in rows if r["stock_status"] == "Out of Stock"),
            "inactive": sum(1 for r in rows if r["stock_status"] == "Inactive"),
        }
        return {
            "reference_date": ref.isoformat(),
            "summary": summary,
            "products": rows,
        }
    except Exception as exc:
        raise translate_db_error(exc) from exc


@router.get("/products/{product_id}/batches")
def get_product_batches(
    product_id: int,
    reference_date: Optional[date] = Query(default=None),
):
    ref = resolve_reference_date(reference_date)
    try:
        engine = get_app_engine()
        with engine.connect() as conn:
            sql = text("""
                SELECT
                    ib.batch_id,
                    pi.lot_number,
                    s.supplier_name,
                    pu.purchased_at,
                    pi.expiry_date,
                    (pi.expiry_date - :ref) AS days_until_expiry,
                    pi.quantity AS purchased_quantity,
                    ib.quantity_on_hand,
                    pi.unit_cost,
                    (ib.quantity_on_hand * pi.unit_cost)::NUMERIC(16,2) AS batch_value,
                    CASE
                        WHEN pi.expiry_date < :ref THEN 'Expired'
                        WHEN pi.expiry_date <= :ref + 30 THEN 'Near Expiry'
                        ELSE 'Valid'
                    END AS expiry_status,
                    ROW_NUMBER() OVER (
                        PARTITION BY (ib.quantity_on_hand > 0 AND pi.expiry_date >= :ref)
                        ORDER BY pi.expiry_date ASC, ib.batch_id ASC
                    ) AS fefo_order_rank
                FROM inventory_batches ib
                JOIN purchase_items pi ON ib.purchase_item_id = pi.purchase_item_id
                JOIN purchases pu ON pi.purchase_id = pu.purchase_id
                JOIN suppliers s ON pu.supplier_id = s.supplier_id
                WHERE pi.product_id = :pid
                ORDER BY
                    (ib.quantity_on_hand > 0) DESC,
                    pi.expiry_date ASC,
                    ib.batch_id ASC
            """)
            batches = clean_rows(conn.execute(sql, {"pid": product_id, "ref": ref}).mappings().all())
            for b in batches:
                if b["quantity_on_hand"] <= 0 or b["expiry_status"] == "Expired":
                    b["fefo_order_rank"] = None
        return {"product_id": product_id, "reference_date": ref.isoformat(), "batches": batches}
    except Exception as exc:
        raise translate_db_error(exc) from exc


@router.post("/products", status_code=201)
def create_product(payload: ProductCreate):
    try:
        engine = get_app_engine()
        with engine.begin() as conn:
            new_id = conn.execute(
                text("""
                    SELECT manage_create_product(
                        :cat_id, :mfr_id, :barcode, :name, :price, :min_stock, :is_active
                    )
                """),
                {
                    "cat_id": payload.category_id,
                    "mfr_id": payload.manufacturer_id,
                    "barcode": payload.barcode,
                    "name": payload.product_name,
                    "price": payload.selling_price,
                    "min_stock": payload.minimum_stock,
                    "is_active": payload.is_active,
                },
            ).scalar_one()
        return {"product_id": int(new_id), "message": "Product registered successfully."}
    except Exception as exc:
        raise translate_db_error(exc) from exc


@router.put("/products/{product_id}")
def update_product(product_id: int, payload: ProductUpdate):
    try:
        engine = get_app_engine()
        with engine.begin() as conn:
            updated_id = conn.execute(
                text("""
                    SELECT manage_update_product(
                        :pid, :cat_id, :mfr_id, :name, :price, :min_stock, :is_active
                    )
                """),
                {
                    "pid": product_id,
                    "cat_id": payload.category_id,
                    "mfr_id": payload.manufacturer_id,
                    "name": payload.product_name,
                    "price": payload.selling_price,
                    "min_stock": payload.minimum_stock,
                    "is_active": payload.is_active,
                },
            ).scalar_one()
        return {"product_id": int(updated_id), "message": "Product updated successfully."}
    except Exception as exc:
        raise translate_db_error(exc) from exc


@router.delete("/products/{product_id}")
def delete_product(product_id: int):
    try:
        engine = get_app_engine()
        with engine.begin() as conn:
            conn.execute(text("SELECT manage_delete_product(:pid)"), {"pid": product_id})
        return {"product_id": product_id, "deleted": True, "message": "Unused product deleted."}
    except Exception as exc:
        raise translate_db_error(exc) from exc


@router.post("/categories", status_code=201)
def create_category(payload: MasterEntityCreate):
    try:
        engine = get_app_engine()
        with engine.begin() as conn:
            new_id = conn.execute(
                text("SELECT manage_create_category(:name)"), {"name": payload.name}
            ).scalar_one()
        return {"category_id": int(new_id), "category_name": payload.name}
    except Exception as exc:
        raise translate_db_error(exc) from exc


@router.post("/manufacturers", status_code=201)
def create_manufacturer(payload: MasterEntityCreate):
    try:
        engine = get_app_engine()
        with engine.begin() as conn:
            new_id = conn.execute(
                text("SELECT manage_create_manufacturer(:name)"), {"name": payload.name}
            ).scalar_one()
        return {"manufacturer_id": int(new_id), "manufacturer_name": payload.name}
    except Exception as exc:
        raise translate_db_error(exc) from exc


@router.post("/suppliers", status_code=201)
def create_supplier(payload: MasterEntityCreate):
    try:
        engine = get_app_engine()
        with engine.begin() as conn:
            new_id = conn.execute(
                text("SELECT manage_create_supplier(:name)"), {"name": payload.name}
            ).scalar_one()
        return {"supplier_id": int(new_id), "supplier_name": payload.name}
    except Exception as exc:
        raise translate_db_error(exc) from exc
