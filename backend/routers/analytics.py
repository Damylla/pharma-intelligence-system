"""Analytics router — Configurable ABC/XYZ Classification and Chronological Demand Forecasting."""

from datetime import date
from typing import Optional

from fastapi import APIRouter, Query
from sqlalchemy import text

from backend.utils import clean_rows, resolve_date_range, translate_db_error
from src.database import get_app_engine

router = APIRouter(prefix="/analytics", tags=["Advanced Analytics"])


@router.get("/abc-xyz")
def get_abc_xyz(
    start_date: Optional[date] = Query(default=None),
    end_date: Optional[date] = Query(default=None),
    reference_date: Optional[date] = Query(default=None),
    metric: str = Query(default="revenue", pattern="^(revenue|expenditure)$"),
    a_threshold: float = Query(default=80.0, ge=50.0, le=95.0),
    b_threshold: float = Query(default=95.0, ge=60.0, le=99.0),
    x_cv_max: float = Query(default=0.50, ge=0.1, le=2.0),
    y_cv_max: float = Query(default=1.00, ge=0.3, le=3.5),
):
    from src.analytics.abc_xyz import compute_abc_xyz

    start, end, _ = resolve_date_range(start_date, end_date, reference_date)
    try:
        return compute_abc_xyz(
            start_date=start,
            end_date=end,
            metric=metric,
            a_threshold=a_threshold,
            b_threshold=b_threshold,
            x_cv_max=x_cv_max,
            y_cv_max=y_cv_max,
        )
    except Exception as exc:
        raise translate_db_error(exc) from exc


@router.get("/forecast")
def get_demand_forecast(
    category_id: Optional[int] = Query(default=None),
    target: str = Query(default="units", pattern="^(units|revenue)$"),
    horizon_days: int = Query(default=30, ge=7, le=90),
):
    from src.analytics.forecasting import run_demand_forecast

    try:
        result = run_demand_forecast(
            category_id=category_id,
            target=target,
            horizon_days=horizon_days,
        )
        engine = get_app_engine()
        with engine.connect() as conn:
            cats = clean_rows(
                conn.execute(text("SELECT category_id, category_name FROM categories ORDER BY category_name")).mappings().all()
            )
        return {**result, "categories_lookup": cats}
    except Exception as exc:
        raise translate_db_error(exc) from exc
