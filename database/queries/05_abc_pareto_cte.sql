-- =====================================================
-- PHARMA INTELLIGENCE SYSTEM — BMB 309 SQL ANALYTICS
-- Query Q05: ABC Inventory Classification via Cumulative Revenue (CTE + Window)
-- Category: Inventory Analytics
-- Concepts: CTE, Window Functions, CASE, GROUP BY, Pareto 80/15/5
-- Business Purpose: Groups all 1,000 pharmacy products into Class A (top 80% of revenue), Class B (next 15%), and Class C (remaining 5%) to focus stock management effort.
-- Academic Note: Pure SQL implementation of Pareto ABC inventory classification (BR-043 / FR-033) using cumulative SUM() OVER() and CASE thresholds.
-- =====================================================

WITH sku_rev AS (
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
ORDER BY abc_class;
