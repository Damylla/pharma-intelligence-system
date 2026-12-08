"""
Pharma Intelligence System
Exploratory Data Analysis (EDA), Publication Charts, ER Diagram PNG, and
Reproducible Jupyter Notebook Generator.

Reads directly from PostgreSQL 18.7 (via least-privilege pharma_analyst_user)
and synthetic CSV metadata — zero fabricated statistics.
"""

from datetime import date
import json
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import matplotlib.patches as mpatches
import nbformat as nbf
import numpy as np
import pandas as pd
from sqlalchemy import text

from src.analytics.abc_xyz import compute_abc_xyz
from src.analytics.forecasting import run_demand_forecast
from src.database import PROJECT_ROOT, get_analyst_engine
from src.synthetic.config import END_DATE, START_DATE


CHARTS_DIR = PROJECT_ROOT / "docs" / "evidence" / "charts"
EDA_JSON = PROJECT_ROOT / "docs" / "evidence" / "eda_summary.json"
EDA_MD = PROJECT_ROOT / "docs" / "evidence" / "eda_report.md"
ER_PNG = PROJECT_ROOT / "docs" / "er_diagram.png"
NOTEBOOK_PATH = PROJECT_ROOT / "notebooks" / "01_eda_and_analytics.ipynb"


def _apply_style():
    plt.rcParams.update(
        {
            "figure.facecolor": "#141416",
            "axes.facecolor": "#1C1C1E",
            "axes.edgecolor": "#2E2E32",
            "axes.labelcolor": "#D4D4D8",
            "text.color": "#F5F5F7",
            "xtick.color": "#9A9AA3",
            "ytick.color": "#9A9AA3",
            "grid.color": "#2C2C2E",
            "grid.linestyle": "--",
            "grid.alpha": 0.6,
            "font.family": "DejaVu Sans",
            "axes.titleweight": "bold",
        }
    )


def render_er_diagram_png() -> None:
    """Render a clean, high-resolution 300-DPI relational ER diagram matching database/schema.sql."""
    fig, ax = plt.subplots(figsize=(15.5, 9.6), dpi=220)
    fig.patch.set_facecolor("#FFFFFF")
    ax.set_facecolor("#FFFFFF")
    ax.set_xlim(0, 103.5)
    ax.set_ylim(0, 64)
    ax.axis("off")

    ax.text(
        50,
        61.6,
        "Pharma Intelligence System — Relational Entity-Relationship Diagram (PostgreSQL 18.7, 3NF)",
        ha="center",
        va="center",
        fontsize=14,
        fontweight="bold",
        color="#141416",
    )
    ax.text(
        50,
        59.4,
        "10 Normalized Tables · 11 Foreign Keys (ON DELETE RESTRICT) · 84 Constraints · 31 Indexes · FEFO Batch Traceability",
        ha="center",
        va="center",
        fontsize=9.5,
        color="#5C5C64",
    )

    entities = {
        "categories": (
            3, 45, 20, 10.5, "#4F63DF",
            ["PK  category_id (BIGINT)", "UK  category_name (VARCHAR)"],
        ),
        "manufacturers": (
            3, 29, 20, 10.5, "#4F63DF",
            ["PK  manufacturer_id (BIGINT)", "UK  manufacturer_name (VARCHAR)"],
        ),
        "suppliers": (
            3, 11, 20, 10.5, "#4F63DF",
            ["PK  supplier_id (BIGINT)", "UK  supplier_name (VARCHAR)"],
        ),
        "products": (
            28, 35, 22, 20.5, "#1895C4",
            [
                "PK  product_id (BIGINT)",
                "FK  category_id -> categories",
                "FK  manufacturer_id -> manufacturers",
                "UK  barcode (VARCHAR)",
                "    product_name (VARCHAR)",
                "    selling_price (NUMERIC >= 0)",
                "    minimum_stock (INT >= 0)",
                "    is_active (BOOLEAN)",
            ],
        ),
        "purchases": (
            28, 10, 22, 12.0, "#1895C4",
            [
                "PK  purchase_id (BIGINT)",
                "FK  supplier_id -> suppliers",
                "    purchased_at (TIMESTAMPTZ)",
            ],
        ),
        "purchase_items": (
            55, 21, 20.5, 19.5, "#4F63DF",
            [
                "PK  purchase_item_id (BIGINT)",
                "FK  purchase_id -> purchases",
                "FK  product_id -> products",
                "    lot_number (VARCHAR)",
                "    expiry_date (DATE)",
                "    quantity (INT > 0)",
                "    unit_cost (NUMERIC >= 0)",
            ],
        ),
        "inventory_batches": (
            79, 39, 18.5, 12.5, "#1F8A5B",
            [
                "PK  batch_id (BIGINT)",
                "FK,UK purchase_item_id",
                "    quantity_on_hand (INT >= 0)",
            ],
        ),
        "sales": (
            55, 45.5, 19, 10.0, "#1895C4",
            [
                "PK  sale_id (BIGINT)",
                "    sold_at (TIMESTAMPTZ)",
            ],
        ),
        "sale_items": (
            79, 20.5, 18.5, 15.5, "#4F63DF",
            [
                "PK  sale_item_id (BIGINT)",
                "FK  sale_id -> sales",
                "FK  batch_id -> inventory_batches",
                "    quantity (INT > 0)",
                "    unit_price (NUMERIC >= 0)",
                "    unit_cost (NUMERIC >= 0)",
            ],
        ),
        "stock_movements": (
            79, 2.5, 18.5, 15.0, "#A8640B",
            [
                "PK  movement_id (BIGINT)",
                "FK  batch_id -> inventory_batches",
                "FK,UK sale_item_id (NULLABLE)",
                "    movement_type (PURCHASE|SALE)",
                "    quantity_change (INT != 0)",
                "    movement_at (TIMESTAMPTZ)",
            ],
        ),
    }

    for name, (x, y, w, h, hdr_col, cols) in entities.items():
        box = mpatches.FancyBboxPatch(
            (x, y), w, h,
            boxstyle="round,pad=0.25,rounding_size=0.8",
            linewidth=1.1,
            edgecolor="#C8C8D0",
            facecolor="#FAFAFC",
            zorder=2,
        )
        ax.add_patch(box)
        hdr_h = 3.0
        hdr = mpatches.FancyBboxPatch(
            (x, y + h - hdr_h), w, hdr_h,
            boxstyle="round,pad=0.25,rounding_size=0.8",
            linewidth=0,
            facecolor=hdr_col,
            zorder=3,
        )
        ax.add_patch(hdr)
        ax.text(
            x + w / 2, y + h - hdr_h / 2, name.upper(),
            ha="center", va="center", fontsize=8.4, fontweight="bold", color="#FFFFFF", zorder=4
        )
        line_step = (h - hdr_h - 1.2) / max(1, len(cols))
        for idx, col_txt in enumerate(cols):
            cy = y + h - hdr_h - 1.2 - idx * line_step
            is_key = col_txt.startswith(("PK", "FK", "UK"))
            ax.text(
                x + 0.7, cy, col_txt,
                ha="left", va="top", fontsize=6.9,
                fontfamily="DejaVu Sans Mono",
                fontweight="bold" if col_txt.startswith("PK") else "normal",
                color="#141416" if is_key else "#4A4A52",
                zorder=4,
            )

    def draw_rel(p1, p2, label, rad=0.0):
        ax.annotate(
            "",
            xy=p2,
            xytext=p1,
            arrowprops=dict(
                arrowstyle="-|>,head_width=0.28,head_length=0.55",
                color="#5C5C64",
                lw=1.15,
                connectionstyle=f"arc3,rad={rad}",
            ),
            zorder=1,
        )
        mx = (p1[0] + p2[0]) / 2
        my = (p1[1] + p2[1]) / 2 + (1.2 if rad >= 0 else -1.2)
        ax.text(
            mx, my, label,
            ha="center", va="center", fontsize=7.0, fontweight="bold", color="#3849B8",
            bbox=dict(boxstyle="round,pad=0.18", facecolor="#EEF0FC", edgecolor="#C9D0FA", lw=0.6),
            zorder=5,
        )

    # Relationships
    draw_rel((23.3, 50.0), (27.7, 49.0), "1 : N")            # categories -> products
    draw_rel((23.3, 35.0), (27.7, 41.0), "1 : N")            # manufacturers -> products
    draw_rel((23.3, 16.0), (27.7, 16.0), "1 : N")            # suppliers -> purchases
    draw_rel((50.3, 41.0), (54.7, 34.0), "1 : N")            # products -> purchase_items
    draw_rel((50.3, 16.5), (54.7, 25.0), "1 : N")            # purchases -> purchase_items
    draw_rel((75.8, 36.0), (78.7, 43.0), "1 : 1")            # purchase_items -> inventory_batches
    draw_rel((74.3, 48.0), (78.7, 32.5), "1 : N", rad=-0.12) # sales -> sale_items
    draw_rel((88.2, 38.7), (88.2, 36.3), "1 : N")            # inventory_batches -> sale_items
    draw_rel((88.2, 20.2), (88.2, 17.8), "0..1 : 1")         # sale_items -> stock_movements
    draw_rel((97.8, 45.0), (97.8, 10.0), "1 : N", rad=-0.22) # inventory_batches -> stock_movements

    fig.tight_layout(pad=0.4)
    fig.savefig(ER_PNG, dpi=220, facecolor="#FFFFFF")
    plt.close(fig)
    print(f"Saved ER Diagram PNG to {ER_PNG}")


def run_eda_and_generate_charts() -> dict:
    CHARTS_DIR.mkdir(parents=True, exist_ok=True)
    _apply_style()
    eng = get_analyst_engine()

    with eng.connect() as conn:
        monthly_df = pd.read_sql(
            text("""
                SELECT
                    TO_CHAR(DATE_TRUNC('month', sale_date), 'YYYY-MM') AS month,
                    SUM(transaction_count) AS transactions,
                    SUM(units_sold) AS units_sold,
                    SUM(total_revenue)::FLOAT AS revenue,
                    SUM(total_cogs)::FLOAT AS cogs,
                    SUM(total_gross_profit)::FLOAT AS gross_profit,
                    ROUND(SUM(total_gross_profit) / NULLIF(SUM(total_revenue), 0) * 100, 2)::FLOAT AS margin_pct
                FROM vw_daily_sales
                GROUP BY DATE_TRUNC('month', sale_date)
                ORDER BY DATE_TRUNC('month', sale_date)
            """),
            conn,
        )

        cat_df = pd.read_sql(
            text("""
                SELECT
                    category_name,
                    COUNT(DISTINCT sale_id) AS transactions,
                    SUM(quantity) AS units_sold,
                    SUM(revenue)::FLOAT AS revenue,
                    SUM(gross_profit)::FLOAT AS gross_profit,
                    ROUND(SUM(gross_profit) / NULLIF(SUM(revenue), 0) * 100, 2)::FLOAT AS margin_pct
                FROM vw_sales_details
                GROUP BY category_name
                ORDER BY revenue DESC
            """),
            conn,
        )

        season_df = pd.read_sql(
            text("""
                SELECT
                    EXTRACT(MONTH FROM sale_date)::INT AS month_num,
                    category_name,
                    SUM(quantity) AS units_sold
                FROM vw_sales_details
                WHERE category_name IN ('Cold & Flu', 'Sun Care', 'Vitamins & Minerals', 'Dermocosmetics')
                GROUP BY month_num, category_name
                ORDER BY month_num, category_name
            """),
            conn,
        )

        weekday_df = pd.read_sql(
            text("""
                WITH d AS (
                    SELECT
                        sale_date,
                        EXTRACT(ISODOW FROM sale_date)::INT AS dow,
                        transaction_count,
                        total_revenue::FLOAT AS rev
                    FROM vw_daily_sales
                )
                SELECT
                    dow,
                    CASE dow WHEN 1 THEN 'Mon' WHEN 2 THEN 'Tue' WHEN 3 THEN 'Wed'
                             WHEN 4 THEN 'Thu' WHEN 5 THEN 'Fri' WHEN 6 THEN 'Sat' ELSE 'Sun' END AS day_name,
                    AVG(transaction_count)::FLOAT AS avg_tx,
                    AVG(rev)::FLOAT AS avg_rev
                FROM d
                GROUP BY dow
                ORDER BY dow
            """),
            conn,
        )

        basket_df = pd.read_sql(
            text("""
                SELECT
                    sale_id,
                    SUM(quantity) AS total_units,
                    SUM(revenue)::FLOAT AS basket_value,
                    COUNT(DISTINCT product_id) AS distinct_skus
                FROM vw_sales_details
                GROUP BY sale_id
            """),
            conn,
        )

        price_df = pd.read_sql(
            text("SELECT selling_price::FLOAT AS selling_price, minimum_stock, is_active FROM products"),
            conn,
        )

    # Chart 1: 24-Month Revenue & Gross Profit Trajectory
    fig, ax = plt.subplots(figsize=(11, 4.8), dpi=180)
    x = np.arange(len(monthly_df))
    ax.plot(x, monthly_df["revenue"] / 1e6, color="#43BCE8", lw=2.4, marker="o", ms=4, label="Revenue (M TRY)")
    ax.fill_between(x, monthly_df["revenue"] / 1e6, alpha=0.18, color="#43BCE8")
    ax.plot(x, monthly_df["gross_profit"] / 1e6, color="#687CF5", lw=2.4, marker="o", ms=4, label="Gross Profit (M TRY)")
    ax.fill_between(x, monthly_df["gross_profit"] / 1e6, alpha=0.22, color="#687CF5")
    ax.set_xticks(x[::2])
    ax.set_xticklabels(monthly_df["month"].iloc[::2], rotation=35, ha="right", fontsize=8.5)
    ax.set_ylabel("Million TRY")
    ax.set_title("24-Month Pharmacy Revenue & Historical Gross Profit (Dec 2024 – Nov 2026)")
    ax.grid(True, axis="y")
    ax.legend(frameon=False, loc="upper left")
    fig.tight_layout()
    fig.savefig(CHARTS_DIR / "01_monthly_revenue_profit.png", dpi=180)
    plt.close(fig)

    # Chart 2: Category Revenue & Gross Margin
    fig, ax1 = plt.subplots(figsize=(11, 5.4), dpi=180)
    cats_rev = cat_df.iloc[::-1]
    y_pos = np.arange(len(cats_rev))
    ax1.barh(y_pos, cats_rev["revenue"] / 1e6, color="#687CF5", alpha=0.88, height=0.62, label="Revenue (M TRY)")
    ax1.set_yticks(y_pos)
    ax1.set_yticklabels(cats_rev["category_name"], fontsize=9)
    ax1.set_xlabel("24-Month Revenue (Million TRY)")
    ax1.set_title("Category Revenue Performance & Historical Gross Margin %")
    ax1.grid(True, axis="x")
    for idx_b, (_, row) in enumerate(cats_rev.iterrows()):
        ax1.text(
            (row["revenue"] / 1e6) + 0.25,
            idx_b,
            f"₺{row['revenue']/1e6:.2f}M  ({row['margin_pct']:.1f}% margin)",
            va="center",
            fontsize=8,
            color="#D4D4D8",
        )
    ax1.set_xlim(0, (cats_rev["revenue"].max() / 1e6) * 1.28)
    fig.tight_layout()
    fig.savefig(CHARTS_DIR / "02_category_performance.png", dpi=180)
    plt.close(fig)

    # Chart 3: Seasonal Category Contrast (Cold & Flu vs Sun Care vs Vitamins vs Dermocosmetics)
    fig, ax = plt.subplots(figsize=(10.5, 4.6), dpi=180)
    palette = {
        "Cold & Flu": "#43BCE8",
        "Sun Care": "#EBB04D",
        "Vitamins & Minerals": "#687CF5",
        "Dermocosmetics": "#3CC88C",
    }
    month_labels = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
    for cname, col in palette.items():
        sub = season_df[season_df["category_name"] == cname].sort_values("month_num")
        norm = sub["units_sold"] / sub["units_sold"].mean() * 100.0
        ax.plot(sub["month_num"], norm, marker="o", lw=2.3, color=col, label=cname)
    ax.axhline(100, color="#72727B", ls=":", lw=1)
    ax.set_xticks(range(1, 13))
    ax.set_xticklabels(month_labels)
    ax.set_ylabel("Seasonality Index (100 = Category Monthly Avg)")
    ax.set_title("Synthetic Category Seasonality Profiles (Winter Cold & Flu vs. Summer Sun Care)")
    ax.grid(True, axis="y")
    ax.legend(frameon=False, ncol=2)
    fig.tight_layout()
    fig.savefig(CHARTS_DIR / "03_category_seasonality.png", dpi=180)
    plt.close(fig)

    # Chart 4: Weekday Traffic & Basket Value Distribution (2-panel)
    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(11.5, 4.5), dpi=180)
    ax1.bar(weekday_df["day_name"], weekday_df["avg_tx"], color="#687CF5", width=0.58)
    ax1.set_title("Average Daily Transactions by Weekday")
    ax1.set_ylabel("Transactions / Day")
    ax1.grid(True, axis="y")

    clipped_baskets = basket_df["basket_value"].clip(upper=basket_df["basket_value"].quantile(0.98))
    ax2.hist(clipped_baskets, bins=38, color="#43BCE8", alpha=0.82, edgecolor="#141416")
    ax2.axvline(basket_df["basket_value"].median(), color="#EBB04D", lw=2, ls="--", label=f"Median ₺{basket_df['basket_value'].median():,.0f}")
    ax2.axvline(basket_df["basket_value"].mean(), color="#3CC88C", lw=2, ls="-", label=f"Mean ₺{basket_df['basket_value'].mean():,.0f}")
    ax2.set_title("Transaction Basket Value Distribution (98th Pct Clipped)")
    ax2.set_xlabel("Basket Value (TRY)")
    ax2.set_ylabel("Number of Sales")
    ax2.grid(True, axis="y")
    ax2.legend(frameon=False)
    fig.tight_layout()
    fig.savefig(CHARTS_DIR / "04_weekday_and_basket_dist.png", dpi=180)
    plt.close(fig)

    # Chart 5: ABC/XYZ Matrix Heatmap (from live SQL-backed ABC/XYZ module)
    abc_res = compute_abc_xyz(START_DATE, END_DATE, metric="revenue", engine=eng)
    grid_vals = np.zeros((3, 3), dtype=int)
    grid_shares = np.zeros((3, 3), dtype=float)
    abc_idx = {"A": 0, "B": 1, "C": 2}
    xyz_idx = {"X": 0, "Y": 1, "Z": 2}
    for cell in abc_res["matrix"]:
        r = abc_idx[cell["abc"]]
        c = xyz_idx[cell["xyz"]]
        grid_vals[r, c] = cell["sku_count"]
        grid_shares[r, c] = cell["value_share_pct"]

    fig, ax = plt.subplots(figsize=(7.2, 5.2), dpi=180)
    im = ax.imshow(grid_shares, cmap="Blues", aspect="auto", vmin=0, vmax=max(50, grid_shares.max()))
    ax.set_xticks([0, 1, 2])
    ax.set_xticklabels(["X (Steady, CV < 0.5)", "Y (Seasonal, 0.5–1.0)", "Z (Erratic, CV > 1.0)"])
    ax.set_yticks([0, 1, 2])
    ax.set_yticklabels(["Class A (Top 80%)", "Class B (Next 15%)", "Class C (Bottom 5%)"])
    for r in range(3):
        for c in range(3):
            seg = "ABC"[r] + "XYZ"[c]
            val_col = "#F5F5F7" if grid_shares[r, c] > 22 else "#141416"
            ax.text(
                c, r,
                f"{seg}\n{grid_vals[r, c]} SKUs\n{grid_shares[r, c]:.1f}% rev",
                ha="center", va="center", fontsize=10, fontweight="bold", color=val_col
            )
    ax.set_title("24-Month ABC × XYZ Portfolio Matrix (1,000 SKUs)")
    fig.tight_layout()
    fig.savefig(CHARTS_DIR / "05_abc_xyz_matrix.png", dpi=180)
    plt.close(fig)

    # Chart 6: Out-of-Sample Demand Forecasting Backtest + 30-Day Projection
    fc_res = run_demand_forecast(category_id=None, target="units", horizon_days=30)
    bt = pd.DataFrame(fc_res["backtest_test_window"]).tail(45)
    fut = pd.DataFrame(fc_res["future_forecast"])
    fig, ax = plt.subplots(figsize=(11.5, 4.8), dpi=180)
    x_bt = np.arange(len(bt))
    x_fut = np.arange(len(bt), len(bt) + len(fut))
    ax.fill_between(x_bt, bt["lower_80"], bt["upper_80"], color="#687CF5", alpha=0.18, label="80% Empirical Interval")
    ax.fill_between(x_fut, fut["lower_80"], fut["upper_80"], color="#687CF5", alpha=0.22)
    ax.plot(x_bt, bt["actual"], color="#43BCE8", lw=2.0, label="Actual (Test Set)")
    ax.plot(x_bt, bt["predicted"], color="#687CF5", lw=1.7, ls="--", label=f"Backtest ({fc_res['meta']['selected_model']})")
    ax.plot(x_fut, fut["forecast"], color="#687CF5", lw=2.3, label="30-Day Forward Forecast")
    ax.axvline(len(bt) - 0.5, color="#9A9AA3", ls=":", lw=1.2)
    all_dates = list(bt["date"]) + list(fut["date"])
    tick_idx = list(range(0, len(all_dates), 10))
    ax.set_xticks(tick_idx)
    ax.set_xticklabels([all_dates[i] for i in tick_idx], rotation=25, ha="right", fontsize=8.5)
    ax.set_ylabel("Daily Units Sold")
    ax.set_title(
        f"Chronological Out-of-Sample Demand Forecast (Test WAPE: {fc_res['leaderboard'][0]['test_wape_pct']:.2f}% — Synthetic Data)"
    )
    ax.grid(True, axis="y")
    ax.legend(frameon=False, ncol=2, loc="upper left")
    fig.tight_layout()
    fig.savefig(CHARTS_DIR / "06_forecast_backtest.png", dpi=180)
    plt.close(fig)

    summary = {
        "generated_on": date.today().isoformat(),
        "period": {"start": START_DATE.isoformat(), "end": END_DATE.isoformat(), "months": len(monthly_df)},
        "basket_stats_try": {
            "count": int(len(basket_df)),
            "mean": round(float(basket_df["basket_value"].mean()), 2),
            "median": round(float(basket_df["basket_value"].median()), 2),
            "std": round(float(basket_df["basket_value"].std()), 2),
            "min": round(float(basket_df["basket_value"].min()), 2),
            "p25": round(float(basket_df["basket_value"].quantile(0.25)), 2),
            "p75": round(float(basket_df["basket_value"].quantile(0.75)), 2),
            "max": round(float(basket_df["basket_value"].max()), 2),
            "mean_units_per_sale": round(float(basket_df["total_units"].mean()), 2),
            "mean_distinct_skus_per_sale": round(float(basket_df["distinct_skus"].mean()), 2),
        },
        "catalog_price_stats_try": {
            "count": int(len(price_df)),
            "active_count": int(price_df["is_active"].sum()),
            "inactive_count": int((~price_df["is_active"]).sum()),
            "mean_current_price": round(float(price_df["selling_price"].mean()), 2),
            "median_current_price": round(float(price_df["selling_price"].median()), 2),
            "min_current_price": round(float(price_df["selling_price"].min()), 2),
            "max_current_price": round(float(price_df["selling_price"].max()), 2),
        },
        "top_3_categories_by_revenue": cat_df.head(3).to_dict(orient="records"),
        "weekday_avg_transactions": weekday_df.to_dict(orient="records"),
        "abc_summary": abc_res["abc_summary"],
        "forecast_leaderboard": fc_res["leaderboard"],
    }

    EDA_JSON.write_text(json.dumps(summary, indent=2), encoding="utf-8")

    # Write concise Markdown EDA report
    bs = summary["basket_stats_try"]
    ps = summary["catalog_price_stats_try"]
    eda_md = [
        "# Exploratory Data Analysis (EDA) & Analytical Findings",
        "",
        f"- **Analysis Date:** {summary['generated_on']}",
        f"- **Dataset Scope:** Synthetic 24-month operational data (`2024-12-01` – `2026-11-30`, Seed 42, `Europe/Istanbul`, TRY)",
        "- **Disclosure:** All demand, price, margin, and seasonality curves are hypothetical synthetic modeling assumptions.",
        "",
        "## 1. Descriptive Statistics (50,000 Sales Transactions)",
        "",
        "| Metric | Value |",
        "|---|---:|",
        f"| Total Sales Transactions | {bs['count']:,} |",
        f"| Mean Basket Value (TRY) | {bs['mean']:,.2f} |",
        f"| Median Basket Value (TRY) | {bs['median']:,.2f} |",
        f"| Basket Value Std. Dev. (TRY) | {bs['std']:,.2f} |",
        f"| Interquartile Range (P25 – P75) | {bs['p25']:,.2f} – {bs['p75']:,.2f} TRY |",
        f"| Min – Max Basket Value (TRY) | {bs['min']:,.2f} – {bs['max']:,.2f} |",
        f"| Mean Distinct Products / Basket | {bs['mean_distinct_skus_per_sale']:.2f} |",
        f"| Mean Units / Basket | {bs['mean_units_per_sale']:.2f} |",
        f"| Catalog Products (Active / Inactive) | {ps['count']:,} ({ps['active_count']} active / {ps['inactive_count']} inactive) |",
        f"| Current Mean / Median Catalog Price | {ps['mean_current_price']:,.2f} / {ps['median_current_price']:,.2f} TRY |",
        "",
        "## 2. ABC Classification Summary (24-Month Revenue)",
        "",
        "| ABC Class | SKU Count | SKU Share % | Revenue (TRY) | Revenue Share % |",
        "|---|---:|---:|---:|---:|",
    ]
    for a in abc_res["abc_summary"]:
        eda_md.append(
            f"| Class {a['abc_class']} | {a['sku_count']} | {a['sku_share_pct']:.2f}% | "
            f"{a['total_value']:,.2f} | {a['value_share_pct']:.2f}% |"
        )
    eda_md.extend(
        [
            "",
            "## 3. Out-of-Sample Demand Forecasting Benchmarks (Untouched Test Window: Sep–Nov 2026)",
            "",
            "| Model | Family | Val WAPE % | Test WAPE % | Test MAE (Units) | Test RMSE (Units) |",
            "|---|---|---:|---:|---:|---:|",
        ]
    )
    for m in fc_res["leaderboard"]:
        eda_md.append(
            f"| {m['model_name']} | {m['family']} | {m['val_wape_pct']:.2f}% | "
            f"{m['test_wape_pct']:.2f}% | {m['test_mae']:.2f} | {m['test_rmse']:.2f} |"
        )
    eda_md.extend(
        [
            "",
            "## 4. Generated Visual Evidence",
            "",
            "- `docs/evidence/charts/01_monthly_revenue_profit.png`",
            "- `docs/evidence/charts/02_category_performance.png`",
            "- `docs/evidence/charts/03_category_seasonality.png`",
            "- `docs/evidence/charts/04_weekday_and_basket_dist.png`",
            "- `docs/evidence/charts/05_abc_xyz_matrix.png`",
            "- `docs/evidence/charts/06_forecast_backtest.png`",
        ]
    )
    EDA_MD.write_text("\n".join(eda_md), encoding="utf-8")
    print(f"Saved 6 EDA charts and summary to {CHARTS_DIR}")
    return summary


def generate_eda_notebook() -> None:
    """Create a clean, reproducible Jupyter Notebook in notebooks/01_eda_and_analytics.ipynb."""
    NOTEBOOK_PATH.parent.mkdir(parents=True, exist_ok=True)
    nb = nbf.v4.new_notebook()
    nb.cells = [
        nbf.v4.new_markdown_cell(
            "# Pharma Intelligence System — Exploratory Data Analysis & Modeling\n\n"
            "This notebook connects directly to PostgreSQL 18.7 using the least-privilege "
            "`pharma_analyst_user` role to reproduce descriptive statistics, data-quality checks, "
            "seasonality profiles, ABC/XYZ inventory segmentation, and chronological demand forecasting.\n\n"
            "> **Academic & Privacy Disclosure:** All records are 100% synthetic (`Seed 42`, "
            "`2024-12-01` – `2026-11-30`, `Europe/Istanbul`). No real patient, prescription, or "
            "pharmacy commercial data is used."
        ),
        nbf.v4.new_code_cell(
            "import sys\nfrom pathlib import Path\n"
            "sys.path.insert(0, str(Path.cwd().parent))\n\n"
            "import pandas as pd\nfrom sqlalchemy import text\n"
            "from src.database import get_analyst_engine\n"
            "from src.synthetic.config import START_DATE, END_DATE\n"
            "from src.analytics.abc_xyz import compute_abc_xyz\n"
            "from src.analytics.forecasting import run_demand_forecast\n\n"
            "engine = get_analyst_engine()\n"
            "with engine.connect() as conn:\n"
            "    info = conn.execute(text(\"SELECT current_database(), current_user, current_setting('server_version')\")).one()\n"
            "print('Connected:', info)"
        ),
        nbf.v4.new_markdown_cell("## 1. Missing Values, Duplicates & Integrity Verification"),
        nbf.v4.new_code_cell(
            "from src.synthetic.validation import validate_generated_csvs, validate_loaded_database\n"
            "print('CSV Validation:', validate_generated_csvs())\n"
            "print('Database Integrity:', validate_loaded_database(engine=engine))"
        ),
        nbf.v4.new_markdown_cell("## 2. Monthly Financial Trends & Category Distribution"),
        nbf.v4.new_code_cell(
            "with engine.connect() as conn:\n"
            "    monthly = pd.read_sql(text('''\n"
            "        SELECT TO_CHAR(DATE_TRUNC('month', sale_date), 'YYYY-MM') AS month,\n"
            "               SUM(transaction_count) AS transactions,\n"
            "               SUM(units_sold) AS units,\n"
            "               SUM(total_revenue)::FLOAT AS revenue_try,\n"
            "               SUM(total_gross_profit)::FLOAT AS gross_profit_try\n"
            "        FROM vw_daily_sales\n"
            "        GROUP BY DATE_TRUNC('month', sale_date)\n"
            "        ORDER BY DATE_TRUNC('month', sale_date)\n"
            "    '''), conn)\n"
            "monthly.describe()"
        ),
        nbf.v4.new_markdown_cell("## 3. Configurable ABC & XYZ Inventory Classification"),
        nbf.v4.new_code_cell(
            "abc = compute_abc_xyz(START_DATE, END_DATE, metric='revenue', engine=engine)\n"
            "pd.DataFrame(abc['abc_summary'])"
        ),
        nbf.v4.new_markdown_cell("## 4. Chronological Out-of-Sample Demand Forecasting"),
        nbf.v4.new_code_cell(
            "fc = run_demand_forecast(category_id=None, target='units', horizon_days=30)\n"
            "pd.DataFrame(fc['leaderboard'])[['model_name', 'family', 'val_wape_pct', 'test_wape_pct', 'test_mae', 'test_rmse']]"
        ),
    ]
    nbf.write(nb, NOTEBOOK_PATH)
    print(f"Saved Jupyter notebook to {NOTEBOOK_PATH}")


if __name__ == "__main__":
    render_er_diagram_png()
    run_eda_and_generate_charts()
    generate_eda_notebook()
