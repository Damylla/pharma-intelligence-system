-- =====================================================
-- PHARMA INTELLIGENCE SYSTEM
-- Course: BMB 309 - Database Management
-- File: validation.sql
-- Purpose: Database integrity and quality checks
-- =====================================================

-- 01. Number of relational tables

SELECT COUNT(*) AS total_tables
FROM information_schema.tables
WHERE table_schema = 'public'
  AND table_type = 'BASE TABLE';


-- 02. Number of analytical views

SELECT COUNT(*) AS total_views
FROM information_schema.views
WHERE table_schema = 'public';


-- 03. Negative inventory

SELECT COUNT(*) AS negative_stock_violations
FROM inventory_batches
WHERE quantity_on_hand < 0;


-- 04. Inventory reconciliation

SELECT COUNT(*) AS reconciliation_violations
FROM vw_stock_reconciliation
WHERE discrepancy <> 0;


-- 05. Sales without transaction items

SELECT COUNT(*) AS empty_sales
FROM sales s
WHERE NOT EXISTS (
    SELECT 1
    FROM sale_items si
    WHERE si.sale_id = s.sale_id
);


-- 06. Purchases without transaction items

SELECT COUNT(*) AS empty_purchases
FROM purchases pu
WHERE NOT EXISTS (
    SELECT 1
    FROM purchase_items pi
    WHERE pi.purchase_id = pu.purchase_id
);


-- 07. Purchase items without inventory batches

SELECT COUNT(*) AS missing_batches
FROM purchase_items pi
WHERE NOT EXISTS (
    SELECT 1
    FROM inventory_batches ib
    WHERE ib.purchase_item_id = pi.purchase_item_id
);


-- 08. Sales without stock movements

SELECT COUNT(*) AS missing_sale_movements
FROM sale_items si
WHERE NOT EXISTS (
    SELECT 1
    FROM stock_movements sm
    WHERE sm.sale_item_id = si.sale_item_id
      AND sm.movement_type = 'SALE'
);


-- 09. Incorrect sales movements

SELECT COUNT(*) AS invalid_sale_movements
FROM stock_movements sm
JOIN sale_items si
    ON sm.sale_item_id = si.sale_item_id
WHERE sm.movement_type = 'SALE'
  AND (
      sm.quantity_change <> -si.quantity
      OR sm.batch_id <> si.batch_id
  );


-- 10. Missing or incorrect purchase movements

SELECT COUNT(*) AS invalid_purchase_movements
FROM inventory_batches ib
JOIN purchase_items pi
    ON ib.purchase_item_id = pi.purchase_item_id
LEFT JOIN stock_movements sm
    ON ib.batch_id = sm.batch_id
   AND sm.movement_type = 'PURCHASE'
WHERE sm.movement_id IS NULL
   OR sm.quantity_change <> pi.quantity;


-- 11. Expired inventory sold

SELECT COUNT(*) AS expired_sales_violations
FROM sale_items si
JOIN sales s
    ON si.sale_id = s.sale_id
JOIN inventory_batches ib
    ON si.batch_id = ib.batch_id
JOIN purchase_items pi
    ON ib.purchase_item_id = pi.purchase_item_id
WHERE pi.expiry_date <
    (s.sold_at AT TIME ZONE 'Europe/Istanbul')::DATE;


-- 12. Incorrect historical acquisition costs

SELECT COUNT(*) AS historical_cost_violations
FROM sale_items si
JOIN inventory_batches ib
    ON si.batch_id = ib.batch_id
JOIN purchase_items pi
    ON ib.purchase_item_id = pi.purchase_item_id
WHERE si.unit_cost <> pi.unit_cost;


-- 13. Invalid transaction chronology

SELECT COUNT(*) AS chronology_violations
FROM sale_items si
JOIN sales s
    ON si.sale_id = s.sale_id
JOIN inventory_batches ib
    ON si.batch_id = ib.batch_id
JOIN purchase_items pi
    ON ib.purchase_item_id = pi.purchase_item_id
JOIN purchases pu
    ON pi.purchase_id = pu.purchase_id
WHERE s.sold_at < pu.purchased_at;


-- 14. Total database records

SELECT 'categories' AS table_name, COUNT(*) AS row_count
FROM categories

UNION ALL
SELECT 'manufacturers', COUNT(*) FROM manufacturers

UNION ALL
SELECT 'suppliers', COUNT(*) FROM suppliers

UNION ALL
SELECT 'products', COUNT(*) FROM products

UNION ALL
SELECT 'purchases', COUNT(*) FROM purchases

UNION ALL
SELECT 'purchase_items', COUNT(*) FROM purchase_items

UNION ALL
SELECT 'inventory_batches', COUNT(*) FROM inventory_batches

UNION ALL
SELECT 'sales', COUNT(*) FROM sales

UNION ALL
SELECT 'sale_items', COUNT(*) FROM sale_items

UNION ALL
SELECT 'stock_movements', COUNT(*) FROM stock_movements

ORDER BY table_name;