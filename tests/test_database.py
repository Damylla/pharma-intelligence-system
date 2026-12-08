"""
Pharma Intelligence System
Database integration and schema verification tests.
"""

from sqlalchemy import text

from src.database import (
    get_engine,
    check_connection,
    get_database_summary,
)


def test_database_connection():
    result = check_connection()
    assert result["database_name"] == "pharma_intelligence"


def test_total_tables():
    result = get_database_summary()
    assert result["total_tables"] == 10


def test_total_views():
    result = get_database_summary()
    assert result["total_views"] == 5


def test_required_tables():
    expected_tables = {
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
    }

    with get_engine().connect() as connection:
        result = connection.execute(text("""
            SELECT table_name
            FROM information_schema.tables
            WHERE table_schema = 'public'
              AND table_type = 'BASE TABLE'
        """))

        actual_tables = set(result.scalars())

    assert actual_tables == expected_tables


def test_inventory_reconciliation():
    with get_engine().connect() as connection:
        violations = connection.execute(text("""
            SELECT COUNT(*)
            FROM vw_stock_reconciliation
            WHERE discrepancy <> 0
        """)).scalar_one()

    assert violations == 0


def test_negative_inventory():
    with get_engine().connect() as connection:
        violations = connection.execute(text("""
            SELECT COUNT(*)
            FROM inventory_batches
            WHERE quantity_on_hand < 0
        """)).scalar_one()

    assert violations == 0


def test_inventory_functions():
    with get_engine().connect() as connection:
        result = connection.execute(text("""
            SELECT
                get_physical_stock(0) AS physical_stock,
                get_available_stock(0) AS available_stock,
                get_inventory_value(0) AS inventory_value
        """)).mappings().one()

    assert result["physical_stock"] == 0
    assert result["available_stock"] == 0
    assert result["inventory_value"] == 0