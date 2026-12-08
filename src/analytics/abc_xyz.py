"""
Pharma Intelligence System
Configurable ABC & XYZ Inventory Classification Engine.

Methodology:
- ABC (Value Importance): Ranks products by cumulative share of period sales revenue
  (or procurement expenditure, configurable via `metric`). Default thresholds:
  Class A <= 80%, Class B <= 95%, Class C > 95%.
- XYZ (Demand Stability): Measures monthly demand variability per product via the
  Coefficient of Variation (CV = std / mean across active months in window).
  Default thresholds: Class X (CV < 0.50, steady), Class Y (0.50 <= CV <= 1.00,
  seasonal/moderate), Class Z (CV > 1.00 or zero-demand, erratic/intermittent).

All underlying metrics are aggregated directly in PostgreSQL.
"""

from datetime import date
from typing import Dict, Optional

import numpy as np
import pandas as pd
from sqlalchemy import text

from src.database import get_app_engine


POLICY_RECOMMENDATIONS: Dict[str, str] = {
    "AX": "High value, steady demand — maintain tight automated replenishment and high service levels.",
    "AY": "High value, seasonal demand — adjust reorder points ahead of seasonal peaks; monitor FEFO closely.",
    "AZ": "High value, erratic demand — order conservatively in smaller batches to prevent capital lockup and expiry.",
    "BX": "Moderate value, steady demand — use standard periodic replenishment and monitor supplier unit cost.",
    "BY": "Moderate value, seasonal demand — plan pre-season stock buffers and clear surplus before off-season.",
    "BZ": "Moderate value, erratic demand — maintain lean safety stock and track batch expiration closely.",
    "CX": "Low value, steady demand — simplify ordering with larger infrequent batches (watch shelf life).",
    "CY": "Low value, seasonal demand — order only ahead of demand season; avoid carrying dead off-season stock.",
    "CZ": "Low value, erratic/zero demand — evaluate SKU rationalization, minimum-stock reduction, or deactivation.",
}


def compute_abc_xyz(
    start_date: date,
    end_date: date,
    metric: str = "revenue",  # "revenue" or "expenditure"
    a_threshold: float = 80.0,
    b_threshold: float = 95.0,
    x_cv_max: float = 0.50,
    y_cv_max: float = 1.00,
    engine=None,
) -> Dict[str, object]:
    """Compute configurable ABC/XYZ classification directly from PostgreSQL aggregates."""
    if not (10.0 <= a_threshold < b_threshold <= 99.5):
        raise ValueError("Thresholds must satisfy 10 <= a_threshold < b_threshold <= 99.5")
    if not (0.05 <= x_cv_max < y_cv_max <= 5.0):
        raise ValueError("CV thresholds must satisfy 0.05 <= x_cv_max < y_cv_max <= 5.0")

    eng = engine or get_app_engine()

    with eng.connect() as conn:
        # 1. Product-level value metric + active metadata directly from PostgreSQL
        if metric == "expenditure":
            val_sql = text("""
                SELECT
                    p.product_id,
                    p.barcode,
                    p.product_name,
                    c.category_name,
                    p.is_active,
                    COALESCE(SUM(pi.quantity), 0) AS total_units,
                    COALESCE(SUM(pi.quantity * pi.unit_cost), 0)::NUMERIC(16,2) AS metric_value
                FROM products p
                JOIN categories c ON c.category_id = p.category_id
                LEFT JOIN purchase_items pi ON pi.product_id = p.product_id
                LEFT JOIN purchases pu
                    ON pu.purchase_id = pi.purchase_id
                   AND (pu.purchased_at AT TIME ZONE 'Europe/Istanbul')::DATE BETWEEN :s AND :e
                GROUP BY p.product_id, p.barcode, p.product_name, c.category_name, p.is_active
            """)
        else:
            val_sql = text("""
                SELECT
                    p.product_id,
                    p.barcode,
                    p.product_name,
                    c.category_name,
                    p.is_active,
                    COALESCE(SUM(vsd.quantity), 0) AS total_units,
                    COALESCE(SUM(vsd.revenue), 0)::NUMERIC(16,2) AS metric_value
                FROM products p
                JOIN categories c ON c.category_id = p.category_id
                LEFT JOIN vw_sales_details vsd
                    ON vsd.product_id = p.product_id
                   AND vsd.sale_date BETWEEN :s AND :e
                GROUP BY p.product_id, p.barcode, p.product_name, c.category_name, p.is_active
            """)
        prod_df = pd.read_sql(val_sql, conn, params={"s": start_date, "e": end_date})

        # 2. Monthly demand series per product directly from PostgreSQL
        monthly_sql = text("""
            SELECT
                product_id,
                TO_CHAR(DATE_TRUNC('month', sale_date), 'YYYY-MM') AS ym,
                SUM(quantity) AS monthly_units
            FROM vw_sales_details
            WHERE sale_date BETWEEN :s AND :e
            GROUP BY product_id, DATE_TRUNC('month', sale_date)
        """)
        monthly_df = pd.read_sql(monthly_sql, conn, params={"s": start_date, "e": end_date})

    # Complete grid of months in [start_date, end_date] so zero-sale months count honestly in CV
    months_range = pd.period_range(start=start_date, end=end_date, freq="M")
    all_months = [str(m) for m in months_range]
    n_months = max(1, len(all_months))

    prod_df["metric_value"] = prod_df["metric_value"].astype(float)
    prod_df["total_units"] = prod_df["total_units"].astype(int)
    prod_df = prod_df.sort_values(by=["metric_value", "product_id"], ascending=[False, True]).reset_index(drop=True)

    total_value = float(prod_df["metric_value"].sum())
    if total_value > 0:
        prod_df["value_share_pct"] = (prod_df["metric_value"] / total_value) * 100.0
        prod_df["cumulative_share_pct"] = prod_df["value_share_pct"].cumsum()
    else:
        prod_df["value_share_pct"] = 0.0
        prod_df["cumulative_share_pct"] = 0.0

    # Assign ABC class cleanly (using prior cumulative share so the crossing item sits in the higher tier)
    prior_cum = prod_df["cumulative_share_pct"].shift(1, fill_value=0.0)
    abc_classes = []
    for val, pc in zip(prod_df["metric_value"], prior_cum):
        if val <= 0:
            abc_classes.append("C")
        elif pc < a_threshold:
            abc_classes.append("A")
        elif pc < b_threshold:
            abc_classes.append("B")
        else:
            abc_classes.append("C")
    prod_df["abc_class"] = abc_classes

    # Compute monthly demand mean, std, and CV across all calendar months in window
    if not monthly_df.empty:
        piv = monthly_df.pivot_table(
            index="product_id", columns="ym", values="monthly_units", fill_value=0.0
        ).reindex(columns=all_months, fill_value=0.0)
        means = piv.mean(axis=1)
        stds = piv.std(axis=1, ddof=0)
        cvs = pd.Series(np.where(means > 0, stds / means, np.nan), index=piv.index)
        stats_df = pd.DataFrame(
            {
                "product_id": piv.index,
                "avg_monthly_units": means.values,
                "std_monthly_units": stds.values,
                "demand_cv": cvs.values,
            }
        )
        prod_df = prod_df.merge(stats_df, on="product_id", how="left")
    else:
        prod_df["avg_monthly_units"] = 0.0
        prod_df["std_monthly_units"] = 0.0
        prod_df["demand_cv"] = np.nan

    prod_df["avg_monthly_units"] = prod_df["avg_monthly_units"].fillna(0.0).round(2)
    prod_df["std_monthly_units"] = prod_df["std_monthly_units"].fillna(0.0).round(2)

    xyz_classes = []
    for cv in prod_df["demand_cv"]:
        if pd.isna(cv):
            xyz_classes.append("Z")
        elif cv < x_cv_max:
            xyz_classes.append("X")
        elif cv <= y_cv_max:
            xyz_classes.append("Y")
        else:
            xyz_classes.append("Z")
    prod_df["xyz_class"] = xyz_classes
    prod_df["segment"] = prod_df["abc_class"] + prod_df["xyz_class"]
    prod_df["policy_hint"] = prod_df["segment"].map(POLICY_RECOMMENDATIONS)

    # Build 3x3 matrix summary
    matrix = []
    for abc in ("A", "B", "C"):
        for xyz in ("X", "Y", "Z"):
            seg = abc + xyz
            sub = prod_df[prod_df["segment"] == seg]
            val_sum = round(float(sub["metric_value"].sum()), 2)
            matrix.append(
                {
                    "abc": abc,
                    "xyz": xyz,
                    "segment": seg,
                    "sku_count": int(len(sub)),
                    "sku_share_pct": round((len(sub) / max(1, len(prod_df))) * 100.0, 2),
                    "total_value": val_sum,
                    "value_share_pct": round((val_sum / total_value) * 100.0, 2) if total_value > 0 else 0.0,
                    "policy_hint": POLICY_RECOMMENDATIONS[seg],
                }
            )

    abc_summary = []
    for cls in ("A", "B", "C"):
        sub = prod_df[prod_df["abc_class"] == cls]
        val_sum = round(float(sub["metric_value"].sum()), 2)
        abc_summary.append(
            {
                "abc_class": cls,
                "sku_count": int(len(sub)),
                "sku_share_pct": round((len(sub) / max(1, len(prod_df))) * 100.0, 2),
                "total_value": val_sum,
                "value_share_pct": round((val_sum / total_value) * 100.0, 2) if total_value > 0 else 0.0,
            }
        )

    xyz_summary = []
    for cls in ("X", "Y", "Z"):
        sub = prod_df[prod_df["xyz_class"] == cls]
        val_sum = round(float(sub["metric_value"].sum()), 2)
        xyz_summary.append(
            {
                "xyz_class": cls,
                "sku_count": int(len(sub)),
                "sku_share_pct": round((len(sub) / max(1, len(prod_df))) * 100.0, 2),
                "total_value": val_sum,
                "value_share_pct": round((val_sum / total_value) * 100.0, 2) if total_value > 0 else 0.0,
            }
        )

    # Clean NaN for JSON serialization
    items_out = []
    for row in prod_df.itertuples(index=False):
        items_out.append(
            {
                "product_id": int(row.product_id),
                "barcode": str(row.barcode),
                "product_name": str(row.product_name),
                "category_name": str(row.category_name),
                "is_active": bool(row.is_active),
                "total_units": int(row.total_units),
                "metric_value": round(float(row.metric_value), 2),
                "value_share_pct": round(float(row.value_share_pct), 3),
                "cumulative_share_pct": round(float(row.cumulative_share_pct), 2),
                "avg_monthly_units": round(float(row.avg_monthly_units), 2),
                "demand_cv": None if pd.isna(row.demand_cv) else round(float(row.demand_cv), 3),
                "abc_class": str(row.abc_class),
                "xyz_class": str(row.xyz_class),
                "segment": str(row.segment),
                "policy_hint": str(row.policy_hint),
            }
        )

    return {
        "meta": {
            "start_date": start_date.isoformat(),
            "end_date": end_date.isoformat(),
            "months_evaluated": n_months,
            "metric": metric,
            "thresholds": {
                "a_cumulative_pct": a_threshold,
                "b_cumulative_pct": b_threshold,
                "x_cv_max": x_cv_max,
                "y_cv_max": y_cv_max,
            },
            "total_value": round(total_value, 2),
            "total_skus": len(items_out),
            "methodology": (
                "ABC ranks SKUs by cumulative share of selected value metric; XYZ classifies "
                "monthly demand stability using Coefficient of Variation (CV = std / mean across "
                "all calendar months in the reporting window). Clinical VEN classification is out of scope."
            ),
        },
        "abc_summary": abc_summary,
        "xyz_summary": xyz_summary,
        "matrix": matrix,
        "products": items_out,
    }
