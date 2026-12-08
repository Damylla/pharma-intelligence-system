"""
SQL Analytics Lab router — strictly curated, read-only BMB 309 SQL queries
executed exclusively through the least-privilege `pharma_analyst_user` role.

SECURITY GUARANTEE:
Unrestricted user-supplied SQL is NEVER accepted or executed. Only predefined,
audited query IDs in CURATED_QUERIES can be run, strictly inside a READ ONLY
transaction using `get_analyst_engine()` (`pharma_analyst_user`).
"""

import time
from typing import Dict, List

from fastapi import APIRouter, HTTPException, Query
from sqlalchemy import text

from backend.utils import clean_rows, translate_db_error
from src.database import get_analyst_engine

router = APIRouter(prefix="/sql-lab", tags=["SQL Analytics Lab"])


CURATED_QUERIES: List[Dict[str, object]] = [
    {
        "id": "q01_category_profitability",
        "code": "Q01",
        "title": "Category Revenue, Historical COGS & Gross Margin",
        "category": "Aggregation & Joins",
        "concepts": ["SELECT", "INNER JOIN", "GROUP BY", "HAVING", "Aggregate Functions", "Window Function"],
        "plain_english": "Shows which product categories generate the highest sales revenue and actual gross profit using historical transaction costs.",
        "academic_note": "Demonstrates multi-table INNER JOIN across six normalized tables (sales -> sale_items -> inventory_batches -> purchase_items -> products -> categories), GROUP BY, HAVING filter, and a SUM() OVER() window function for revenue share.",
        "sql": """SELECT
    c.category_name,
    COUNT(DISTINCT s.sale_id) AS transactions,
    SUM(si.quantity) AS units_sold,
    SUM(si.quantity * si.unit_price)::NUMERIC(16,2) AS revenue_try,
    SUM(si.quantity * si.unit_cost)::NUMERIC(16,2) AS cogs_try,
    SUM(si.quantity * (si.unit_price - si.unit_cost))::NUMERIC(16,2) AS gross_profit_try,
    ROUND(
        SUM(si.quantity * (si.unit_price - si.unit_cost))
        / NULLIF(SUM(si.quantity * si.unit_price), 0) * 100,
        2
    ) AS gross_margin_pct,
    ROUND(
        SUM(si.quantity * si.unit_price)
        / NULLIF(SUM(SUM(si.quantity * si.unit_price)) OVER (), 0) * 100,
        2
    ) AS revenue_share_pct
FROM sale_items si
INNER JOIN sales s ON si.sale_id = s.sale_id
INNER JOIN inventory_batches ib ON si.batch_id = ib.batch_id
INNER JOIN purchase_items pi ON ib.purchase_item_id = pi.purchase_item_id
INNER JOIN products p ON pi.product_id = p.product_id
INNER JOIN categories c ON p.category_id = c.category_id
GROUP BY c.category_name
HAVING SUM(si.quantity * si.unit_price) > 0
ORDER BY gross_profit_try DESC;""",
    },
    {
        "id": "q02_monthly_growth_window",
        "code": "Q02",
        "title": "Monthly Revenue & Month-over-Month Growth (CTE + LAG)",
        "category": "Window Functions & CTE",
        "concepts": ["CTE", "Window Functions (LAG)", "NULLIF", "View (vw_daily_sales)", "GROUP BY"],
        "plain_english": "Tracks monthly sales revenue across the 24-month period and calculates percentage growth compared to the previous month without division-by-zero errors.",
        "academic_note": "Demonstrates Common Table Expressions (WITH), querying the analytical view vw_daily_sales, LAG() window function for period-over-period growth (BR-045), and cumulative running revenue.",
        "sql": """WITH monthly AS (
    SELECT
        TO_CHAR(DATE_TRUNC('month', sale_date), 'YYYY-MM') AS month,
        SUM(transaction_count) AS transactions,
        SUM(units_sold) AS units_sold,
        SUM(total_revenue)::NUMERIC(16,2) AS revenue_try,
        SUM(total_gross_profit)::NUMERIC(16,2) AS gross_profit_try
    FROM vw_daily_sales
    GROUP BY DATE_TRUNC('month', sale_date)
)
SELECT
    month,
    transactions,
    units_sold,
    revenue_try,
    gross_profit_try,
    LAG(revenue_try) OVER (ORDER BY month) AS prev_month_revenue,
    ROUND(
        (revenue_try - LAG(revenue_try) OVER (ORDER BY month))
        / NULLIF(LAG(revenue_try) OVER (ORDER BY month), 0) * 100,
        2
    ) AS mom_growth_pct,
    SUM(revenue_try) OVER (ORDER BY month) AS cumulative_revenue_try
FROM monthly
ORDER BY month;""",
    },
    {
        "id": "q03_unsold_products_left_join",
        "code": "Q03",
        "title": "Products Without Any Sales (LEFT JOIN + IS NULL)",
        "category": "Outer Joins & Anti-Join",
        "concepts": ["LEFT JOIN", "GROUP BY", "HAVING", "COALESCE", "Functions (get_physical_stock)"],
        "plain_english": "Identifies slow-moving or dead-stock products that have never been sold during the entire 24-month period, along with their tied-up inventory value.",
        "academic_note": "Demonstrates LEFT JOIN to preserve unmatched products, HAVING COUNT(si.sale_item_id) = 0 (FR-031 / TC-023), and SQL utility functions get_physical_stock() and get_inventory_value().",
        "sql": """SELECT
    p.product_id,
    p.barcode,
    p.product_name,
    c.category_name,
    p.selling_price,
    p.is_active,
    get_physical_stock(p.product_id) AS physical_stock,
    get_inventory_value(p.product_id)::NUMERIC(16,2) AS tied_inventory_value_try
FROM products p
INNER JOIN categories c ON p.category_id = c.category_id
LEFT JOIN purchase_items pi ON pi.product_id = p.product_id
LEFT JOIN inventory_batches ib ON ib.purchase_item_id = pi.purchase_item_id
LEFT JOIN sale_items si ON si.batch_id = ib.batch_id
GROUP BY p.product_id, p.barcode, p.product_name, c.category_name, p.selling_price, p.is_active
HAVING COUNT(si.sale_item_id) = 0
ORDER BY tied_inventory_value_try DESC, p.product_id ASC;""",
    },
    {
        "id": "q04_below_avg_products_subquery",
        "code": "Q04",
        "title": "Category Top & Below-Average Performers (Scalar Subquery + DENSE_RANK)",
        "category": "Subqueries & Ranking",
        "concepts": ["CTE", "Subquery", "DENSE_RANK()", "PARTITION BY", "CASE"],
        "plain_english": "Ranks products within each category and compares each item against its category's average revenue to highlight outperformers and laggards.",
        "academic_note": "Demonstrates correlated/scalar subquery comparison against category averages, partitioned window ranking (DENSE_RANK() OVER PARTITION BY), and CASE classification.",
        "sql": """WITH product_rev AS (
    SELECT
        product_id,
        product_name,
        category_name,
        SUM(quantity) AS units_sold,
        SUM(revenue)::NUMERIC(16,2) AS revenue_try,
        SUM(gross_profit)::NUMERIC(16,2) AS gross_profit_try
    FROM vw_sales_details
    GROUP BY product_id, product_name, category_name
)
SELECT
    category_name,
    DENSE_RANK() OVER (PARTITION BY category_name ORDER BY revenue_try DESC) AS category_rank,
    product_name,
    units_sold,
    revenue_try,
    gross_profit_try,
    CASE
        WHEN revenue_try >= (
            SELECT AVG(pr2.revenue_try)
            FROM product_rev pr2
            WHERE pr2.category_name = product_rev.category_name
        ) THEN 'Above Category Avg'
        ELSE 'Below Category Avg'
    END AS benchmark_tier
FROM product_rev
WHERE revenue_try > (
    SELECT AVG(revenue_try) FROM product_rev
)
ORDER BY revenue_try DESC
LIMIT 40;""",
    },
    {
        "id": "q05_abc_pareto_cte",
        "code": "Q05",
        "title": "ABC Inventory Classification via Cumulative Revenue (CTE + Window)",
        "category": "Inventory Analytics",
        "concepts": ["CTE", "Window Functions", "CASE", "GROUP BY", "Pareto 80/15/5"],
        "plain_english": "Groups all 1,000 pharmacy products into Class A (top 80% of revenue), Class B (next 15%), and Class C (remaining 5%) to focus stock management effort.",
        "academic_note": "Pure SQL implementation of Pareto ABC inventory classification (BR-043 / FR-033) using cumulative SUM() OVER() and CASE thresholds.",
        "sql": """WITH sku_rev AS (
    SELECT
        p.product_id,
        COALESCE(SUM(vsd.revenue), 0)::NUMERIC(16,2) AS revenue_try
    FROM products p
    LEFT JOIN vw_sales_details vsd ON vsd.product_id = p.product_id
    GROUP BY p.product_id
),
ranked AS (
    SELECT
        product_id,
        revenue_try,
        SUM(revenue_try) OVER (ORDER BY revenue_try DESC, product_id ASC)
            / NULLIF(SUM(revenue_try) OVER (), 0) * 100 AS cum_pct
    FROM sku_rev
),
classified AS (
    SELECT
        product_id,
        revenue_try,
        CASE
            WHEN revenue_try = 0 THEN 'C'
            WHEN cum_pct <= 80.0 THEN 'A'
            WHEN cum_pct <= 95.0 THEN 'B'
            ELSE 'C'
        END AS abc_class
    FROM ranked
)
SELECT
    abc_class,
    COUNT(*) AS sku_count,
    ROUND(COUNT(*) * 100.0 / SUM(COUNT(*)) OVER (), 2) AS sku_share_pct,
    SUM(revenue_try)::NUMERIC(16,2) AS total_revenue_try,
    ROUND(SUM(revenue_try) * 100.0 / NULLIF(SUM(SUM(revenue_try)) OVER (), 0), 2) AS revenue_share_pct
FROM classified
GROUP BY abc_class
ORDER BY abc_class;""",
    },
    {
        "id": "q06_expiry_risk_case",
        "code": "Q06",
        "title": "Batch Expiration Exposure as of Simulation Reference Date (2026-11-30)",
        "category": "Risk & FEFO",
        "concepts": ["CASE", "DATE Arithmetic", "INNER JOIN", "GROUP BY", "Filtering"],
        "plain_english": "Separates current physical inventory batches into Expired, Near Expiry (<=30 days), Watchlist (31-90 days), and Healthy (>90 days) with financial exposure in TRY.",
        "academic_note": "Demonstrates explicit reference-date evaluation (2026-11-30) distinguishing physical stock from sale-eligible stock and calculating exact batch acquisition-cost exposure (BR-037, BR-042).",
        "sql": """SELECT
    CASE
        WHEN pi.expiry_date < DATE '2026-11-30' THEN '1. Expired'
        WHEN pi.expiry_date <= DATE '2026-11-30' + 30 THEN '2. Near Expiry (0-30d)'
        WHEN pi.expiry_date <= DATE '2026-11-30' + 90 THEN '3. Watchlist (31-90d)'
        ELSE '4. Valid (>90d)'
    END AS expiry_bucket,
    COUNT(ib.batch_id) AS batch_count,
    SUM(ib.quantity_on_hand) AS physical_units,
    SUM(ib.quantity_on_hand * pi.unit_cost)::NUMERIC(16,2) AS inventory_value_try,
    ROUND(
        SUM(ib.quantity_on_hand * pi.unit_cost) * 100.0
        / NULLIF(SUM(SUM(ib.quantity_on_hand * pi.unit_cost)) OVER (), 0),
        2
    ) AS value_share_pct
FROM inventory_batches ib
INNER JOIN purchase_items pi ON ib.purchase_item_id = pi.purchase_item_id
WHERE ib.quantity_on_hand > 0
GROUP BY expiry_bucket
ORDER BY expiry_bucket;""",
    },
    {
        "id": "q07_supplier_cost_comparison",
        "code": "Q07",
        "title": "Apples-to-Apples Supplier Unit Cost Comparison (Equivalent Products)",
        "category": "Procurement Intelligence",
        "concepts": ["CTE", "GROUP BY", "HAVING", "Aggregate Functions", "Multi-Table JOIN"],
        "plain_english": "Compares historical purchase costs across suppliers for the exact same product so pharmacy management can spot procurement savings opportunities.",
        "academic_note": "Implements BR-044 and UC-007 by restricting comparisons strictly to products purchased from at least two distinct suppliers (HAVING COUNT(*) >= 2).",
        "sql": """WITH sku_supplier AS (
    SELECT
        p.product_id,
        p.product_name,
        c.category_name,
        s.supplier_name,
        SUM(pi.quantity) AS units_bought,
        ROUND(SUM(pi.quantity * pi.unit_cost) / NULLIF(SUM(pi.quantity), 0), 2) AS avg_unit_cost
    FROM purchase_items pi
    INNER JOIN purchases pu ON pi.purchase_id = pu.purchase_id
    INNER JOIN suppliers s ON pu.supplier_id = s.supplier_id
    INNER JOIN products p ON pi.product_id = p.product_id
    INNER JOIN categories c ON p.category_id = c.category_id
    GROUP BY p.product_id, p.product_name, c.category_name, s.supplier_name
)
SELECT
    product_name,
    category_name,
    COUNT(*) AS supplier_count,
    SUM(units_bought) AS total_units_bought,
    MIN(avg_unit_cost) AS min_supplier_cost_try,
    MAX(avg_unit_cost) AS max_supplier_cost_try,
    ROUND((MAX(avg_unit_cost) - MIN(avg_unit_cost)) / NULLIF(MIN(avg_unit_cost), 0) * 100, 2) AS spread_pct
FROM sku_supplier
GROUP BY product_id, product_name, category_name
HAVING COUNT(*) >= 2
ORDER BY (MAX(avg_unit_cost) - MIN(avg_unit_cost)) * SUM(units_bought) DESC
LIMIT 25;""",
    },
    {
        "id": "q08_basket_copurchase_self_join",
        "code": "Q08",
        "title": "Market Basket Co-Purchase Category Pairs (Self-JOIN + HAVING)",
        "category": "Basket Analysis",
        "concepts": ["CTE", "Self-JOIN", "DISTINCT", "GROUP BY", "HAVING"],
        "plain_english": "Finds which pharmacy product categories customers most frequently buy together in the same visit to guide shelf placement and cross-merchandising.",
        "academic_note": "Demonstrates a deduplicated CTE with a triangular self-join (a.category_name < b.category_name) to mine category co-occurrences across 50,000 baskets (FR-034).",
        "sql": """WITH sale_categories AS (
    SELECT DISTINCT
        sale_id,
        category_name
    FROM vw_sales_details
),
total_baskets AS (
    SELECT COUNT(DISTINCT sale_id)::NUMERIC AS n FROM sale_categories
)
SELECT
    a.category_name AS category_a,
    b.category_name AS category_b,
    COUNT(*) AS joint_baskets,
    ROUND(COUNT(*) * 100.0 / (SELECT n FROM total_baskets), 2) AS support_pct
FROM sale_categories a
INNER JOIN sale_categories b
    ON a.sale_id = b.sale_id
   AND a.category_name < b.category_name
GROUP BY a.category_name, b.category_name
HAVING COUNT(*) >= 100
ORDER BY joint_baskets DESC
LIMIT 20;""",
    },
    {
        "id": "q09_stock_reconciliation_audit",
        "code": "Q09",
        "title": "Stock Reconciliation & Movement Ledger Audit (View + Aggregation)",
        "category": "Integrity & Triggers",
        "concepts": ["View (vw_stock_reconciliation)", "Aggregate Functions", "Trigger Verification"],
        "plain_english": "Verifies that current shelf stock across every single batch matches the exact sum of every historical purchase and sale movement recorded in PostgreSQL.",
        "academic_note": "Audits controlled redundancy (BR-015 / TC-015) enforced by trg_purchase_inventory, trg_process_sale_inventory, and trg_validate_stock_movement.",
        "sql": """SELECT
    COUNT(*) AS total_batches,
    SUM(quantity_on_hand) AS total_physical_units,
    SUM(movement_balance) AS total_movement_units,
    COUNT(*) FILTER (WHERE discrepancy = 0) AS reconciled_batches,
    COUNT(*) FILTER (WHERE discrepancy <> 0) AS discrepant_batches
FROM vw_stock_reconciliation;""",
    },
    {
        "id": "q10_schema_metadata_catalog",
        "code": "Q10",
        "title": "Database Architecture Catalog (Constraints, Indexes, Triggers & Views)",
        "category": "Database Internals",
        "concepts": ["System Catalogs", "Constraints", "Indexes", "Triggers", "Views", "Functions"],
        "plain_english": "Inspects PostgreSQL's own system metadata to verify all tables, integrity constraints, performance indexes, triggers, and analytical views.",
        "academic_note": "Queries PostgreSQL information_schema and pg_catalog to provide live academic evidence of schema normalization, constraints, and index structures.",
        "sql": """SELECT 'Base Tables' AS object_type, COUNT(*)::BIGINT AS object_count
FROM information_schema.tables
WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
UNION ALL
SELECT 'Analytical Views', COUNT(*)
FROM information_schema.views
WHERE table_schema = 'public'
UNION ALL
SELECT 'Table Constraints (PK/FK/UK/CHECK/NN)' AS object_type, COUNT(*)::BIGINT AS object_count
FROM pg_constraint c
JOIN pg_class cl ON cl.oid = c.conrelid
JOIN pg_namespace n ON n.oid = cl.relnamespace
WHERE n.nspname = 'public'
UNION ALL
SELECT 'Indexes (Manual + Constraint)', COUNT(*)
FROM pg_indexes
WHERE schemaname = 'public'
UNION ALL
SELECT 'Active Triggers', COUNT(*)
FROM pg_trigger t
JOIN pg_class cl ON cl.oid = t.tgrelid
JOIN pg_namespace n ON n.oid = cl.relnamespace
WHERE n.nspname = 'public' AND NOT t.tgisinternal
UNION ALL
SELECT 'User-Defined Functions', COUNT(*)
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
ORDER BY object_type;""",
    },
    {
        "id": "q11_historical_price_preservation",
        "code": "Q11",
        "title": "Historical Selling Price Preservation Proof (Snapshot vs Current Price)",
        "category": "Transaction Integrity",
        "concepts": ["INNER JOIN", "GROUP BY", "HAVING", "Aggregate Functions", "BR-020"],
        "plain_english": "Proves that when a product's current shelf price changes, earlier sales keep their original transaction-time selling price intact.",
        "academic_note": "Verifies BR-020 and BR-041 by comparing distinct historical sale_items.unit_price values against current products.selling_price.",
        "sql": """SELECT
    p.product_id,
    p.product_name,
    c.category_name,
    COUNT(DISTINCT si.unit_price) AS distinct_historical_prices,
    MIN(si.unit_price) AS earliest_sold_price_try,
    MAX(si.unit_price) AS highest_sold_price_try,
    p.selling_price AS current_catalog_price_try,
    SUM(si.quantity) AS total_units_sold
FROM sale_items si
INNER JOIN inventory_batches ib ON si.batch_id = ib.batch_id
INNER JOIN purchase_items pi ON ib.purchase_item_id = pi.purchase_item_id
INNER JOIN products p ON pi.product_id = p.product_id
INNER JOIN categories c ON p.category_id = c.category_id
GROUP BY p.product_id, p.product_name, c.category_name, p.selling_price
HAVING COUNT(DISTINCT si.unit_price) >= 4
ORDER BY total_units_sold DESC
LIMIT 20;""",
    },
]

QUERY_BY_ID = {q["id"]: q for q in CURATED_QUERIES}


@router.get("/queries")
def list_curated_queries():
    return {
        "execution_role": "pharma_analyst_user (READ ONLY)",
        "arbitrary_sql_allowed": False,
        "queries": CURATED_QUERIES,
    }


@router.get("/execute/{query_id}")
def execute_curated_query(
    query_id: str,
    include_explain: bool = Query(default=False),
):
    q = QUERY_BY_ID.get(query_id)
    if not q:
        raise HTTPException(status_code=404, detail=f"Unknown curated query ID: {query_id}")

    sql_str = str(q["sql"]).strip().rstrip(";")
    try:
        engine = get_analyst_engine()
        t0 = time.perf_counter()
        with engine.connect() as conn:
            # Explicit READ ONLY transaction + analyst role (defense in depth)
            conn.execute(text("SET TRANSACTION READ ONLY"))
            current_role = conn.execute(text("SELECT current_user")).scalar_one()

            result = conn.execute(text(sql_str))
            columns = list(result.keys())
            rows = clean_rows(result.mappings().all())
            elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 2)

            explain_lines: List[str] = []
            if include_explain:
                exp = conn.execute(text(f"EXPLAIN (ANALYZE, BUFFERS) {sql_str}"))
                explain_lines = [str(r[0]) for r in exp.all()]

            conn.rollback()

        return {
            "query_id": query_id,
            "code": q["code"],
            "title": q["title"],
            "executed_as_role": current_role,
            "execution_time_ms": elapsed_ms,
            "row_count": len(rows),
            "columns": columns,
            "rows": rows,
            "explain_analyze": explain_lines if include_explain else None,
        }
    except Exception as exc:
        raise translate_db_error(exc) from exc
