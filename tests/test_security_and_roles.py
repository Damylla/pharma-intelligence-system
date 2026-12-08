"""
Pharma Intelligence System
Least-privilege role, SECURITY DEFINER ownership, SQL injection safety,
and secret hygiene tests (ADR-003, TC-033, TC-034).
"""

from pathlib import Path
import subprocess

import pytest
from sqlalchemy import text
from sqlalchemy.exc import DBAPIError

from src.database import PROJECT_ROOT, get_analyst_engine, get_app_engine, get_engine


def test_runtime_roles_are_not_superusers():
    """Verify routine application and analyst connections never use superuser privileges."""
    for eng, expected_user in [
        (get_app_engine(), "pharma_app_user"),
        (get_analyst_engine(), "pharma_analyst_user"),
    ]:
        with eng.connect() as conn:
            row = conn.execute(
                text("""
                    SELECT current_user AS usr, r.rolsuper AS is_super
                    FROM pg_roles r
                    WHERE r.rolname = current_user
                """)
            ).mappings().one()
        assert row["usr"] == expected_user
        assert row["is_super"] is False


def test_security_definer_functions_owned_by_non_superuser_with_safe_search_path():
    """Verify all SECURITY DEFINER functions are owned by pharma_tx_owner (non-superuser)."""
    with get_app_engine().connect() as conn:
        funcs = conn.execute(
            text("""
                SELECT p.proname, r.rolname AS owner, r.rolsuper, p.proconfig
                FROM pg_proc p
                JOIN pg_namespace n ON n.oid = p.pronamespace
                JOIN pg_roles r ON r.oid = p.proowner
                WHERE n.nspname = 'public' AND p.prosecdef = TRUE
                ORDER BY p.proname
            """)
        ).mappings().all()

    names = {f["proname"] for f in funcs}
    assert {"register_purchase", "register_sale", "manage_create_product", "manage_update_product", "manage_delete_product"}.issubset(names)

    for f in funcs:
        assert f["owner"] == "pharma_tx_owner"
        assert f["rolsuper"] is False
        assert f["proconfig"] is not None
        assert any("search_path=pg_catalog, public, pg_temp" in c for c in f["proconfig"])


def test_analyst_role_is_strictly_read_only():
    """Verify pharma_analyst_user can read views but cannot mutate data or call transaction functions."""
    eng = get_analyst_engine()
    with eng.connect() as conn:
        # Allowed: read analytical views
        cnt = conn.execute(text("SELECT COUNT(*) FROM vw_daily_sales")).scalar_one()
        assert cnt > 0

        # Blocked: execute register_sale
        with pytest.raises(DBAPIError, match="permission denied"):
            with conn.begin_nested():
                conn.execute(text("SELECT register_sale('[]'::jsonb)"))

        # Blocked: execute manage_create_product
        with pytest.raises(DBAPIError, match="permission denied"):
            with conn.begin_nested():
                conn.execute(text("SELECT manage_create_product(1, 1, 'X', 'X', 10, 1, TRUE)"))

        # Blocked: direct DELETE on products
        with pytest.raises(DBAPIError, match="permission denied"):
            with conn.begin_nested():
                conn.execute(text("DELETE FROM products WHERE FALSE"))


def test_app_role_cannot_bypass_functions_but_can_run_audited_crud_in_rollback():
    """Verify pharma_app_user cannot directly mutate tables, while audited CRUD works (rolled back)."""
    eng = get_app_engine()
    with eng.connect() as conn:
        trans = conn.begin()
        try:
            # Direct table writes must be denied
            for bad_sql in [
                "UPDATE inventory_batches SET quantity_on_hand = 0 WHERE FALSE",
                "DELETE FROM products WHERE FALSE",
                "INSERT INTO sales DEFAULT VALUES",
            ]:
                with pytest.raises(DBAPIError, match="permission denied"):
                    with conn.begin_nested():
                        conn.execute(text(bad_sql))

            # Lookup real existing identity IDs dynamically (never hardcode sequence ID=1)
            cat_id = conn.execute(text("SELECT category_id FROM categories ORDER BY category_id LIMIT 1")).scalar_one()
            mfr_id = conn.execute(text("SELECT manufacturer_id FROM manufacturers ORDER BY manufacturer_id LIMIT 1")).scalar_one()

            # Audited SECURITY DEFINER product CRUD works and rolls back cleanly
            pid = conn.execute(
                text("SELECT manage_create_product(:c, :m, 'ROLLBACK-SEC-99', 'Temp Security SKU', 100.00, 5, TRUE)"),
                {"c": cat_id, "m": mfr_id},
            ).scalar_one()
            assert pid > 0
            conn.execute(
                text("SELECT manage_update_product(:pid, :c, :m, 'Temp Security SKU Updated', 120.00, 6, FALSE)"),
                {"pid": pid, "c": cat_id, "m": mfr_id},
            )
            deleted = conn.execute(text("SELECT manage_delete_product(:pid)"), {"pid": pid}).scalar_one()
            assert deleted is True
        finally:
            trans.rollback()


def test_sql_injection_payload_treated_as_literal_data():
    """Verify TC-034: parameterized queries treat SQL injection strings strictly as data."""
    payload = "'; DROP TABLE products; --"
    with get_app_engine().connect() as conn:
        rows = conn.execute(
            text("SELECT product_id FROM products WHERE product_name ILIKE :q"),
            {"q": f"%{payload}%"},
        ).all()
        total_products = conn.execute(text("SELECT COUNT(*) FROM products")).scalar_one()
    assert rows == []
    assert total_products == 1000


def test_env_is_not_tracked_by_git():
    """Verify TC-033: .env file is never tracked in Git."""
    res = subprocess.run(
        ["git", "ls-files", ".env"],
        cwd=PROJECT_ROOT,
        capture_output=True,
        text=True,
        check=True,
    )
    assert res.stdout.strip() == ""
