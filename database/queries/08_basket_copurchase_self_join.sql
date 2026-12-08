-- =====================================================
-- PHARMA INTELLIGENCE SYSTEM — BMB 309 SQL ANALYTICS
-- Query Q08: Market Basket Co-Purchase Category Pairs (Self-JOIN + HAVING)
-- Category: Basket Analysis
-- Concepts: CTE, Self-JOIN, DISTINCT, GROUP BY, HAVING
-- Business Purpose: Finds which pharmacy product categories customers most frequently buy together in the same visit to guide shelf placement and cross-merchandising.
-- Academic Note: Demonstrates a deduplicated CTE with a triangular self-join (a.category_name < b.category_name) to mine category co-occurrences across 50,000 baskets (FR-034).
-- =====================================================

WITH sale_categories AS (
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
LIMIT 20;
