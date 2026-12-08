"""
Pharma Intelligence System
Pre-load CSV validation and post-load PostgreSQL integrity verification.
"""

import json
from pathlib import Path
from typing import Dict

import pandas as pd
from sqlalchemy import text

from src.database import get_engine
from src.synthetic.config import (
    CATEGORIES,
    END_DATE,
    N_MANUFACTURERS,
    N_PRODUCTS,
    N_SALES,
    N_SUPPLIERS,
    OUTPUT_DIR,
    START_DATE,
)


def validate_generated_csvs(data_dir: Path = OUTPUT_DIR) -> Dict[str, object]:
    """Validate synthetic CSV artifacts before database loading."""
    categories = pd.read_csv(data_dir / "categories.csv")
    manufacturers = pd.read_csv(data_dir / "manufacturers.csv")
    suppliers = pd.read_csv(data_dir / "suppliers.csv")
    products_db = pd.read_csv(data_dir / "products_db.csv")
    products_sim = pd.read_csv(data_dir / "products_simulation_features.csv")
    purchases = pd.read_csv(data_dir / "purchases.csv")
    purchase_items = pd.read_csv(data_dir / "purchase_items.csv")
    sales = pd.read_csv(data_dir / "sales.csv")
    sale_requests = pd.read_csv(data_dir / "sale_requests.csv")
    expected_items = pd.read_csv(data_dir / "expected_sale_items.csv")
    events = pd.read_csv(data_dir / "product_events.csv")

    # 1. Exact cardinalities
    assert len(categories) == len(CATEGORIES) == 15
    assert len(manufacturers) == N_MANUFACTURERS == 30
    assert len(suppliers) == N_SUPPLIERS == 10
    assert len(products_db) == N_PRODUCTS == 1000
    assert len(products_sim) == N_PRODUCTS == 1000
    assert len(sales) == N_SALES == 50000

    # 2. Strict column separation
    sim_only = {"base_unit_cost", "target_margin", "popularity", "preferred_supplier_id"}
    assert not (sim_only & set(products_db.columns)), "Simulation columns leaked into products_db"
    assert sim_only.issubset(set(products_sim.columns))

    # 3. Missing value checks on core tables
    for name, df in [
        ("categories", categories),
        ("manufacturers", manufacturers),
        ("suppliers", suppliers),
        ("products_db", products_db),
        ("purchases", purchases),
        ("purchase_items", purchase_items),
        ("sales", sales),
        ("sale_requests", sale_requests),
        ("expected_sale_items", expected_items),
    ]:
        assert not df.isna().any().any(), f"Null values detected in {name}"

    # 4. Referential integrity across CSVs
    assert products_db["category_id"].isin(categories["category_id"]).all()
    assert products_db["manufacturer_id"].isin(manufacturers["manufacturer_id"]).all()
    assert purchases["supplier_id"].isin(suppliers["supplier_id"]).all()
    assert purchase_items["purchase_id"].isin(purchases["purchase_id"]).all()
    assert purchase_items["product_id"].isin(products_db["product_id"]).all()
    assert sale_requests["sale_id"].isin(sales["sale_id"]).all()
    assert sale_requests["product_id"].isin(products_db["product_id"]).all()

    # 5. Date range boundaries (Europe/Istanbul dates)
    sale_dates = pd.to_datetime(sales["sold_at"], utc=True).dt.tz_convert("Europe/Istanbul").dt.date
    assert sale_dates.min() >= START_DATE
    assert sale_dates.max() <= END_DATE

    purch_dates = (
        pd.to_datetime(purchases["purchased_at"], utc=True).dt.tz_convert("Europe/Istanbul").dt.date
    )
    assert purch_dates.min() >= START_DATE
    assert purch_dates.max() <= END_DATE

    # 6. Value bounds
    assert (purchase_items["quantity"] > 0).all()
    assert (purchase_items["unit_cost"] >= 0).all()
    assert (sale_requests["quantity"] > 0).all()
    assert (expected_items["quantity"] > 0).all()
    assert (expected_items["unit_price"] >= 0).all()
    assert (expected_items["unit_cost"] >= 0).all()

    # Every sale must have >= 1 requested item
    assert set(sales["sale_id"]) == set(sale_requests["sale_id"])

    return {
        "status": "PASS",
        "categories": len(categories),
        "manufacturers": len(manufacturers),
        "suppliers": len(suppliers),
        "products": len(products_db),
        "purchases": len(purchases),
        "purchase_items": len(purchase_items),
        "sales": len(sales),
        "sale_requests": len(sale_requests),
        "expected_sale_items": len(expected_items),
        "product_events": len(events),
    }


def validate_loaded_database(
    engine=None, data_dir: Path = OUTPUT_DIR
) -> Dict[str, object]:
    """Run all 13 database integrity checks plus financial reconciliation against expected CSVs."""
    eng = engine or get_engine()

    checks = {
        "negative_stock_violations": "SELECT COUNT(*) FROM inventory_batches WHERE quantity_on_hand < 0",
        "reconciliation_violations": "SELECT COUNT(*) FROM vw_stock_reconciliation WHERE discrepancy <> 0",
        "empty_sales": """
            SELECT COUNT(*) FROM sales s
            WHERE NOT EXISTS (SELECT 1 FROM sale_items si WHERE si.sale_id = s.sale_id)
        """,
        "empty_purchases": """
            SELECT COUNT(*) FROM purchases pu
            WHERE NOT EXISTS (SELECT 1 FROM purchase_items pi WHERE pi.purchase_id = pu.purchase_id)
        """,
        "missing_batches": """
            SELECT COUNT(*) FROM purchase_items pi
            WHERE NOT EXISTS (SELECT 1 FROM inventory_batches ib WHERE ib.purchase_item_id = pi.purchase_item_id)
        """,
        "missing_sale_movements": """
            SELECT COUNT(*) FROM sale_items si
            WHERE NOT EXISTS (
                SELECT 1 FROM stock_movements sm
                WHERE sm.sale_item_id = si.sale_item_id AND sm.movement_type = 'SALE'
            )
        """,
        "invalid_sale_movements": """
            SELECT COUNT(*) FROM stock_movements sm
            JOIN sale_items si ON sm.sale_item_id = si.sale_item_id
            WHERE sm.movement_type = 'SALE'
              AND (sm.quantity_change <> -si.quantity OR sm.batch_id <> si.batch_id)
        """,
        "invalid_purchase_movements": """
            SELECT COUNT(*) FROM inventory_batches ib
            JOIN purchase_items pi ON ib.purchase_item_id = pi.purchase_item_id
            LEFT JOIN stock_movements sm ON ib.batch_id = sm.batch_id AND sm.movement_type = 'PURCHASE'
            WHERE sm.movement_id IS NULL OR sm.quantity_change <> pi.quantity
        """,
        "expired_sales_violations": """
            SELECT COUNT(*) FROM sale_items si
            JOIN sales s ON si.sale_id = s.sale_id
            JOIN inventory_batches ib ON si.batch_id = ib.batch_id
            JOIN purchase_items pi ON ib.purchase_item_id = pi.purchase_item_id
            WHERE pi.expiry_date < (s.sold_at AT TIME ZONE 'Europe/Istanbul')::DATE
        """,
        "historical_cost_violations": """
            SELECT COUNT(*) FROM sale_items si
            JOIN inventory_batches ib ON si.batch_id = ib.batch_id
            JOIN purchase_items pi ON ib.purchase_item_id = pi.purchase_item_id
            WHERE si.unit_cost <> pi.unit_cost
        """,
        "chronology_violations": """
            SELECT COUNT(*) FROM sale_items si
            JOIN sales s ON si.sale_id = s.sale_id
            JOIN inventory_batches ib ON si.batch_id = ib.batch_id
            JOIN purchase_items pi ON ib.purchase_item_id = pi.purchase_item_id
            JOIN purchases pu ON pi.purchase_id = pu.purchase_id
            WHERE s.sold_at < pu.purchased_at
        """,
    }

    violation_results: Dict[str, int] = {}
    row_counts: Dict[str, int] = {}

    with eng.connect() as conn:
        for name, sql in checks.items():
            violation_results[name] = int(conn.execute(text(sql)).scalar_one())

        for tbl in [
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
        ]:
            row_counts[tbl] = int(conn.execute(text(f"SELECT COUNT(*) FROM {tbl}")).scalar_one())

        fin = conn.execute(
            text("""
                SELECT
                    COALESCE(SUM(revenue), 0)::NUMERIC(16,2) AS total_revenue,
                    COALESCE(SUM(cogs), 0)::NUMERIC(16,2) AS total_cogs,
                    COALESCE(SUM(gross_profit), 0)::NUMERIC(16,2) AS total_gross_profit
                FROM vw_sales_details
            """)
        ).mappings().one()

    db_financials = {
        "total_revenue": float(fin["total_revenue"]),
        "total_cogs": float(fin["total_cogs"]),
        "total_gross_profit": float(fin["total_gross_profit"]),
    }

    # Cross-check against simulation_metadata.json if present
    financial_match = None
    meta_path = data_dir / "simulation_metadata.json"
    if meta_path.exists():
        meta = json.loads(meta_path.read_text(encoding="utf-8"))
        exp = meta["expected_financials_try"]
        financial_match = (
            abs(db_financials["total_revenue"] - exp["total_revenue"]) < 0.05
            and abs(db_financials["total_cogs"] - exp["total_cogs"]) < 0.05
            and abs(db_financials["total_gross_profit"] - exp["total_gross_profit"]) < 0.05
        )

    total_violations = sum(violation_results.values())
    return {
        "status": "PASS" if total_violations == 0 and (financial_match is not False) else "FAIL",
        "total_violations": total_violations,
        "checks": violation_results,
        "row_counts": row_counts,
        "db_financials_try": db_financials,
        "matches_simulator_financials": financial_match,
    }


if __name__ == "__main__":
    csv_res = validate_generated_csvs()
    print("CSV VALIDATION:", json.dumps(csv_res, indent=2))
    db_res = validate_loaded_database()
    print("DATABASE VALIDATION:", json.dumps(db_res, indent=2))
    if db_res["status"] != "PASS":
        raise SystemExit(1)
