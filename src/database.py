"""
Pharma Intelligence System
Central PostgreSQL database connection module.

Supports three explicit privilege tiers (ADR-003):
- Admin engine (get_engine): DB_USER / DB_PASSWORD (DDL, data loading, isolated tests)
- Operational application engine (get_app_engine): DB_APP_USER / DB_APP_PASSWORD (pharma_app)
- Read-only analyst engine (get_analyst_engine): DB_ANALYST_USER / DB_ANALYST_PASSWORD (pharma_analyst)
"""

import os
from pathlib import Path
from typing import Optional

from dotenv import load_dotenv
from sqlalchemy import create_engine, text
from sqlalchemy.engine import Engine, URL


PROJECT_ROOT = Path(__file__).resolve().parents[1]
ENV_FILE = Path(os.getenv("PHARMA_ENV_FILE", str(PROJECT_ROOT / ".env")))

load_dotenv(ENV_FILE)

REQUIRED_VARIABLES = [
    "DB_HOST",
    "DB_PORT",
    "DB_NAME",
    "DB_USER",
    "DB_PASSWORD",
]

missing_variables = [
    variable
    for variable in REQUIRED_VARIABLES
    if not os.getenv(variable)
]

if missing_variables:
    raise RuntimeError(
        "Missing database configuration: "
        + ", ".join(missing_variables)
    )


def _build_engine(user: str, password: str, pool_size: int = 5, max_overflow: int = 10) -> Engine:
    url = URL.create(
        drivername="postgresql+psycopg2",
        username=user,
        password=password,
        host=os.getenv("DB_HOST"),
        port=int(os.environ["DB_PORT"]),
        database=os.getenv("DB_NAME"),
    )
    return create_engine(
        url,
        pool_pre_ping=True,
        pool_size=pool_size,
        max_overflow=max_overflow,
        connect_args={
            "connect_timeout": 5,
            "options": "-c timezone=Europe/Istanbul",
        },
    )


DATABASE_URL = URL.create(
    drivername="postgresql+psycopg2",
    username=os.getenv("DB_USER"),
    password=os.getenv("DB_PASSWORD"),
    host=os.getenv("DB_HOST"),
    port=int(os.environ["DB_PORT"]),
    database=os.getenv("DB_NAME"),
)

engine = _build_engine(
    user=os.environ["DB_USER"],
    password=os.environ["DB_PASSWORD"],
    pool_size=5,
    max_overflow=10,
)

_app_engine: Optional[Engine] = None
_analyst_engine: Optional[Engine] = None


def get_engine() -> Engine:
    """Return administrative SQLAlchemy engine (for setup, loading, and isolated tests)."""
    return engine


def get_app_engine() -> Engine:
    """Return least-privilege operational engine (pharma_app_user, non-superuser)."""
    global _app_engine
    if _app_engine is None:
        load_dotenv(ENV_FILE, override=False)
        user = os.getenv("DB_APP_USER")
        password = os.getenv("DB_APP_PASSWORD")
        if not user or not password:
            raise RuntimeError(
                "Missing least-privilege application credentials (DB_APP_USER / DB_APP_PASSWORD). "
                "Run 'python -m src.setup_roles' to configure non-superuser database roles."
            )
        _app_engine = _build_engine(user=user, password=password, pool_size=8, max_overflow=12)
    return _app_engine


def get_analyst_engine() -> Engine:
    """Return strictly read-only analyst engine (pharma_analyst_user, for SQL Analytics Lab)."""
    global _analyst_engine
    if _analyst_engine is None:
        load_dotenv(ENV_FILE, override=False)
        user = os.getenv("DB_ANALYST_USER")
        password = os.getenv("DB_ANALYST_PASSWORD")
        if not user or not password:
            raise RuntimeError(
                "Missing least-privilege analyst credentials (DB_ANALYST_USER / DB_ANALYST_PASSWORD). "
                "Run 'python -m src.setup_roles' to configure non-superuser database roles."
            )
        _analyst_engine = _build_engine(user=user, password=password, pool_size=4, max_overflow=6)
    return _analyst_engine


def dispose_all_engines() -> None:
    """Cleanly dispose all initialized SQLAlchemy connection pools."""
    global _app_engine, _analyst_engine
    engine.dispose()
    if _app_engine is not None:
        _app_engine.dispose()
        _app_engine = None
    if _analyst_engine is not None:
        _analyst_engine.dispose()
        _analyst_engine = None


def check_connection(target_engine: Optional[Engine] = None):
    eng = target_engine or engine
    query = text("""
        SELECT
            current_database() AS database_name,
            current_user AS database_user,
            current_setting('server_version')
                AS postgresql_version,
            current_setting('TimeZone')
                AS timezone,
            CURRENT_TIMESTAMP AS connection_time
    """)

    with eng.connect() as connection:
        result = connection.execute(query)
        return dict(result.mappings().one())


def get_database_summary(target_engine: Optional[Engine] = None):
    eng = target_engine or engine
    query = text("""
        SELECT
            (
                SELECT COUNT(*)
                FROM information_schema.tables
                WHERE table_schema = 'public'
                  AND table_type = 'BASE TABLE'
            ) AS total_tables,
            (
                SELECT COUNT(*)
                FROM information_schema.views
                WHERE table_schema = 'public'
            ) AS total_views,
            (
                SELECT COUNT(*)
                FROM pg_indexes
                WHERE schemaname = 'public'
            ) AS total_indexes
    """)

    with eng.connect() as connection:
        result = connection.execute(query)
        return dict(result.mappings().one())


if __name__ == "__main__":
    try:
        print("=" * 55)
        print("PHARMA INTELLIGENCE SYSTEM")
        print("DATABASE CONNECTION TEST")
        print("=" * 55)

        for key, value in check_connection().items():
            print(f"{key}: {value}")

        print("\nDATABASE SUMMARY")

        for key, value in get_database_summary().items():
            print(f"{key}: {value}")

        print("\nSUCCESS: PostgreSQL connection established.")

    except Exception as error:
        print("\nERROR: Database connection test failed.")
        print(f"Error type: {type(error).__name__}")
        raise SystemExit(1) from None

    finally:
        dispose_all_engines()
