"""Sales Intelligence router — temporal trends, seasonality, rankings, and basket co-purchase analysis."""

from datetime import date
from typing import Optional

from fastapi import APIRouter, Query
from sqlalchemy import text

from backend.utils import (
    clean_rows,
    pct_change,
    previous_period_range,
    resolve_date_range,
    translate_db_error,
)
from src.database import get_app_engine

router = APIRouter(prefix="/sales", tags=["Sales Intelligence"])


@router.get("")
def get_sales_intelligence(
    start_date: Optional[date] = Query(default=None),
    end_date: Optional[date] = Query(default=None),
    reference_date: Optional[date] = Query(default=None),
    category_id: Optional[int] = Query(default=None),
    granularity: str = Query(default="auto", pattern="^(auto|day|week|month)$"),
):
    start, end, ref = resolve_date_range(start_date, end_date, reference_date)
    prev_start, prev_end = previous_period_range(start, end)
    span_days = (end - start).days + 1
    eff_gran = granularity if granularity != "auto" else ("month" if span_days > 180 else ("week" if span_days > 75 else "day"))

    cat_filter = "AND p.category_id = :cat_id" if category_id else ""
    params = {"s": start, "e": end, "cat_id": category_id}
    prev_params = {"s": prev_start, "e": prev_end, "cat_id": category_id}

    try:
        engine = get_app_engine()
        with engine.connect() as conn:
            # 1. Summary KPIs
            sum_sql = text(f"""
                SELECT
                    COUNT(DISTINCT s.sale_id) AS transactions,
                    COALESCE(SUM(si.quantity), 0) AS units_sold,
                    COALESCE(SUM(si.quantity * si.unit_price), 0)::NUMERIC(16,2) AS revenue,
                    COUNT(DISTINCT p.product_id) AS active_skus_sold
                FROM sale_items si
                JOIN sales s ON si.sale_id = s.sale_id
                JOIN inventory_batches ib ON si.batch_id = ib.batch_id
                JOIN purchase_items pi ON ib.purchase_item_id = pi.purchase_item_id
                JOIN products p ON pi.product_id = p.product_id
                WHERE (s.sold_at AT TIME ZONE 'Europe/Istanbul')::DATE BETWEEN :s AND :e
                  {cat_filter}
            """)
            cur = dict(conn.execute(sum_sql, params).mappings().one())
            prv = dict(conn.execute(sum_sql, prev_params).mappings().one())

            cur_rev = float(cur["revenue"])
            cur_tx = int(cur["transactions"])
            cur_units = int(cur["units_sold"])
            prv_rev = float(prv["revenue"])
            prv_tx = int(prv["transactions"])
            prv_units = int(prv["units_sold"])

            # 2. Temporal trend
            trunc_expr = {
                "day": "TO_CHAR((s.sold_at AT TIME ZONE 'Europe/Istanbul')::DATE, 'YYYY-MM-DD')",
                "week": "TO_CHAR(DATE_TRUNC('week', (s.sold_at AT TIME ZONE 'Europe/Istanbul')::DATE), 'YYYY-MM-DD')",
                "month": "TO_CHAR(DATE_TRUNC('month', (s.sold_at AT TIME ZONE 'Europe/Istanbul')::DATE), 'YYYY-MM')",
            }[eff_gran]

            trend_sql = text(f"""
                SELECT
                    {trunc_expr} AS period,
                    COUNT(DISTINCT s.sale_id) AS transactions,
                    COALESCE(SUM(si.quantity), 0) AS units_sold,
                    COALESCE(SUM(si.quantity * si.unit_price), 0)::NUMERIC(16,2) AS revenue,
                    COALESCE(SUM(si.quantity * (si.unit_price - si.unit_cost)), 0)::NUMERIC(16,2) AS gross_profit
                FROM sale_items si
                JOIN sales s ON si.sale_id = s.sale_id
                JOIN inventory_batches ib ON si.batch_id = ib.batch_id
                JOIN purchase_items pi ON ib.purchase_item_id = pi.purchase_item_id
                JOIN products p ON pi.product_id = p.product_id
                WHERE (s.sold_at AT TIME ZONE 'Europe/Istanbul')::DATE BETWEEN :s AND :e
                  {cat_filter}
                GROUP BY period
                ORDER BY period
            """)
            trend = clean_rows(conn.execute(trend_sql, params).mappings().all())

            # 3. Weekday Seasonality Pattern (ISODOW 1=Mon..7=Sun)
            weekday_sql = text(f"""
                WITH daily AS (
                    SELECT
                        (s.sold_at AT TIME ZONE 'Europe/Istanbul')::DATE AS d,
                        EXTRACT(ISODOW FROM (s.sold_at AT TIME ZONE 'Europe/Istanbul'))::INT AS dow,
                        COUNT(DISTINCT s.sale_id) AS tx,
                        SUM(si.quantity) AS units,
                        SUM(si.quantity * si.unit_price) AS rev
                    FROM sale_items si
                    JOIN sales s ON si.sale_id = s.sale_id
                    JOIN inventory_batches ib ON si.batch_id = ib.batch_id
                    JOIN purchase_items pi ON ib.purchase_item_id = pi.purchase_item_id
                    JOIN products p ON pi.product_id = p.product_id
                    WHERE (s.sold_at AT TIME ZONE 'Europe/Istanbul')::DATE BETWEEN :s AND :e
                      {cat_filter}
                    GROUP BY d, dow
                )
                SELECT
                    dow,
                    CASE dow
                        WHEN 1 THEN 'Mon' WHEN 2 THEN 'Tue' WHEN 3 THEN 'Wed'
                        WHEN 4 THEN 'Thu' WHEN 5 THEN 'Fri' WHEN 6 THEN 'Sat' ELSE 'Sun'
                    END AS day_name,
                    ROUND(AVG(tx), 1) AS avg_transactions,
                    ROUND(AVG(units), 1) AS avg_units,
                    ROUND(AVG(rev), 2) AS avg_revenue
                FROM daily
                GROUP BY dow
                ORDER BY dow
            """)
            weekday_pattern = clean_rows(conn.execute(weekday_sql, params).mappings().all())

            # 4. Monthly Seasonality across all available history (filtered by category if chosen)
            monthly_season_sql = text(f"""
                SELECT
                    EXTRACT(MONTH FROM (s.sold_at AT TIME ZONE 'Europe/Istanbul'))::INT AS month_num,
                    TO_CHAR(DATE_TRUNC('month', s.sold_at AT TIME ZONE 'Europe/Istanbul'), 'Mon') AS month_name,
                    COUNT(DISTINCT s.sale_id) AS transactions,
                    SUM(si.quantity) AS units_sold,
                    SUM(si.quantity * si.unit_price)::NUMERIC(16,2) AS revenue
                FROM sale_items si
                JOIN sales s ON si.sale_id = s.sale_id
                JOIN inventory_batches ib ON si.batch_id = ib.batch_id
                JOIN purchase_items pi ON ib.purchase_item_id = pi.purchase_item_id
                JOIN products p ON pi.product_id = p.product_id
                WHERE (s.sold_at AT TIME ZONE 'Europe/Istanbul')::DATE BETWEEN :s AND :e
                  {cat_filter}
                GROUP BY month_num, month_name
                ORDER BY month_num
            """)
            monthly_seasonality = clean_rows(conn.execute(monthly_season_sql, params).mappings().all())

            # 5. Category Ranking
            cat_rank_sql = text("""
                SELECT
                    c.category_id,
                    c.category_name,
                    COUNT(DISTINCT s.sale_id) AS transactions,
                    COALESCE(SUM(si.quantity), 0) AS units_sold,
                    COALESCE(SUM(si.quantity * si.unit_price), 0)::NUMERIC(16,2) AS revenue,
                    COALESCE(ROUND(
                        SUM(si.quantity * si.unit_price) /
                        NULLIF(SUM(SUM(si.quantity * si.unit_price)) OVER (), 0) * 100, 2
                    ), 0) AS share_pct
                FROM categories c
                LEFT JOIN products p ON p.category_id = c.category_id
                LEFT JOIN purchase_items pi ON pi.product_id = p.product_id
                LEFT JOIN inventory_batches ib ON ib.purchase_item_id = pi.purchase_item_id
                LEFT JOIN sale_items si ON si.batch_id = ib.batch_id
                LEFT JOIN sales s
                    ON s.sale_id = si.sale_id
                   AND (s.sold_at AT TIME ZONE 'Europe/Istanbul')::DATE BETWEEN :s AND :e
                GROUP BY c.category_id, c.category_name
                ORDER BY revenue DESC
            """)
            category_rankings = clean_rows(conn.execute(cat_rank_sql, {"s": start, "e": end}).mappings().all())

            # 6. Top Products Ranking (Window RANK + share)
            prod_rank_sql = text(f"""
                WITH prod_agg AS (
                    SELECT
                        p.product_id,
                        p.product_name,
                        p.barcode,
                        c.category_name,
                        COUNT(DISTINCT s.sale_id) AS transactions,
                        SUM(si.quantity) AS units_sold,
                        SUM(si.quantity * si.unit_price)::NUMERIC(16,2) AS revenue,
                        SUM(si.quantity * (si.unit_price - si.unit_cost))::NUMERIC(16,2) AS gross_profit
                    FROM sale_items si
                    JOIN sales s ON si.sale_id = s.sale_id
                    JOIN inventory_batches ib ON si.batch_id = ib.batch_id
                    JOIN purchase_items pi ON ib.purchase_item_id = pi.purchase_item_id
                    JOIN products p ON pi.product_id = p.product_id
                    JOIN categories c ON p.category_id = c.category_id
                    WHERE (s.sold_at AT TIME ZONE 'Europe/Istanbul')::DATE BETWEEN :s AND :e
                      {cat_filter}
                    GROUP BY p.product_id, p.product_name, p.barcode, c.category_name
                )
                SELECT
                    RANK() OVER (ORDER BY revenue DESC) AS revenue_rank,
                    product_id,
                    product_name,
                    barcode,
                    category_name,
                    transactions,
                    units_sold,
                    revenue,
                    gross_profit,
                    ROUND(gross_profit / NULLIF(revenue, 0) * 100, 2) AS gross_margin_pct
                FROM prod_agg
                ORDER BY revenue DESC
                LIMIT 100
            """)
            product_rankings = clean_rows(conn.execute(prod_rank_sql, params).mappings().all())

            # 7. Basket Size Distribution
            basket_sql = text("""
                WITH basket_sizes AS (
                    SELECT
                        s.sale_id,
                        COUNT(DISTINCT pi.product_id) AS distinct_products,
                        SUM(si.quantity) AS total_units,
                        SUM(si.quantity * si.unit_price) AS basket_revenue
                    FROM sales s
                    JOIN sale_items si ON si.sale_id = s.sale_id
                    JOIN inventory_batches ib ON si.batch_id = ib.batch_id
                    JOIN purchase_items pi ON ib.purchase_item_id = pi.purchase_item_id
                    WHERE (s.sold_at AT TIME ZONE 'Europe/Istanbul')::DATE BETWEEN :s AND :e
                    GROUP BY s.sale_id
                )
                SELECT
                    LEAST(distinct_products, 5) AS basket_size,
                    COUNT(*) AS transaction_count,
                    ROUND(COUNT(*) * 100.0 / NULLIF(SUM(COUNT(*)) OVER (), 0), 2) AS share_pct,
                    ROUND(AVG(basket_revenue), 2) AS avg_basket_value
                FROM basket_sizes
                GROUP BY LEAST(distinct_products, 5)
                ORDER BY basket_size
            """)
            basket_distribution = clean_rows(conn.execute(basket_sql, {"s": start, "e": end}).mappings().all())

            # 8. Top Category Co-Purchase Pairs (Market Basket Association)
            copurchase_sql = text("""
                WITH sale_cats AS (
                    SELECT DISTINCT
                        s.sale_id,
                        c.category_name
                    FROM sales s
                    JOIN sale_items si ON si.sale_id = s.sale_id
                    JOIN inventory_batches ib ON si.batch_id = ib.batch_id
                    JOIN purchase_items pi ON ib.purchase_item_id = pi.purchase_item_id
                    JOIN products p ON pi.product_id = p.product_id
                    JOIN categories c ON p.category_id = c.category_id
                    WHERE (s.sold_at AT TIME ZONE 'Europe/Istanbul')::DATE BETWEEN :s AND :e
                ),
                total_tx AS (
                    SELECT COUNT(DISTINCT sale_id)::NUMERIC AS n FROM sale_cats
                )
                SELECT
                    a.category_name AS category_a,
                    b.category_name AS category_b,
                    COUNT(*) AS co_occurrences,
                    ROUND(COUNT(*) * 100.0 / NULLIF((SELECT n FROM total_tx), 0), 2) AS support_pct
                FROM sale_cats a
                JOIN sale_cats b
                    ON a.sale_id = b.sale_id
                   AND a.category_name < b.category_name
                GROUP BY a.category_name, b.category_name
                HAVING COUNT(*) >= 10
                ORDER BY co_occurrences DESC
                LIMIT 15
            """)
            copurchase_pairs = clean_rows(conn.execute(copurchase_sql, {"s": start, "e": end}).mappings().all())

            # Categories lookup for filter dropdown
            categories_list = clean_rows(
                conn.execute(text("SELECT category_id, category_name FROM categories ORDER BY category_name")).mappings().all()
            )

        return {
            "meta": {
                "start_date": start.isoformat(),
                "end_date": end.isoformat(),
                "reference_date": ref.isoformat(),
                "granularity": eff_gran,
                "category_id": category_id,
            },
            "kpis": {
                "revenue": cur_rev,
                "revenue_delta_pct": pct_change(cur_rev, prv_rev),
                "transactions": cur_tx,
                "transactions_delta_pct": pct_change(cur_tx, prv_tx),
                "units_sold": cur_units,
                "units_delta_pct": pct_change(cur_units, prv_units),
                "avg_basket_value": round(cur_rev / cur_tx, 2) if cur_tx else 0.0,
                "avg_units_per_sale": round(cur_units / cur_tx, 2) if cur_tx else 0.0,
                "active_skus_sold": int(cur["active_skus_sold"]),
            },
            "trend": trend,
            "weekday_pattern": weekday_pattern,
            "monthly_seasonality": monthly_seasonality,
            "category_rankings": category_rankings,
            "product_rankings": product_rankings,
            "basket_distribution": basket_distribution,
            "copurchase_pairs": copurchase_pairs,
            "categories_lookup": categories_list,
        }
    except Exception as exc:
        raise translate_db_error(exc) from exc
