"""
Pharma Intelligence System
Central PostgreSQL database connection module.
"""

import os
from pathlib import Path

from dotenv import load_dotenv
from sqlalchemy import create_engine, text
from sqlalchemy.engine import URL


PROJECT_ROOT = Path(__file__).resolve().parents[1]

load_dotenv(PROJECT_ROOT / ".env")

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

DATABASE_URL = URL.create(
    drivername="postgresql+psycopg2",
    username=os.getenv("DB_USER"),
    password=os.getenv("DB_PASSWORD"),
    host=os.getenv("DB_HOST"),
    port=int(os.environ["DB_PORT"]),
    database=os.getenv("DB_NAME"),
)

engine = create_engine(
    DATABASE_URL,
    pool_pre_ping=True,
    pool_size=5,
    max_overflow=10,
    connect_args={
        "connect_timeout": 5,
        "options": "-c timezone=Europe/Istanbul",
    },
)


def get_engine():
    return engine


def check_connection():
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

    with engine.connect() as connection:
        result = connection.execute(query)
        return dict(result.mappings().one())


def get_database_summary():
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

    with engine.connect() as connection:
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
        engine.dispose()