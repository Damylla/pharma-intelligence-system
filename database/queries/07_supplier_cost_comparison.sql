-- =====================================================
-- PHARMA INTELLIGENCE SYSTEM — BMB 309 SQL ANALYTICS
-- Query Q07: Apples-to-Apples Supplier Unit Cost Comparison (Equivalent Products)
-- Category: Procurement Intelligence
-- Concepts: CTE, GROUP BY, HAVING, Aggregate Functions, Multi-Table JOIN
-- Business Purpose: Compares historical purchase costs across suppliers for the exact same product so pharmacy management can spot procurement savings opportunities.
-- Academic Note: Implements BR-044 and UC-007 by restricting comparisons strictly to products purchased from at least two distinct suppliers (HAVING COUNT(*) >= 2).
-- =====================================================

WITH sku_supplier AS (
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
LIMIT 25;
