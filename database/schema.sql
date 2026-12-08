-- =====================================================
-- PHARMA INTELLIGENCE SYSTEM
-- Course: BMB 309 - Database Management
-- File: schema.sql
-- Database: PostgreSQL
-- Purpose: Core relational database schema
-- =====================================================

BEGIN;

SET TIME ZONE 'Europe/Istanbul';

-- 01. Categories

CREATE TABLE categories (
    category_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    category_name VARCHAR(100) NOT NULL UNIQUE
);

-- 02. Manufacturers

CREATE TABLE manufacturers (
    manufacturer_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    manufacturer_name VARCHAR(150) NOT NULL UNIQUE
);

-- 03. Suppliers

CREATE TABLE suppliers (
    supplier_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    supplier_name VARCHAR(150) NOT NULL UNIQUE
);

-- 04. Products

CREATE TABLE products (
    product_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    category_id BIGINT NOT NULL
        REFERENCES categories(category_id) ON DELETE RESTRICT,
    manufacturer_id BIGINT NOT NULL
        REFERENCES manufacturers(manufacturer_id) ON DELETE RESTRICT,
    barcode VARCHAR(32) NOT NULL UNIQUE,
    product_name VARCHAR(200) NOT NULL,
    selling_price NUMERIC(12,2) NOT NULL
        CHECK (selling_price >= 0),
    minimum_stock INTEGER NOT NULL
        CHECK (minimum_stock >= 0),
    is_active BOOLEAN NOT NULL DEFAULT TRUE
);

-- 05. Purchases

CREATE TABLE purchases (
    purchase_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    supplier_id BIGINT NOT NULL
        REFERENCES suppliers(supplier_id) ON DELETE RESTRICT,
    purchased_at TIMESTAMPTZ NOT NULL
        DEFAULT CURRENT_TIMESTAMP
);

-- 06. Purchase Items

CREATE TABLE purchase_items (
    purchase_item_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    purchase_id BIGINT NOT NULL
        REFERENCES purchases(purchase_id) ON DELETE RESTRICT,
    product_id BIGINT NOT NULL
        REFERENCES products(product_id) ON DELETE RESTRICT,
    lot_number VARCHAR(80) NOT NULL,
    expiry_date DATE NOT NULL,
    quantity INTEGER NOT NULL
        CHECK (quantity > 0),
    unit_cost NUMERIC(12,2) NOT NULL
        CHECK (unit_cost >= 0)
);

-- 07. Inventory Batches

CREATE TABLE inventory_batches (
    batch_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    purchase_item_id BIGINT NOT NULL UNIQUE
        REFERENCES purchase_items(purchase_item_id)
        ON DELETE RESTRICT,
    quantity_on_hand INTEGER NOT NULL
        CHECK (quantity_on_hand >= 0)
);

-- 08. Sales

CREATE TABLE sales (
    sale_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    sold_at TIMESTAMPTZ NOT NULL
        DEFAULT CURRENT_TIMESTAMP
);

-- 09. Sale Items

CREATE TABLE sale_items (
    sale_item_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    sale_id BIGINT NOT NULL
        REFERENCES sales(sale_id) ON DELETE RESTRICT,
    batch_id BIGINT NOT NULL
        REFERENCES inventory_batches(batch_id)
        ON DELETE RESTRICT,
    quantity INTEGER NOT NULL
        CHECK (quantity > 0),
    unit_price NUMERIC(12,2) NOT NULL
        CHECK (unit_price >= 0),
    unit_cost NUMERIC(12,2) NOT NULL
        CHECK (unit_cost >= 0)
);

-- 10. Stock Movements

CREATE TABLE stock_movements (
    movement_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    batch_id BIGINT NOT NULL
        REFERENCES inventory_batches(batch_id)
        ON DELETE RESTRICT,
    sale_item_id BIGINT UNIQUE
        REFERENCES sale_items(sale_item_id)
        ON DELETE RESTRICT,
    movement_type VARCHAR(20) NOT NULL,
    quantity_change INTEGER NOT NULL,
    movement_at TIMESTAMPTZ NOT NULL
        DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT valid_movement_type
        CHECK (movement_type IN ('PURCHASE', 'SALE')),

    CONSTRAINT valid_movement_quantity
        CHECK (
            (
                movement_type = 'PURCHASE'
                AND quantity_change > 0
                AND sale_item_id IS NULL
            )
            OR
            (
                movement_type = 'SALE'
                AND quantity_change < 0
                AND sale_item_id IS NOT NULL
            )
        )
);

COMMIT;