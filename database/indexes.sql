-- =====================================================
-- PHARMA INTELLIGENCE SYSTEM
-- Course: BMB 309 - Database Management
-- File: indexes.sql
-- Purpose: Database query optimization
-- =====================================================

BEGIN;

-- 01. Product category queries

CREATE INDEX idx_products_category
ON products (category_id);

-- 02. Manufacturer queries

CREATE INDEX idx_products_manufacturer
ON products (manufacturer_id);

-- 03. Product name searches

CREATE INDEX idx_products_name
ON products (product_name);

-- 04. Supplier purchase analysis

CREATE INDEX idx_purchases_supplier
ON purchases (supplier_id);

-- 05. Purchase date analysis

CREATE INDEX idx_purchases_date
ON purchases (purchased_at);

-- 06. Purchase item relationships

CREATE INDEX idx_purchase_items_purchase
ON purchase_items (purchase_id);

-- 07. Product and expiration date analysis

CREATE INDEX idx_purchase_items_product_expiry
ON purchase_items (product_id, expiry_date);

-- 08. Expiration risk analysis

CREATE INDEX idx_purchase_items_expiry
ON purchase_items (expiry_date);

-- 09. Sales date analysis

CREATE INDEX idx_sales_date
ON sales (sold_at);

-- 10. Sales transaction details

CREATE INDEX idx_sale_items_sale
ON sale_items (sale_id);

-- 11. Batch-level sales analysis

CREATE INDEX idx_sale_items_batch
ON sale_items (batch_id);

-- 12. Stock movement history

CREATE INDEX idx_stock_movements_batch_date
ON stock_movements (batch_id, movement_at);

-- 13. Available physical inventory

CREATE INDEX idx_available_inventory
ON inventory_batches (quantity_on_hand)
WHERE quantity_on_hand > 0;

COMMIT;