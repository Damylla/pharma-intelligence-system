"""
Pharma Intelligence System
Least-privilege PostgreSQL role and credential initializer (ADR-003).

Applies database/security_hardening.sql using the existing administrator
connection, generates cryptographically random local development passwords
for pharma_app_user and pharma_analyst_user (if not already present in .env),
updates PostgreSQL role passwords securely via parameterized execution, and
stores them exclusively in the Git-ignored .env file without ever printing
secrets to stdout.
"""

import os
from pathlib import Path
import secrets

from dotenv import load_dotenv
from psycopg2 import sql as pg_sql
from sqlalchemy import text

from src.database import PROJECT_ROOT, get_engine


ENV_PATH = PROJECT_ROOT / ".env"
HARDENING_SQL = PROJECT_ROOT / "database" / "security_hardening.sql"


def _upsert_env_vars(updates: dict[str, str]) -> None:
    """Safely add or update key=value lines in .env without losing existing keys."""
    existing_lines = ENV_PATH.read_text(encoding="utf-8").splitlines() if ENV_PATH.exists() else []
    seen = set()
    out_lines = []
    for line in existing_lines:
        stripped = line.strip()
        if not stripped or stripped.startswith("#") or "=" not in line:
            out_lines.append(line)
            continue
        key = line.split("=", 1)[0].strip()
        if key in updates:
            out_lines.append(f"{key}={updates[key]}")
            seen.add(key)
        else:
            out_lines.append(line)

    for key, val in updates.items():
        if key not in seen:
            out_lines.append(f"{key}={val}")

    ENV_PATH.write_text("\n".join(out_lines) + "\n", encoding="utf-8")


def setup_least_privilege_roles() -> None:
    load_dotenv(ENV_PATH, override=True)

    app_user = os.getenv("DB_APP_USER") or "pharma_app_user"
    app_pass = os.getenv("DB_APP_PASSWORD") or secrets.token_urlsafe(24)
    analyst_user = os.getenv("DB_ANALYST_USER") or "pharma_analyst_user"
    analyst_pass = os.getenv("DB_ANALYST_PASSWORD") or secrets.token_urlsafe(24)

    engine = get_engine()
    raw = engine.raw_connection()
    try:
        with raw.cursor() as cur:
            cur.execute(HARDENING_SQL.read_text(encoding="utf-8-sig"))
            cur.execute(
                pg_sql.SQL("ALTER ROLE {} WITH LOGIN PASSWORD %s").format(
                    pg_sql.Identifier(app_user)
                ),
                (app_pass,),
            )
            cur.execute(
                pg_sql.SQL("ALTER ROLE {} WITH LOGIN PASSWORD %s").format(
                    pg_sql.Identifier(analyst_user)
                ),
                (analyst_pass,),
            )
        raw.commit()
    except Exception:
        raw.rollback()
        raise
    finally:
        raw.close()

    _upsert_env_vars(
        {
            "DB_APP_USER": app_user,
            "DB_APP_PASSWORD": app_pass,
            "DB_ANALYST_USER": analyst_user,
            "DB_ANALYST_PASSWORD": analyst_pass,
        }
    )

    # Verify non-superuser ownership and role metadata (never print passwords)
    with engine.connect() as conn:
        funcs = conn.execute(
            text("""
                SELECT p.proname, r.rolname AS owner, r.rolsuper AS owner_is_super,
                       p.prosecdef, p.proconfig
                FROM pg_proc p
                JOIN pg_namespace n ON n.oid = p.pronamespace
                JOIN pg_roles r ON r.oid = p.proowner
                WHERE n.nspname = 'public' AND p.prosecdef = TRUE
                ORDER BY p.proname
            """)
        ).mappings().all()

        roles = conn.execute(
            text("""
                SELECT rolname, rolcanlogin, rolsuper
                FROM pg_roles
                WHERE rolname LIKE 'pharma%'
                ORDER BY rolname
            """)
        ).mappings().all()

    print("=== LEAST-PRIVILEGE SECURITY HARDENING VERIFIED ===")
    print("Roles configured:")
    for r in roles:
        print(f"  - {r['rolname']}: can_login={r['rolcanlogin']}, superuser={r['rolsuper']}")
    print("SECURITY DEFINER functions:")
    for f in funcs:
        assert not f["owner_is_super"], f"Function {f['proname']} still owned by superuser!"
        print(
            f"  - {f['proname']}: owner={f['owner']} (superuser={f['owner_is_super']}), "
            f"config={f['proconfig']}"
        )
    print("Credentials written exclusively to git-ignored .env (redacted from output).")


if __name__ == "__main__":
    setup_least_privilege_roles()
