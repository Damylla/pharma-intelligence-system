"""
Pharma Intelligence System — FastAPI Application Entry Point.

Serves modular REST APIs backed by PostgreSQL 18.7 using least-privilege
non-superuser connection pools (pharma_app_user for operational endpoints,
pharma_analyst_user for read-only SQL Analytics Lab).
"""

from contextlib import asynccontextmanager
import os

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from backend.routers import (
    analytics,
    health,
    inventory,
    overview,
    profitability,
    risk,
    sales,
    sql_lab,
    suppliers,
    transactions,
)
from src.database import check_connection, dispose_all_engines, get_app_engine


@asynccontextmanager
async def lifespan(_app: FastAPI):
    yield
    dispose_all_engines()


app = FastAPI(
    title="Pharma Intelligence System API",
    description=(
        "Database-driven Pharmacy Inventory, Sales Analytics, Profitability, Risk, "
        "FEFO Transaction Processing, ABC/XYZ Classification, and Demand Forecasting API."
    ),
    version="1.0.0",
    lifespan=lifespan,
)

raw_origins = os.getenv(
    "CORS_ORIGINS",
    "http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173,http://127.0.0.1:4173",
)
allowed_origins = [o.strip() for o in raw_origins.split(",") if o.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization"],
)


@app.exception_handler(Exception)
async def safe_exception_handler(_request: Request, _exc: Exception):
    return JSONResponse(
        status_code=500,
        content={"detail": "An internal server error occurred. No credentials or internal details were exposed."},
    )


@app.get("/api/ping", tags=["System Health"])
def ping():
    return {"status": "ok", "service": "pharma-intelligence-api"}


@app.get("/api/ready", tags=["System Health"])
def readiness():
    """Verify both FastAPI runtime and live least-privilege PostgreSQL connectivity."""
    try:
        info = check_connection(get_app_engine())
        return {
            "status": "ready",
            "service": "pharma-intelligence-api",
            "database": "connected",
            "database_name": info["database_name"],
            "role": info["database_user"],
            "postgresql_version": info["postgresql_version"],
        }
    except Exception:
        return JSONResponse(
            status_code=503,
            content={
                "status": "not_ready",
                "service": "pharma-intelligence-api",
                "database": "disconnected",
                "detail": "Database connection is not ready.",
            },
        )


app.include_router(overview.router, prefix="/api")
app.include_router(sales.router, prefix="/api")
app.include_router(inventory.router, prefix="/api")
app.include_router(profitability.router, prefix="/api")
app.include_router(risk.router, prefix="/api")
app.include_router(suppliers.router, prefix="/api")
app.include_router(transactions.router, prefix="/api")
app.include_router(sql_lab.router, prefix="/api")
app.include_router(analytics.router, prefix="/api")
app.include_router(health.router, prefix="/api")
