-- =====================================================
-- PHARMA INTELLIGENCE SYSTEM — BMB 309 SQL ANALYTICS
-- Query Q04: Category Top & Below-Average Performers (Scalar Subquery + DENSE_RANK)
-- Category: Subqueries & Ranking
-- Concepts: CTE, Subquery, DENSE_RANK(), PARTITION BY, CASE
-- Business Purpose: Ranks products within each category and compares each item against its category's average revenue to highlight outperformers and laggards.
-- Academic Note: Demonstrates correlated/scalar subquery comparison against category averages, partitioned window ranking (DENSE_RANK() OVER PARTITION BY), and CASE classification.
-- =====================================================

WITH product_rev AS (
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
LIMIT 40;
