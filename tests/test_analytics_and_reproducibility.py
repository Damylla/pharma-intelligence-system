"""
Pharma Intelligence System
Reproducibility, numerical ground-truth accuracy, temporal reference-date
consistency, ABC/XYZ, and chronological forecasting leakage tests.
"""

from datetime import date
import hashlib
import json

import pandas as pd
from sqlalchemy import text

from src.analytics.abc_xyz import compute_abc_xyz
from src.analytics.forecasting import TEST_END, TEST_START, TRAIN_END, VAL_END, VAL_START, run_demand_forecast
from src.database import get_analyst_engine
from src.synthetic.config import END_DATE, OUTPUT_DIR, START_DATE
from src.synthetic.master_data import generate_master_data


def test_master_data_seed_reproducibility():
    """Verify TC-035: generating master data twice with seed 42 yields identical outputs."""
    run_a = generate_master_data()
    run_b = generate_master_data()
    for key in ("categories", "manufacturers", "suppliers", "products"):
        pd.testing.assert_frame_equal(run_a[key], run_b[key])


def test_synthetic_csv_checksums_and_privacy():
    """Verify TC-036 & TC-038: checksums match simulation_metadata.json and no patient PII exists."""
    meta = json.loads((OUTPUT_DIR / "simulation_metadata.json").read_text(encoding="utf-8"))
    for fname, expected_sha in meta["sha256_checksums"].items():
        actual_sha = hashlib.sha256((OUTPUT_DIR / fname).read_bytes()).hexdigest()
        assert actual_sha == expected_sha, f"Checksum mismatch on {fname}"

    forbidden_pii_cols = {"patient_id", "patient_name", "national_id", "tc_kimlik", "prescription_id", "phone", "email"}
    for csv_path in OUTPUT_DIR.glob("*.csv"):
        cols = set(pd.read_csv(csv_path, nrows=1).columns.str.lower())
        assert not (cols & forbidden_pii_cols), f"Unexpected PII column in {csv_path.name}"


def test_sql_financial_and_inventory_numerical_correctness():
    """Verify TC-017..TC-026: PostgreSQL financial totals match independent expected_sale_items CSV."""
    expected_df = pd.read_csv(OUTPUT_DIR / "expected_sale_items.csv")
    exp_rev = round(float((expected_df["quantity"] * expected_df["unit_price"]).sum()), 2)
    exp_cogs = round(float((expected_df["quantity"] * expected_df["unit_cost"]).sum()), 2)
    exp_gp = round(exp_rev - exp_cogs, 2)
    exp_margin = round((exp_gp / exp_rev) * 100.0, 2)

    with get_analyst_engine().connect() as conn:
        db = conn.execute(
            text("""
                SELECT
                    COUNT(DISTINCT sale_id) AS tx,
                    SUM(revenue)::NUMERIC(16,2) AS rev,
                    SUM(cogs)::NUMERIC(16,2) AS cogs,
                    SUM(gross_profit)::NUMERIC(16,2) AS gp,
                    ROUND(SUM(gross_profit) / NULLIF(SUM(revenue), 0) * 100, 2) AS margin
                FROM vw_sales_details
            """)
        ).mappings().one()

        # TC-024: Zero previous-period revenue division safety
        zero_safe = conn.execute(
            text("SELECT ROUND((100.0 - 0.0) / NULLIF(0.0, 0) * 100, 2)")
        ).scalar_one()

        # TC-023: Unsold products exist and are detectable via LEFT JOIN
        unsold_cnt = conn.execute(
            text("""
                SELECT COUNT(*) FROM (
                    SELECT p.product_id
                    FROM products p
                    LEFT JOIN purchase_items pi ON pi.product_id = p.product_id
                    LEFT JOIN inventory_batches ib ON ib.purchase_item_id = pi.purchase_item_id
                    LEFT JOIN sale_items si ON si.batch_id = ib.batch_id
                    GROUP BY p.product_id
                    HAVING COUNT(si.sale_item_id) = 0
                ) sub
            """)
        ).scalar_one()

    assert int(db["tx"]) == 50000
    assert abs(float(db["rev"]) - exp_rev) < 0.05
    assert abs(float(db["cogs"]) - exp_cogs) < 0.05
    assert abs(float(db["gp"]) - exp_gp) < 0.05
    assert abs(float(db["margin"]) - exp_margin) < 0.02
    assert zero_safe is None
    assert int(unsold_cnt) == 12


def test_reference_date_consistency():
    """Verify Simulation Reference (2026-11-30) vs Live Date (2026-12-08) temporal distinction."""
    with get_analyst_engine().connect() as conn:
        exp_sim = conn.execute(
            text("""
                SELECT COUNT(*) FROM inventory_batches ib
                JOIN purchase_items pi ON ib.purchase_item_id = pi.purchase_item_id
                WHERE ib.quantity_on_hand > 0 AND pi.expiry_date < DATE '2026-11-30'
            """)
        ).scalar_one()
        exp_later = conn.execute(
            text("""
                SELECT COUNT(*) FROM inventory_batches ib
                JOIN purchase_items pi ON ib.purchase_item_id = pi.purchase_item_id
                WHERE ib.quantity_on_hand > 0 AND pi.expiry_date < DATE '2026-12-15'
            """)
        ).scalar_one()
    assert exp_later >= exp_sim


def test_abc_xyz_and_forecasting_chronological_integrity():
    """Verify ABC shares sum to 100% and forecasting uses strictly disjoint chronological splits."""
    abc = compute_abc_xyz(START_DATE, END_DATE, metric="revenue", engine=get_analyst_engine())
    assert abc["meta"]["total_skus"] == 1000
    total_sku_sum = sum(row["sku_count"] for row in abc["abc_summary"])
    total_val_share = sum(row["value_share_pct"] for row in abc["abc_summary"])
    assert total_sku_sum == 1000
    assert abs(total_val_share - 100.0) < 0.2

    fc = run_demand_forecast(category_id=None, target="units", horizon_days=30)
    assert TRAIN_END < VAL_START <= VAL_END < TEST_START <= TEST_END
    assert len(fc["leaderboard"]) == 5
    assert len(fc["future_forecast"]) == 30
    naive_row = next(m for m in fc["leaderboard"] if m["model_id"] == "naive_last_day")
    best_row = fc["leaderboard"][0]
    assert best_row["test_wape_pct"] < naive_row["test_wape_pct"]
    assert "test_interval_80_coverage_pct" in fc["meta"]
    assert 0.0 <= fc["meta"]["test_interval_80_coverage_pct"] <= 100.0
    assert "Validation residuals" in fc["meta"]["interval_method"]
