"""Executive Overview router — 100% PostgreSQL-backed KPIs, trends, category health, and BI insights."""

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

router = APIRouter(prefix="/overview", tags=["Executive Overview"])


@router.get("")
def get_executive_overview(
    start_date: Optional[date] = Query(default=None),
    end_date: Optional[date] = Query(default=None),
    reference_date: Optional[date] = Query(default=None),
    near_expiry_days: int = Query(default=30, ge=7, le=180),
):
    start, end, ref = resolve_date_range(start_date, end_date, reference_date)
    prev_start, prev_end = previous_period_range(start, end)
    span_days = (end - start).days + 1
    granularity = "month" if span_days > 140 else "day"

    try:
        engine = get_app_engine()
        with engine.connect() as conn:
            # 1. Current vs Previous Period Sales & Profit KPIs (historical snapshots!)
            kpi_sql = text("""
                SELECT
                    COUNT(DISTINCT sale_id) AS transaction_count,
                    COALESCE(SUM(quantity), 0) AS units_sold,
                    COALESCE(SUM(revenue), 0)::NUMERIC(16,2) AS total_revenue,
                    COALESCE(SUM(cogs), 0)::NUMERIC(16,2) AS total_cogs,
                    COALESCE(SUM(gross_profit), 0)::NUMERIC(16,2) AS total_gross_profit
                FROM vw_sales_details
                WHERE sale_date BETWEEN :s AND :e
            """)
            cur = dict(conn.execute(kpi_sql, {"s": start, "e": end}).mappings().one())
            prv = dict(conn.execute(kpi_sql, {"s": prev_start, "e": prev_end}).mappings().one())

            cur_rev = float(cur["total_revenue"])
            cur_cogs = float(cur["total_cogs"])
            cur_profit = float(cur["total_gross_profit"])
            cur_tx = int(cur["transaction_count"])
            cur_units = int(cur["units_sold"])
            cur_margin = round((cur_profit / cur_rev) * 100.0, 2) if cur_rev > 0 else 0.0
            cur_basket = round(cur_rev / cur_tx, 2) if cur_tx > 0 else 0.0

            prv_rev = float(prv["total_revenue"])
            prv_profit = float(prv["total_gross_profit"])
            prv_tx = int(prv["transaction_count"])
            prv_margin = round((prv_profit / prv_rev) * 100.0, 2) if prv_rev > 0 else 0.0
            prv_basket = round(prv_rev / prv_tx, 2) if prv_tx > 0 else 0.0

            # 2. Temporal Trend (Daily or Monthly depending on range span)
            if granularity == "month":
                trend_sql = text("""
                    SELECT
                        TO_CHAR(DATE_TRUNC('month', sale_date), 'YYYY-MM') AS period,
                        COUNT(DISTINCT sale_id) AS transaction_count,
                        COALESCE(SUM(quantity), 0) AS units_sold,
                        COALESCE(SUM(revenue), 0)::NUMERIC(16,2) AS revenue,
                        COALESCE(SUM(cogs), 0)::NUMERIC(16,2) AS cogs,
                        COALESCE(SUM(gross_profit), 0)::NUMERIC(16,2) AS gross_profit,
                        ROUND(
                            COALESCE(SUM(gross_profit), 0) / NULLIF(SUM(revenue), 0) * 100,
                            2
                        ) AS gross_margin_pct
                    FROM vw_sales_details
                    WHERE sale_date BETWEEN :s AND :e
                    GROUP BY DATE_TRUNC('month', sale_date)
                    ORDER BY DATE_TRUNC('month', sale_date)
                """)
            else:
                trend_sql = text("""
                    SELECT
                        sale_date::TEXT AS period,
                        transaction_count,
                        units_sold,
                        total_revenue::NUMERIC(16,2) AS revenue,
                        total_cogs::NUMERIC(16,2) AS cogs,
                        total_gross_profit::NUMERIC(16,2) AS gross_profit,
                        gross_margin_pct
                    FROM vw_daily_sales
                    WHERE sale_date BETWEEN :s AND :e
                    ORDER BY sale_date
                """)
            trend = clean_rows(conn.execute(trend_sql, {"s": start, "e": end}).mappings().all())

            # 3. Inventory Health & Financial Exposure as of `ref`
            inv_sql = text("""
                WITH batch_state AS (
                    SELECT
                        ib.batch_id,
                        pi.product_id,
                        p.is_active,
                        ib.quantity_on_hand,
                        pi.unit_cost,
                        pi.expiry_date,
                        (ib.quantity_on_hand * pi.unit_cost) AS batch_value
                    FROM inventory_batches ib
                    JOIN purchase_items pi ON ib.purchase_item_id = pi.purchase_item_id
                    JOIN products p ON pi.product_id = p.product_id
                    WHERE ib.quantity_on_hand > 0
                ),
                product_avail AS (
                    SELECT
                        p.product_id,
                        p.minimum_stock,
                        p.is_active,
                        COALESCE(SUM(
                            CASE
                                WHEN p.is_active AND pi.expiry_date >= :ref
                                THEN ib.quantity_on_hand
                                ELSE 0
                            END
                        ), 0) AS available_stock
                    FROM products p
                    LEFT JOIN purchase_items pi ON pi.product_id = p.product_id
                    LEFT JOIN inventory_batches ib ON ib.purchase_item_id = pi.purchase_item_id
                    GROUP BY p.product_id, p.minimum_stock, p.is_active
                )
                SELECT
                    (SELECT COALESCE(SUM(batch_value), 0)::NUMERIC(16,2) FROM batch_state) AS total_inventory_value,
                    (SELECT COALESCE(SUM(batch_value), 0)::NUMERIC(16,2) FROM batch_state WHERE expiry_date < :ref) AS expired_value,
                    (SELECT COALESCE(SUM(quantity_on_hand), 0) FROM batch_state WHERE expiry_date < :ref) AS expired_units,
                    (SELECT COUNT(*) FROM batch_state WHERE expiry_date < :ref) AS expired_batches,
                    (SELECT COALESCE(SUM(batch_value), 0)::NUMERIC(16,2)
                     FROM batch_state
                     WHERE expiry_date >= :ref AND expiry_date <= :ref + :near_days) AS near_expiry_value,
                    (SELECT COALESCE(SUM(quantity_on_hand), 0)
                     FROM batch_state
                     WHERE expiry_date >= :ref AND expiry_date <= :ref + :near_days) AS near_expiry_units,
                    (SELECT COUNT(*)
                     FROM batch_state
                     WHERE expiry_date >= :ref AND expiry_date <= :ref + :near_days) AS near_expiry_batches,
                    (SELECT COUNT(*) FROM product_avail WHERE is_active = TRUE AND available_stock > 0 AND available_stock < minimum_stock) AS low_stock_count,
                    (SELECT COUNT(*) FROM product_avail WHERE is_active = TRUE AND available_stock = 0) AS out_of_stock_count,
                    (SELECT COUNT(*) FROM product_avail WHERE is_active = FALSE) AS inactive_count,
                    (SELECT COUNT(*) FROM product_avail WHERE is_active = TRUE AND available_stock >= minimum_stock) AS healthy_stock_count,
                    (SELECT COUNT(*) FROM products) AS total_products
            """)
            inv_raw = dict(
                conn.execute(inv_sql, {"ref": ref, "near_days": near_expiry_days}).mappings().one()
            )
            inventory_health = {k: float(v) if "value" in k else int(v) for k, v in inv_raw.items()}

            # 4. Category Performance + Stock Health Table
            cat_sql = text("""
                WITH cat_sales AS (
                    SELECT
                        c.category_id,
                        c.category_name,
                        COUNT(DISTINCT vsd.sale_id) AS transactions,
                        COALESCE(SUM(vsd.quantity), 0) AS units_sold,
                        COALESCE(SUM(vsd.revenue), 0)::NUMERIC(16,2) AS revenue,
                        COALESCE(SUM(vsd.cogs), 0)::NUMERIC(16,2) AS cogs,
                        COALESCE(SUM(vsd.gross_profit), 0)::NUMERIC(16,2) AS gross_profit
                    FROM categories c
                    LEFT JOIN vw_sales_details vsd
                        ON vsd.category_name = c.category_name
                       AND vsd.sale_date BETWEEN :s AND :e
                    GROUP BY c.category_id, c.category_name
                ),
                cat_stock AS (
                    SELECT
                        p.category_id,
                        COUNT(DISTINCT p.product_id) AS sku_count,
                        COALESCE(SUM(ib.quantity_on_hand * pi.unit_cost), 0)::NUMERIC(16,2) AS inventory_value,
                        COALESCE(SUM(CASE WHEN pi.expiry_date < :ref AND ib.quantity_on_hand > 0 THEN ib.quantity_on_hand * pi.unit_cost ELSE 0 END), 0)::NUMERIC(16,2) AS expired_value
                    FROM products p
                    LEFT JOIN purchase_items pi ON pi.product_id = p.product_id
                    LEFT JOIN inventory_batches ib ON ib.purchase_item_id = pi.purchase_item_id
                    GROUP BY p.category_id
                )
                SELECT
                    cs.category_id,
                    cs.category_name,
                    cs.transactions,
                    cs.units_sold,
                    cs.revenue,
                    cs.cogs,
                    cs.gross_profit,
                    COALESCE(ROUND(cs.gross_profit / NULLIF(cs.revenue, 0) * 100, 2), 0) AS gross_margin_pct,
                    COALESCE(ROUND(cs.revenue / NULLIF(SUM(cs.revenue) OVER (), 0) * 100, 2), 0) AS revenue_share_pct,
                    st.sku_count,
                    st.inventory_value,
                    st.expired_value
                FROM cat_sales cs
                JOIN cat_stock st ON st.category_id = cs.category_id
                ORDER BY cs.revenue DESC
            """)
            categories = clean_rows(
                conn.execute(cat_sql, {"s": start, "e": end, "ref": ref}).mappings().all()
            )

            # 5. Top Low-Stock & Out-of-Stock Priority Alerts
            alerts_sql = text("""
                WITH avail AS (
                    SELECT
                        p.product_id,
                        p.product_name,
                        p.barcode,
                        c.category_name,
                        p.minimum_stock,
                        p.selling_price,
                        COALESCE(SUM(
                            CASE
                                WHEN pi.expiry_date >= :ref THEN ib.quantity_on_hand
                                ELSE 0
                            END
                        ), 0) AS available_stock
                    FROM products p
                    JOIN categories c ON c.category_id = p.category_id
                    LEFT JOIN purchase_items pi ON pi.product_id = p.product_id
                    LEFT JOIN inventory_batches ib ON ib.purchase_item_id = pi.purchase_item_id
                    WHERE p.is_active = TRUE
                    GROUP BY p.product_id, p.product_name, p.barcode, c.category_name, p.minimum_stock, p.selling_price
                ),
                recent_demand AS (
                    SELECT product_id, COALESCE(SUM(quantity), 0) AS recent_units
                    FROM vw_sales_details
                    WHERE sale_date BETWEEN :s AND :e
                    GROUP BY product_id
                )
                SELECT
                    a.product_id,
                    a.product_name,
                    a.barcode,
                    a.category_name,
                    a.available_stock,
                    a.minimum_stock,
                    (a.minimum_stock - a.available_stock) AS deficit,
                    COALESCE(rd.recent_units, 0) AS period_units_sold,
                    CASE WHEN a.available_stock = 0 THEN 'Out of Stock' ELSE 'Low Stock' END AS status
                FROM avail a
                LEFT JOIN recent_demand rd ON rd.product_id = a.product_id
                WHERE a.available_stock < a.minimum_stock
                ORDER BY a.available_stock ASC, COALESCE(rd.recent_units, 0) DESC
                LIMIT 10
            """)
            low_stock_alerts = clean_rows(
                conn.execute(alerts_sql, {"s": start, "e": end, "ref": ref}).mappings().all()
            )

            # 6. Top Profitable Products for Evidence-Based Opportunity Highlights
            top_prod_sql = text("""
                SELECT
                    product_id,
                    product_name,
                    category_name,
                    SUM(quantity) AS units_sold,
                    SUM(revenue)::NUMERIC(16,2) AS revenue,
                    SUM(gross_profit)::NUMERIC(16,2) AS gross_profit,
                    ROUND(SUM(gross_profit) / NULLIF(SUM(revenue), 0) * 100, 2) AS gross_margin_pct
                FROM vw_sales_details
                WHERE sale_date BETWEEN :s AND :e
                GROUP BY product_id, product_name, category_name
                ORDER BY gross_profit DESC
                LIMIT 5
            """)
            top_products = clean_rows(
                conn.execute(top_prod_sql, {"s": start, "e": end}).mappings().all()
            )

        # 7. Deterministic Database-Backed Business Intelligence Insights (zero fabricated claims)
        insights = []
        if categories:
            top_cat = categories[0]
            highest_margin_cat = max(
                [c for c in categories if c["revenue"] > 0] or categories,
                key=lambda x: x["gross_margin_pct"],
            )
            insights.append(
                {
                    "id": "revenue-driver",
                    "severity": "info",
                    "tag": "Revenue Driver",
                    "title": f"{top_cat['category_name']} leads store revenue",
                    "detail": (
                        f"Generated ₺{top_cat['revenue']:,.0f} ({top_cat['revenue_share_pct']:.1f}% of period revenue) "
                        f"at a {top_cat['gross_margin_pct']:.1f}% gross margin."
                    ),
                    "action_label": "Inspect Sales Intelligence",
                    "action_route": "/sales",
                    "metrics": {
                        "category_name": top_cat["category_name"],
                        "revenue": float(top_cat["revenue"]),
                        "share_pct": float(top_cat["revenue_share_pct"]),
                        "margin_pct": float(top_cat["gross_margin_pct"]),
                    },
                }
            )
            insights.append(
                {
                    "id": "margin-leader",
                    "severity": "positive",
                    "tag": "Profitability",
                    "title": f"Highest margin in {highest_margin_cat['category_name']}",
                    "detail": (
                        f"Achieved {highest_margin_cat['gross_margin_pct']:.1f}% gross margin "
                        f"(₺{highest_margin_cat['gross_profit']:,.0f} gross profit)."
                    ),
                    "action_label": "Open Profitability Analytics",
                    "action_route": "/profitability",
                    "metrics": {
                        "category_name": highest_margin_cat["category_name"],
                        "margin_pct": float(highest_margin_cat["gross_margin_pct"]),
                        "gross_profit": float(highest_margin_cat["gross_profit"]),
                    },
                }
            )

        exp_total = inventory_health["expired_value"] + inventory_health["near_expiry_value"]
        if exp_total > 0:
            insights.append(
                {
                    "id": "expiry-exposure",
                    "severity": "danger" if inventory_health["expired_batches"] > 0 else "warning",
                    "tag": "Expiry Exposure",
                    "title": f"₺{exp_total:,.0f} inventory at expiration risk",
                    "detail": (
                        f"{inventory_health['expired_batches']} expired batches (₺{inventory_health['expired_value']:,.0f}) "
                        f"blocked, plus {inventory_health['near_expiry_batches']} batches "
                        f"(₺{inventory_health['near_expiry_value']:,.0f}) expiring within {near_expiry_days} days."
                    ),
                    "action_label": "Review Expiry Risk",
                    "action_route": "/risk",
                    "metrics": {
                        "total_exposure": float(exp_total),
                        "expired_batches": int(inventory_health["expired_batches"]),
                        "expired_value": float(inventory_health["expired_value"]),
                        "near_expiry_batches": int(inventory_health["near_expiry_batches"]),
                        "near_expiry_value": float(inventory_health["near_expiry_value"]),
                        "near_days": int(near_expiry_days),
                    },
                }
            )

        stock_alert_total = inventory_health["out_of_stock_count"] + inventory_health["low_stock_count"]
        if stock_alert_total > 0:
            insights.append(
                {
                    "id": "replenishment-priority",
                    "severity": "warning",
                    "tag": "Replenishment",
                    "title": f"{stock_alert_total} active SKUs need restocking",
                    "detail": (
                        f"{inventory_health['out_of_stock_count']} out of stock and "
                        f"{inventory_health['low_stock_count']} below minimum threshold."
                    ),
                    "action_label": "Create Purchase Order",
                    "action_route": "/transactions",
                    "metrics": {
                        "total_alerts": int(stock_alert_total),
                        "out_of_stock": int(inventory_health["out_of_stock_count"]),
                        "low_stock": int(inventory_health["low_stock_count"]),
                        "reference_date": ref.isoformat(),
                    },
                }
            )

        return {
            "meta": {
                "start_date": start.isoformat(),
                "end_date": end.isoformat(),
                "previous_start_date": prev_start.isoformat(),
                "previous_end_date": prev_end.isoformat(),
                "reference_date": ref.isoformat(),
                "granularity": granularity,
                "near_expiry_days": near_expiry_days,
                "currency": "TRY",
            },
            "kpis": {
                "total_revenue": cur_rev,
                "revenue_delta_pct": pct_change(cur_rev, prv_rev),
                "total_cogs": cur_cogs,
                "total_gross_profit": cur_profit,
                "gross_profit_delta_pct": pct_change(cur_profit, prv_profit),
                "gross_margin_pct": cur_margin,
                "gross_margin_delta_pts": round(cur_margin - prv_margin, 2) if prv_rev > 0 else None,
                "transaction_count": cur_tx,
                "transaction_delta_pct": pct_change(cur_tx, prv_tx),
                "units_sold": cur_units,
                "avg_basket_value": cur_basket,
                "avg_basket_delta_pct": pct_change(cur_basket, prv_basket),
            },
            "trend": trend,
            "inventory_health": inventory_health,
            "categories": categories,
            "low_stock_alerts": low_stock_alerts,
            "top_products": top_products,
            "insights": insights,
        }
    except Exception as exc:
        raise translate_db_error(exc) from exc
