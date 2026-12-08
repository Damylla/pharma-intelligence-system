"""
Pharma Intelligence System
FastAPI endpoint, input validation, read-only SQL Lab enforcement,
and secret non-disclosure tests (TC-027..TC-032).
"""

import os
from fastapi.testclient import TestClient

from backend.main import app


def test_core_get_endpoints_return_200_with_real_data():
    with TestClient(app) as client:
        r_ov = client.get("/api/overview?start_date=2024-12-01&end_date=2026-11-30&reference_date=2026-11-30")
        assert r_ov.status_code == 200
        ov = r_ov.json()
        assert ov["kpis"]["transaction_count"] == 50000
        assert len(ov["categories"]) == 15
        assert len(ov["insights"]) >= 3
        for ins in ov["insights"]:
            assert isinstance(ins.get("metrics"), dict) and len(ins["metrics"]) > 0

        for path in [
            "/api/ping",
            "/api/ready",
            "/api/sales?start_date=2026-09-01&end_date=2026-11-30",
            "/api/inventory/products?reference_date=2026-11-30",
            "/api/profitability?start_date=2026-09-01&end_date=2026-11-30",
            "/api/risk?reference_date=2026-11-30&near_expiry_days=30",
            "/api/suppliers?start_date=2024-12-01&end_date=2026-11-30",
            "/api/analytics/abc-xyz?start_date=2024-12-01&end_date=2026-11-30",
            "/api/analytics/forecast?target=units&horizon_days=30",
            "/api/transactions/recent?limit=5",
        ]:
            resp = client.get(path)
            assert resp.status_code == 200, f"{path} failed with {resp.status_code}"


def test_sql_lab_enforces_curated_only_and_analyst_role():
    """Verify arbitrary SQL IDs are rejected (404) and curated queries run as pharma_analyst_user."""
    with TestClient(app) as client:
        r_bad = client.get("/api/sql-lab/execute/DROP_TABLE_PRODUCTS")
        assert r_bad.status_code == 404

        r_ok = client.get("/api/sql-lab/execute/q10_schema_metadata_catalog")
        assert r_ok.status_code == 200
        body = r_ok.json()
        assert body["executed_as_role"] == "pharma_analyst_user"
        counts = {row["object_type"]: row["object_count"] for row in body["rows"]}
        assert counts["Base Tables"] == 10
        assert counts["Analytical Views"] == 5
        assert counts["Active Triggers"] == 9
        assert counts["Indexes (Manual + Constraint)"] == 31


def test_validation_errors_and_fefo_preview():
    """Verify TC-030: invalid inputs return 400/422 and read-only FEFO preview works."""
    with TestClient(app) as client:
        # Inverted date range -> 400
        r_date = client.get("/api/overview?start_date=2026-11-30&end_date=2026-01-01")
        assert r_date.status_code == 400

        # Invalid negative price on product creation -> 422 Pydantic validation
        r_prod = client.post(
            "/api/inventory/products",
            json={
                "category_id": 1,
                "manufacturer_id": 1,
                "barcode": "BAD-PRICE-01",
                "product_name": "Bad Price",
                "selling_price": -50,
                "minimum_stock": 5,
            },
        )
        assert r_prod.status_code == 422

        # Dynamically pick a real active stocked product from the live catalog
        cat_resp = client.get("/api/inventory/products?status=In+Stock")
        assert cat_resp.status_code == 200
        stocked_pid = cat_resp.json()["products"][0]["product_id"]

        # Read-only FEFO preview for an active in-stock product
        r_prev = client.post(
            "/api/transactions/sales/preview",
            json={"items": [{"product_id": stocked_pid, "quantity": 1}]},
        )
        assert r_prev.status_code == 200
        assert r_prev.json()["can_commit"] is True


def test_system_health_exposes_zero_secrets():
    """Verify TC-032: System Health returns 0 violations and NEVER exposes passwords or credentials."""
    with TestClient(app) as client:
        r = client.get("/api/system-health")
        assert r.status_code == 200
        raw_text = r.text
        body = r.json()

        assert body["status"] == "healthy"
        assert body["total_violations"] == 0
        assert body["schema_summary"]["tables"] == 10
        assert body["schema_summary"]["views"] == 5
        assert body["schema_summary"]["triggers"] == 9
        assert body["schema_summary"]["constraints"] == 84

        for env_key in ("DB_PASSWORD", "DB_APP_PASSWORD", "DB_ANALYST_PASSWORD"):
            secret = os.getenv(env_key)
            if secret:
                assert secret not in raw_text
