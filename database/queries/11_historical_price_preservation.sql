-- =====================================================
-- PHARMA INTELLIGENCE SYSTEM — BMB 309 SQL ANALYTICS
-- Query Q11: Historical Selling Price Preservation Proof (Snapshot vs Current Price)
-- Category: Transaction Integrity
-- Concepts: INNER JOIN, GROUP BY, HAVING, Aggregate Functions, BR-020
-- Business Purpose: Proves that when a product's current shelf price changes, earlier sales keep their original transaction-time selling price intact.
-- Academic Note: Verifies BR-020 and BR-041 by comparing distinct historical sale_items.unit_price values against current products.selling_price.
-- =====================================================

SELECT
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
LIMIT 20;
