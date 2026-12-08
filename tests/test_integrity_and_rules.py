"""
Pharma Intelligence System
Isolated PostgreSQL integrity, business-rule, negative cross-table,
FEFO edge-case, chronology, and clean-installation integration tests.

All tests execute inside a dynamically created temporary schema and
drop that schema cleanly on teardown — NEVER mutating the primary
50,000-sale dataset in schema `public`.
"""

from datetime import date, datetime, timedelta
import json
from pathlib import Path
from uuid import uuid4
from zoneinfo import ZoneInfo

import pytest
from sqlalchemy import text
from sqlalchemy.exc import DBAPIError, IntegrityError

from src.database import get_engine

PROJECT_ROOT = Path(__file__).resolve().parents[1]
TZ = ZoneInfo("Europe/Istanbul")


@pytest.fixture
def isolated_schema():
    """Install the complete relational schema in an isolated temporary schema (TC-037)."""
    engine = get_engine()
    schema = f"test_iso_{uuid4().hex[:12]}"

    with engine.begin() as conn:
        conn.execute(text(f"CREATE SCHEMA {schema}"))

    raw = engine.raw_connection()
    try:
        with raw.cursor() as cur:
            cur.execute(f"SET search_path TO {schema}, public")
            for filename in [
                "schema.sql",
                "constraints.sql",
                "indexes.sql",
                "functions.sql",
                "triggers.sql",
                "transactions.sql",
                "views.sql",
                "integrity.sql",
            ]:
                sql_text = (PROJECT_ROOT / "database" / filename).read_text(encoding="utf-8-sig")
                cur.execute(sql_text)
        raw.commit()
    finally:
        raw.close()

    try:
        yield engine, schema
    finally:
        with engine.begin() as conn:
            conn.execute(text(f"DROP SCHEMA IF EXISTS {schema} CASCADE"))


def _seed_base_entities(conn):
    cat_id = conn.execute(
        text("INSERT INTO categories (category_name) VALUES ('Test Cat') RETURNING category_id")
    ).scalar_one()
    mfr_id = conn.execute(
        text("INSERT INTO manufacturers (manufacturer_name) VALUES ('Test Mfr') RETURNING manufacturer_id")
    ).scalar_one()
    sup_id = conn.execute(
        text("INSERT INTO suppliers (supplier_name) VALUES ('Test Sup') RETURNING supplier_id")
    ).scalar_one()
    return cat_id, mfr_id, sup_id


def test_clean_install_and_declarative_constraints(isolated_schema):
    """Verify TC-001..TC-006: valid insert, duplicate barcode, invalid FK, negative price/stock, restrict delete."""
    engine, schema = isolated_schema

    with engine.begin() as conn:
        conn.execute(text(f"SET LOCAL search_path TO {schema}, public"))
        cat_id, mfr_id, sup_id = _seed_base_entities(conn)

        # TC-001: Valid product insert
        prod_id = conn.execute(
            text("""
                INSERT INTO products (category_id, manufacturer_id, barcode, product_name, selling_price, minimum_stock)
                VALUES (:c, :m, 'ISO-001', 'Valid Product', 125.50, 5)
                RETURNING product_id
            """),
            {"c": cat_id, "m": mfr_id},
        ).scalar_one()
        assert prod_id > 0

        # TC-002: Duplicate barcode rejected
        with pytest.raises(IntegrityError):
            with conn.begin_nested():
                conn.execute(
                    text("""
                        INSERT INTO products (category_id, manufacturer_id, barcode, product_name, selling_price, minimum_stock)
                        VALUES (:c, :m, 'ISO-001', 'Duplicate Barcode Product', 90.00, 2)
                    """),
                    {"c": cat_id, "m": mfr_id},
                )

        # TC-003: Invalid foreign key rejected
        with pytest.raises(IntegrityError):
            with conn.begin_nested():
                conn.execute(
                    text("""
                        INSERT INTO products (category_id, manufacturer_id, barcode, product_name, selling_price, minimum_stock)
                        VALUES (999999, :m, 'ISO-BAD-FK', 'Bad FK Product', 50.00, 1)
                    """),
                    {"m": mfr_id},
                )

        # TC-004: Negative selling price rejected
        with pytest.raises(IntegrityError):
            with conn.begin_nested():
                conn.execute(
                    text("""
                        INSERT INTO products (category_id, manufacturer_id, barcode, product_name, selling_price, minimum_stock)
                        VALUES (:c, :m, 'ISO-NEG-PRICE', 'Negative Price', -10.00, 1)
                    """),
                    {"c": cat_id, "m": mfr_id},
                )

        # Register a purchase so product has historical batches
        purch_items = json.dumps(
            [
                {
                    "product_id": prod_id,
                    "lot_number": "LOT-TC006",
                    "expiry_date": (date.today() + timedelta(days=200)).isoformat(),
                    "quantity": 10,
                    "unit_cost": 70.00,
                }
            ]
        )
        conn.execute(
            text("SELECT register_purchase(:s, CAST(:items AS JSONB))"),
            {"s": sup_id, "items": purch_items},
        )

        # TC-005: Negative inventory quantity rejected
        with pytest.raises(IntegrityError):
            with conn.begin_nested():
                conn.execute(text("UPDATE inventory_batches SET quantity_on_hand = -1"))

        # TC-006: Deleting product with historical records blocked by ON DELETE RESTRICT
        with pytest.raises(IntegrityError):
            with conn.begin_nested():
                conn.execute(text("DELETE FROM products WHERE product_id = :pid"), {"pid": prod_id})


def test_fefo_tiebreak_historical_cost_and_chronology(isolated_schema):
    """Verify FEFO ordering, identical-expiry batch_id tiebreak, historical price/cost preservation, and chronology."""
    engine, schema = isolated_schema

    with engine.begin() as conn:
        conn.execute(text(f"SET LOCAL search_path TO {schema}, public"))
        cat_id, mfr_id, sup_id = _seed_base_entities(conn)

        prod_id = conn.execute(
            text("""
                INSERT INTO products (category_id, manufacturer_id, barcode, product_name, selling_price, minimum_stock)
                VALUES (:c, :m, 'FEFO-TIE-01', 'FEFO Tie Product', 200.00, 3)
                RETURNING product_id
            """),
            {"c": cat_id, "m": mfr_id},
        ).scalar_one()

        t_buy = datetime(2026, 1, 10, 9, 0, tzinfo=TZ)
        same_expiry = date(2026, 9, 30).isoformat()
        # Two batches with IDENTICAL expiry date and different costs (100 vs 120)
        p1_items = json.dumps(
            [{"product_id": prod_id, "lot_number": "TIE-FIRST", "expiry_date": same_expiry, "quantity": 4, "unit_cost": 100.00}]
        )
        p2_items = json.dumps(
            [{"product_id": prod_id, "lot_number": "TIE-SECOND", "expiry_date": same_expiry, "quantity": 6, "unit_cost": 120.00}]
        )
        conn.execute(text("SELECT register_purchase(:s, CAST(:i AS JSONB), :t)"), {"s": sup_id, "i": p1_items, "t": t_buy})
        conn.execute(text("SELECT register_purchase(:s, CAST(:i AS JSONB), :t)"), {"s": sup_id, "i": p2_items, "t": t_buy + timedelta(hours=1)})

        # Chronology check: selling BEFORE purchase timestamp must be rejected!
        with pytest.raises(DBAPIError, match="Insufficient stock|before inventory acquisition"):
            with conn.begin_nested():
                conn.execute(
                    text("SELECT register_sale(CAST(:i AS JSONB), :t)"),
                    {"i": json.dumps([{"product_id": prod_id, "quantity": 1}]), "t": t_buy - timedelta(days=1)},
                )

        # Sell 6 units -> should deplete all 4 from TIE-FIRST (cost 100) + 2 from TIE-SECOND (cost 120)
        sale_id = conn.execute(
            text("SELECT register_sale(CAST(:i AS JSONB), :t)"),
            {"i": json.dumps([{"product_id": prod_id, "quantity": 6}]), "t": datetime(2026, 2, 1, 12, 0, tzinfo=TZ)},
        ).scalar_one()

        # Update catalog price AFTER sale -> historical sale_items.unit_price MUST stay 200.00
        conn.execute(text("UPDATE products SET selling_price = 350.00 WHERE product_id = :pid"), {"pid": prod_id})

        totals = conn.execute(
            text("SELECT SUM(revenue) AS rev, SUM(cogs) AS cogs, SUM(gross_profit) AS gp FROM vw_sales_details WHERE sale_id = :sid"),
            {"sid": sale_id},
        ).mappings().one()

        assert float(totals["rev"]) == 1200.00  # 6 * 200 (not 350!)
        assert float(totals["cogs"]) == 640.00  # 4 * 100 + 2 * 120
        assert float(totals["gp"]) == 560.00

        # Reconciliation must be 0 discrepancies
        discrep = conn.execute(
            text("SELECT COUNT(*) FROM vw_stock_reconciliation WHERE discrepancy <> 0")
        ).scalar_one()
        assert discrep == 0


def test_negative_cross_table_movement_and_immutability_triggers(isolated_schema):
    """Verify negative cross-table integrity checks and historical immutability triggers."""
    engine, schema = isolated_schema

    with engine.begin() as conn:
        conn.execute(text(f"SET LOCAL search_path TO {schema}, public"))
        cat_id, mfr_id, sup_id = _seed_base_entities(conn)

        prod_id = conn.execute(
            text("""
                INSERT INTO products (category_id, manufacturer_id, barcode, product_name, selling_price, minimum_stock)
                VALUES (:c, :m, 'IMMUT-01', 'Immutability Product', 100.00, 2)
                RETURNING product_id
            """),
            {"c": cat_id, "m": mfr_id},
        ).scalar_one()

        t_buy = datetime(2026, 3, 1, 10, 0, tzinfo=TZ)
        conn.execute(
            text("SELECT register_purchase(:s, CAST(:i AS JSONB), :t)"),
            {
                "s": sup_id,
                "i": json.dumps([{"product_id": prod_id, "lot_number": "IMM-LOT", "expiry_date": "2027-03-01", "quantity": 10, "unit_cost": 55.00}]),
                "t": t_buy,
            },
        )
        sale_id = conn.execute(
            text("SELECT register_sale(CAST(:i AS JSONB), :t)"),
            {"i": json.dumps([{"product_id": prod_id, "quantity": 2}]), "t": t_buy + timedelta(days=1)},
        ).scalar_one()

        batch_id = conn.execute(text("SELECT batch_id FROM inventory_batches LIMIT 1")).scalar_one()
        sale_item_id = conn.execute(text("SELECT sale_item_id FROM sale_items LIMIT 1")).scalar_one()

        # 1. Duplicate PURCHASE movement for same batch blocked by unique partial index / trigger
        with pytest.raises(DBAPIError):
            with conn.begin_nested():
                conn.execute(
                    text("""
                        INSERT INTO stock_movements (batch_id, sale_item_id, movement_type, quantity_change, movement_at)
                        VALUES (:b, NULL, 'PURCHASE', 10, :t)
                    """),
                    {"b": batch_id, "t": t_buy},
                )

        # 2. Forged SALE movement quantity mismatch blocked
        with pytest.raises(DBAPIError):
            with conn.begin_nested():
                conn.execute(
                    text("""
                        INSERT INTO stock_movements (batch_id, sale_item_id, movement_type, quantity_change, movement_at)
                        VALUES (:b, :si, 'SALE', -99, :t)
                    """),
                    {"b": batch_id, "si": sale_item_id, "t": t_buy + timedelta(days=1)},
                )

        # 3. Historical UPDATE/DELETE blocked on all 5 transactional tables
        for stmt in [
            "UPDATE sales SET sold_at = CURRENT_TIMESTAMP WHERE sale_id = :sid",
            "DELETE FROM sales WHERE sale_id = :sid",
            "UPDATE sale_items SET quantity = 1 WHERE sale_id = :sid",
            "DELETE FROM sale_items WHERE sale_id = :sid",
            "UPDATE purchases SET purchased_at = CURRENT_TIMESTAMP",
            "UPDATE purchase_items SET unit_cost = 1.00",
            "UPDATE stock_movements SET quantity_change = 1",
            "DELETE FROM stock_movements",
        ]:
            with pytest.raises(DBAPIError, match="cannot be modified or deleted"):
                with conn.begin_nested():
                    conn.execute(text(stmt), {"sid": sale_id})
