-- =====================================================
-- PHARMA INTELLIGENCE SYSTEM — BMB 309 SQL ANALYTICS
-- Query Q03: Products Without Any Sales (LEFT JOIN + IS NULL)
-- Category: Outer Joins & Anti-Join
-- Concepts: LEFT JOIN, GROUP BY, HAVING, COALESCE, Functions (get_physical_stock)
-- Business Purpose: Identifies slow-moving or dead-stock products that have never been sold during the entire 24-month period, along with their tied-up inventory value.
-- Academic Note: Demonstrates LEFT JOIN to preserve unmatched products, HAVING COUNT(si.sale_item_id) = 0 (FR-031 / TC-023), and SQL utility functions get_physical_stock() and get_inventory_value().
-- =====================================================

SELECT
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
ORDER BY tied_inventory_value_try DESC, p.product_id ASC;
