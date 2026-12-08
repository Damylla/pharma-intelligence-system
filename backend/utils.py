"""Shared helpers for temporal date handling, Decimal serialization, and safe DB errors."""

from datetime import date, datetime, timedelta
from decimal import Decimal
from typing import Any, Optional, Tuple
from zoneinfo import ZoneInfo

from fastapi import HTTPException
from sqlalchemy.exc import DBAPIError, IntegrityError, OperationalError

from src.synthetic.config import END_DATE, START_DATE, TIMEZONE

ISTANBUL_TZ = ZoneInfo(TIMEZONE)
SIMULATION_START = START_DATE
SIMULATION_REFERENCE = END_DATE


def istanbul_today() -> date:
    return datetime.now(ISTANBUL_TZ).date()


def resolve_reference_date(reference_date: Optional[date] = None) -> date:
    return reference_date or SIMULATION_REFERENCE


def resolve_date_range(
    start_date: Optional[date],
    end_date: Optional[date],
    reference_date: Optional[date] = None,
) -> Tuple[date, date, date]:
    ref = resolve_reference_date(reference_date)
    end = end_date or ref
    start = start_date or (end - timedelta(days=89))
    if start > end:
        raise HTTPException(status_code=400, detail="start_date cannot be after end_date.")
    return start, end, ref


def previous_period_range(start: date, end: date) -> Tuple[date, date]:
    span_days = (end - start).days + 1
    prev_end = start - timedelta(days=1)
    prev_start = prev_end - timedelta(days=span_days - 1)
    return prev_start, prev_end


def pct_change(current: float, previous: float) -> Optional[float]:
    if previous is None or previous == 0:
        return None
    return round(((current - previous) / abs(previous)) * 100.0, 2)


def clean_value(val: Any) -> Any:
    if isinstance(val, Decimal):
        return float(val)
    if isinstance(val, (date, datetime)):
        return val.isoformat()
    return val


def clean_rows(rows) -> list[dict[str, Any]]:
    return [{k: clean_value(v) for k, v in dict(r).items()} for r in rows]


def translate_db_error(exc: Exception) -> HTTPException:
    """Convert PostgreSQL exceptions into clear user-facing HTTP errors without leaking secrets."""
    if isinstance(exc, OperationalError):
        return HTTPException(
            status_code=503,
            detail="Database connection is currently unavailable. Please verify PostgreSQL is running.",
        )
    if isinstance(exc, (IntegrityError, DBAPIError)):
        raw_msg = str(getattr(exc, "orig", exc)).splitlines()[0].strip()
        # Strip noisy psycopg2 prefixes while keeping PostgreSQL business-rule messages clear
        for prefix in ("ERROR:", "CONTEXT:"):
            if raw_msg.startswith(prefix):
                raw_msg = raw_msg[len(prefix) :].strip()
        lower = raw_msg.lower()
        if "duplicate key value" in lower:
            return HTTPException(
                status_code=409,
                detail="A record with that unique value (e.g., barcode or name) already exists.",
            )
        if "foreign key constraint" in lower:
            return HTTPException(
                status_code=409,
                detail="Operation blocked by referential integrity: referenced record is missing or still linked to historical records.",
            )
        if "permission denied" in lower or "insufficient_privilege" in lower:
            return HTTPException(
                status_code=403,
                detail="Operation denied by PostgreSQL role permissions.",
            )
        if any(
            kw in lower
            for kw in (
                "insufficient stock",
                "inactive",
                "expired",
                "cannot be empty",
                "cannot be negative",
                "not found",
                "cannot be deleted",
                "cannot purchase",
                "before inventory acquisition",
                "must contain at least",
                "invalid product",
                "historical records",
            )
        ):
            return HTTPException(status_code=400, detail=raw_msg)
        return HTTPException(
            status_code=400,
            detail=f"Database validation rejected the request: {raw_msg}",
        )
    return HTTPException(status_code=500, detail="An unexpected internal error occurred.")
