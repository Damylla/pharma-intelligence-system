-- =====================================================
-- PHARMA INTELLIGENCE SYSTEM — BMB 309 SQL ANALYTICS
-- Query Q01: Category Revenue, Historical COGS & Gross Margin
-- Category: Aggregation & Joins
-- Concepts: SELECT, INNER JOIN, GROUP BY, HAVING, Aggregate Functions, Window Function
-- Business Purpose: Shows which product categories generate the highest sales revenue and actual gross profit using historical transaction costs.
-- Academic Note: Demonstrates multi-table INNER JOIN across six normalized tables (sales -> sale_items -> inventory_batches -> purchase_items -> products -> categories), GROUP BY, HAVING filter, and a SUM() OVER() window function for revenue share.
-- =====================================================

SELECT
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
ORDER BY gross_profit_try DESC;
