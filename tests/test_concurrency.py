"""
Pharma Intelligence System
Concurrent sales integration test.
"""

import json
from datetime import date, timedelta
from pathlib import Path
from uuid import uuid4
from threading import Barrier
from concurrent.futures import ThreadPoolExecutor

import pytest
from sqlalchemy import text
from sqlalchemy.exc import DBAPIError

from src.database import get_engine


PROJECT_ROOT = Path(__file__).resolve().parents[1]


@pytest.fixture
def concurrency_environment():

    engine = get_engine()
    schema = f"concurrency_test_{uuid4().hex[:12]}"

    try:
        # Create an isolated database schema

        with engine.begin() as conn:
            conn.execute(
                text(f"CREATE SCHEMA {schema}")
            )

        # Install existing database components

        raw_connection = engine.raw_connection()

        try:
            with raw_connection.cursor() as cursor:

                cursor.execute(
                    f"SET search_path TO {schema}, public"
                )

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

                    sql = (
                        PROJECT_ROOT
                        / "database"
                        / filename
                    ).read_text(encoding="utf-8-sig")

                    cursor.execute(sql)

            raw_connection.commit()

        finally:
            raw_connection.close()

        # Prepare test inventory

        with engine.begin() as conn:

            conn.execute(
                text(
                    f"SET LOCAL search_path TO {schema}, public"
                )
            )

            category_id = conn.execute(text("""
                INSERT INTO categories (category_name)
                VALUES ('Concurrency Category')
                RETURNING category_id
            """)).scalar_one()

            manufacturer_id = conn.execute(text("""
                INSERT INTO manufacturers (
                    manufacturer_name
                )
                VALUES ('Concurrency Manufacturer')
                RETURNING manufacturer_id
            """)).scalar_one()

            supplier_id = conn.execute(text("""
                INSERT INTO suppliers (supplier_name)
                VALUES ('Concurrency Supplier')
                RETURNING supplier_id
            """)).scalar_one()

            product_id = conn.execute(text("""
                INSERT INTO products (
                    category_id,
                    manufacturer_id,
                    barcode,
                    product_name,
                    selling_price,
                    minimum_stock
                )
                VALUES (
                    :category_id,
                    :manufacturer_id,
                    'CONCURRENT-001',
                    'Concurrency Test Product',
                    250,
                    2
                )
                RETURNING product_id
            """), {
                "category_id": category_id,
                "manufacturer_id": manufacturer_id,
            }).scalar_one()

            purchase_items = json.dumps([
                {
                    "product_id": product_id,
                    "lot_number": "CONCURRENT-LOT",
                    "expiry_date": (date.today() + timedelta(days=365)).isoformat(),
                    "quantity": 10,
                    "unit_cost": 150,
                }
            ])

            conn.execute(text("""
                SELECT register_purchase(
                    :supplier_id,
                    CAST(:items AS JSONB)
                    || jsonb_build_array()
                )
            """.replace(
                "CAST(:items AS JSONB)"
                " || jsonb_build_array()",
                """
                (
                    SELECT jsonb_agg(
                        item || jsonb_build_object(
                            'expiry_date',
                            CURRENT_DATE + 365
                        )
                    )
                    FROM jsonb_array_elements(
                        CAST(:items AS JSONB)
                    ) AS item
                )
                """
            )), {
                "supplier_id": supplier_id,
                "items": purchase_items,
            })

        yield engine, schema, product_id

    finally:

        # Remove isolated test objects

        engine.dispose()

        with engine.begin() as conn:
            conn.execute(
                text(f"DROP SCHEMA IF EXISTS {schema} CASCADE")
            )


def test_concurrent_sales(concurrency_environment):

    engine, schema, product_id = (
        concurrency_environment
    )

    barrier = Barrier(2, timeout=10)

    def execute_sale():

        items = json.dumps([
            {
                "product_id": product_id,
                "quantity": 7,
            }
        ])

        try:
            with engine.begin() as conn:

                conn.execute(text(
                    f"SET LOCAL search_path TO {schema}, public"
                ))

                conn.execute(text(
                    "SET LOCAL lock_timeout = '10s'"
                ))

                barrier.wait()

                conn.execute(text("""
                    SELECT register_sale(
                        CAST(:items AS JSONB)
                    )
                """), {
                    "items": items
                }).scalar_one()

            return "COMMITTED"

        except DBAPIError as error:

            if (
                "Insufficient stock"
                in str(error.orig)
            ):
                return "REJECTED"

            raise

    # Execute two independent transactions

    with ThreadPoolExecutor(max_workers=2) as pool:

        first = pool.submit(execute_sale)
        second = pool.submit(execute_sale)

        results = [
            first.result(timeout=30),
            second.result(timeout=30),
        ]

    assert results.count("COMMITTED") == 1
    assert results.count("REJECTED") == 1

    # Verify final database state

    with engine.begin() as conn:

        conn.execute(text(
            f"SET LOCAL search_path TO {schema}, public"
        ))

        final_stock = conn.execute(text("""
            SELECT get_physical_stock(:product_id)
        """), {
            "product_id": product_id
        }).scalar_one()

        sale_count = conn.execute(text("""
            SELECT COUNT(*) FROM sales
        """)).scalar_one()

        violations = conn.execute(text("""
            SELECT COUNT(*)
            FROM vw_stock_reconciliation
            WHERE discrepancy <> 0
        """)).scalar_one()

        sold_quantity = conn.execute(text("""
            SELECT COALESCE(SUM(quantity), 0)
            FROM sale_items
        """)).scalar_one()

    assert final_stock == 3
    assert sale_count == 1
    assert sold_quantity == 7
    assert violations == 0

    print("\nCONCURRENCY TEST RESULTS")
    print(f"Transaction results: {results}")
    print(f"Final inventory: {final_stock}")
    print(f"Successful sales: {sale_count}")
    print(f"Units sold: {sold_quantity}")
    print(f"Reconciliation violations: {violations}")
    print("PASS: Concurrent overselling prevented")
