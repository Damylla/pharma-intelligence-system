"""
Pharma Intelligence System
Guarded, chronological PostgreSQL loader for Phase 05 synthetic data.

Design principles:
- NEVER bypasses triggers, constraints, FEFO allocation, or stock_movements.
- Replays all purchases, price updates, deactivations, and all 50,000 sales
  strictly in chronological order using PostgreSQL's register_purchase(),
  register_sale(), and UPDATE products.
- Explicitly maps CSV synthetic identifiers to PostgreSQL IDENTITY keys.
- Strictly separates simulation-only columns from database table columns.
- Guarded against duplicate execution: refuses to silently overwrite or delete
  existing records.
"""

import argparse
import json
from pathlib import Path
import time
from typing import Dict, List, Tuple

import pandas as pd
from sqlalchemy import text

from src.database import get_engine
from src.synthetic.config import OUTPUT_DIR
from src.synthetic.validation import (
    validate_generated_csvs,
    validate_loaded_database,
)


def _check_database_empty(engine) -> Dict[str, int]:
    tables = [
        "categories",
        "manufacturers",
        "suppliers",
        "products",
        "purchases",
        "purchase_items",
        "inventory_batches",
        "sales",
        "sale_items",
        "stock_movements",
    ]
    counts: Dict[str, int] = {}
    with engine.connect() as conn:
        for tbl in tables:
            counts[tbl] = int(conn.execute(text(f"SELECT COUNT(*) FROM {tbl}")).scalar_one())
    return counts


def load_synthetic_data(
    data_dir: Path = OUTPUT_DIR,
    batch_size: int = 500,
    verify_only: bool = False,
) -> Dict[str, object]:
    """Load validated synthetic datasets chronologically into PostgreSQL."""
    t0 = time.perf_counter()

    # Step 1: Validate CSV artifacts before touching PostgreSQL
    csv_check = validate_generated_csvs(data_dir)
    print(f"[1/5] CSV validation PASSED ({csv_check['products']} products, {csv_check['sales']:,} sales)")

    engine = get_engine()
    existing_counts = _check_database_empty(engine)
    total_existing = sum(existing_counts.values())

    if verify_only:
        res = validate_loaded_database(engine=engine, data_dir=data_dir)
        print("[VERIFY ONLY] Database validation:", json.dumps(res, indent=2))
        return res

    # Step 2: Explicit idempotency / duplicate-execution guard
    if total_existing > 0:
        if (
            existing_counts["products"] == csv_check["products"]
            and existing_counts["sales"] == csv_check["sales"]
        ):
            print(
                "[GUARD] Target dataset already appears loaded "
                f"({existing_counts['products']} products, {existing_counts['sales']:,} sales). "
                "Skipping duplicate load and running integrity verification instead."
            )
            return validate_loaded_database(engine=engine, data_dir=data_dir)
        raise RuntimeError(
            "Database is not empty and does not match the completed dataset. "
            "Refusing to silently delete or duplicate records. Current row counts: "
            + json.dumps(existing_counts)
        )

    # Step 3: Load master data and capture PostgreSQL IDENTITY key maps
    categories = pd.read_csv(data_dir / "categories.csv")
    manufacturers = pd.read_csv(data_dir / "manufacturers.csv")
    suppliers = pd.read_csv(data_dir / "suppliers.csv")
    products_db = pd.read_csv(data_dir / "products_db.csv")

    cat_map: Dict[int, int] = {}
    mfr_map: Dict[int, int] = {}
    sup_map: Dict[int, int] = {}
    prod_map: Dict[int, int] = {}

    with engine.begin() as conn:
        for row in categories.itertuples(index=False):
            db_id = conn.execute(
                text("INSERT INTO categories (category_name) VALUES (:name) RETURNING category_id"),
                {"name": row.category_name},
            ).scalar_one()
            cat_map[int(row.category_id)] = int(db_id)

        for row in manufacturers.itertuples(index=False):
            db_id = conn.execute(
                text(
                    "INSERT INTO manufacturers (manufacturer_name) VALUES (:name) RETURNING manufacturer_id"
                ),
                {"name": row.manufacturer_name},
            ).scalar_one()
            mfr_map[int(row.manufacturer_id)] = int(db_id)

        for row in suppliers.itertuples(index=False):
            db_id = conn.execute(
                text("INSERT INTO suppliers (supplier_name) VALUES (:name) RETURNING supplier_id"),
                {"name": row.supplier_name},
            ).scalar_one()
            sup_map[int(row.supplier_id)] = int(db_id)

        for row in products_db.itertuples(index=False):
            db_id = conn.execute(
                text("""
                    INSERT INTO products (
                        category_id, manufacturer_id, barcode, product_name,
                        selling_price, minimum_stock, is_active
                    )
                    VALUES (
                        :category_id, :manufacturer_id, :barcode, :product_name,
                        :selling_price, :minimum_stock, :is_active
                    )
                    RETURNING product_id
                """),
                {
                    "category_id": cat_map[int(row.category_id)],
                    "manufacturer_id": mfr_map[int(row.manufacturer_id)],
                    "barcode": str(row.barcode),
                    "product_name": str(row.product_name),
                    "selling_price": float(row.selling_price),
                    "minimum_stock": int(row.minimum_stock),
                    "is_active": bool(row.is_active),
                },
            ).scalar_one()
            prod_map[int(row.product_id)] = int(db_id)

    print(
        f"[2/5] Master data loaded & mapped: {len(cat_map)} categories, "
        f"{len(mfr_map)} manufacturers, {len(sup_map)} suppliers, {len(prod_map)} products"
    )

    # Step 4: Assemble unified chronological timeline of all operational events
    purchases_df = pd.read_csv(data_dir / "purchases.csv")
    purchase_items_df = pd.read_csv(data_dir / "purchase_items.csv")
    sales_df = pd.read_csv(data_dir / "sales.csv")
    sale_requests_df = pd.read_csv(data_dir / "sale_requests.csv")
    events_df = pd.read_csv(data_dir / "product_events.csv")

    # Group purchase items by synthetic purchase_id
    p_items_grouped: Dict[int, List[dict]] = {}
    for row in purchase_items_df.itertuples(index=False):
        p_items_grouped.setdefault(int(row.purchase_id), []).append(
            {
                "product_id": prod_map[int(row.product_id)],
                "lot_number": str(row.lot_number),
                "expiry_date": str(row.expiry_date),
                "quantity": int(row.quantity),
                "unit_cost": float(row.unit_cost),
            }
        )

    # Group sale requests by synthetic sale_id
    s_items_grouped: Dict[int, List[dict]] = {}
    for row in sale_requests_df.itertuples(index=False):
        s_items_grouped.setdefault(int(row.sale_id), []).append(
            {
                "product_id": prod_map[int(row.product_id)],
                "quantity": int(row.quantity),
            }
        )

    # Build chronological event queue: (timestamp_iso, priority, seq, kind, payload)
    # Priority: 0=PRICE_UPDATE, 1=DEACTIVATE, 2=PURCHASE, 3=SALE
    timeline: List[Tuple[str, int, int, str, dict]] = []

    for row in events_df.itertuples(index=False):
        if row.event_type == "PRICE_UPDATE":
            timeline.append(
                (
                    str(row.event_at),
                    0,
                    int(row.event_id),
                    "PRICE_UPDATE",
                    {
                        "product_id": prod_map[int(row.product_id)],
                        "selling_price": float(row.new_selling_price),
                    },
                )
            )
        elif row.event_type == "DEACTIVATE":
            timeline.append(
                (
                    str(row.event_at),
                    1,
                    int(row.event_id),
                    "DEACTIVATE",
                    {"product_id": prod_map[int(row.product_id)]},
                )
            )

    for row in purchases_df.itertuples(index=False):
        sid = int(row.purchase_id)
        timeline.append(
            (
                str(row.purchased_at),
                2,
                sid,
                "PURCHASE",
                {
                    "supplier_id": sup_map[int(row.supplier_id)],
                    "purchased_at": str(row.purchased_at),
                    "items_json": json.dumps(p_items_grouped[sid]),
                },
            )
        )

    for row in sales_df.itertuples(index=False):
        sid = int(row.sale_id)
        timeline.append(
            (
                str(row.sold_at),
                3,
                sid,
                "SALE",
                {
                    "sold_at": str(row.sold_at),
                    "items_json": json.dumps(s_items_grouped[sid]),
                },
            )
        )

    timeline.sort(key=lambda x: (x[0], x[1], x[2]))
    total_events = len(timeline)
    print(f"[3/5] Replaying {total_events:,} chronological events through PostgreSQL functions...")

    # Replay chronologically in batched transactions using raw psycopg2 cursor for high throughput
    # while executing 100% genuine register_purchase(), register_sale(), triggers & constraints!
    raw_conn = engine.raw_connection()
    processed_sales = 0
    processed_purchases = 0
    last_report = time.perf_counter()

    try:
        with raw_conn.cursor() as cur:
            cur.execute("SET TIME ZONE 'Europe/Istanbul'")

            # Batch consecutive identical event types using execute_batch-style loops or single cursor calls
            for idx, (_, _, _, kind, payload) in enumerate(timeline, start=1):
                if kind == "SALE":
                    cur.execute(
                        "SELECT register_sale(%s::jsonb, %s::timestamptz)",
                        (payload["items_json"], payload["sold_at"]),
                    )
                    processed_sales += 1
                elif kind == "PURCHASE":
                    cur.execute(
                        "SELECT register_purchase(%s, %s::jsonb, %s::timestamptz)",
                        (payload["supplier_id"], payload["items_json"], payload["purchased_at"]),
                    )
                    processed_purchases += 1
                elif kind == "PRICE_UPDATE":
                    cur.execute(
                        "UPDATE products SET selling_price = %s WHERE product_id = %s",
                        (payload["selling_price"], payload["product_id"]),
                    )
                elif kind == "DEACTIVATE":
                    cur.execute(
                        "UPDATE products SET is_active = FALSE WHERE product_id = %s",
                        (payload["product_id"],),
                    )

                if idx % batch_size == 0:
                    raw_conn.commit()
                    now = time.perf_counter()
                    if now - last_report >= 4.0 or idx == total_events:
                        pct = (idx / total_events) * 100.0
                        elapsed = now - t0
                        rate = processed_sales / max(elapsed, 0.001)
                        print(
                            f"      Progress: {idx:,}/{total_events:,} ({pct:5.1f}%) | "
                            f"Sales: {processed_sales:,} | Purchases: {processed_purchases:,} | "
                            f"{rate:,.0f} sales/s | {elapsed:.1f}s"
                        )
                        last_report = now

            raw_conn.commit()
    except Exception:
        raw_conn.rollback()
        raise
    finally:
        raw_conn.close()

    elapsed_load = time.perf_counter() - t0
    print(
        f"[4/5] Chronological replay complete in {elapsed_load:.1f}s "
        f"({processed_purchases:,} purchases, {processed_sales:,} sales)"
    )

    # Step 5: Post-load integrity and financial validation
    val_report = validate_loaded_database(engine=engine, data_dir=data_dir)
    val_report["load_elapsed_seconds"] = round(elapsed_load, 2)
    print(
        f"[5/5] Post-load validation: {val_report['status']} "
        f"(violations={val_report['total_violations']}, "
        f"financial_match={val_report['matches_simulator_financials']})"
    )

    if val_report["status"] != "PASS":
        raise RuntimeError("Post-load database validation failed: " + json.dumps(val_report))

    return val_report


def main():
    parser = argparse.ArgumentParser(description="Load synthetic pharmacy dataset into PostgreSQL.")
    parser.add_argument("--batch-size", type=int, default=500, help="Events per transaction commit.")
    parser.add_argument(
        "--verify-only",
        action="store_true",
        help="Validate CSVs and existing database state without loading.",
    )
    args = parser.parse_args()
    result = load_synthetic_data(batch_size=args.batch_size, verify_only=args.verify_only)
    print("\nFINAL LOADER SUMMARY")
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
