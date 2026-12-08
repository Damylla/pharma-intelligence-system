-- =====================================================
-- PHARMA INTELLIGENCE SYSTEM
-- Course: BMB 309 - Database Management
-- File: constraints.sql
-- Purpose: Additional database integrity constraints
-- =====================================================

BEGIN;

-- 01. Category name validation

ALTER TABLE categories
ADD CONSTRAINT chk_category_name_not_blank
CHECK (TRIM(category_name) <> '');

-- 02. Manufacturer name validation

ALTER TABLE manufacturers
ADD CONSTRAINT chk_manufacturer_name_not_blank
CHECK (TRIM(manufacturer_name) <> '');

-- 03. Supplier name validation

ALTER TABLE suppliers
ADD CONSTRAINT chk_supplier_name_not_blank
CHECK (TRIM(supplier_name) <> '');

-- 04. Product name validation

ALTER TABLE products
ADD CONSTRAINT chk_product_name_not_blank
CHECK (TRIM(product_name) <> '');

-- 05. Barcode validation

ALTER TABLE products
ADD CONSTRAINT chk_barcode_not_blank
CHECK (TRIM(barcode) <> '');

-- 06. Lot number validation

ALTER TABLE purchase_items
ADD CONSTRAINT chk_lot_number_not_blank
CHECK (TRIM(lot_number) <> '');

-- 07. Composite unique constraint

ALTER TABLE sale_items
ADD CONSTRAINT uq_sale_item_batch
UNIQUE (sale_item_id, batch_id);

-- 08. Validate sale item and batch relationship

ALTER TABLE stock_movements
ADD CONSTRAINT fk_movement_sale_item_batch
FOREIGN KEY (sale_item_id, batch_id)
REFERENCES sale_items (sale_item_id, batch_id)
ON DELETE RESTRICT;

-- 09. Prevent duplicate purchase movements

CREATE UNIQUE INDEX uq_batch_purchase_movement
ON stock_movements (batch_id)
WHERE movement_type = 'PURCHASE';

COMMIT;