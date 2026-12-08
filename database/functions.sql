-- =====================================================
-- PHARMA INTELLIGENCE SYSTEM
-- Course: BMB 309 - Database Management
-- File: functions.sql
-- Purpose: Inventory utility functions
-- =====================================================

BEGIN;

-- 01. Calculate total physical stock

CREATE OR REPLACE FUNCTION get_physical_stock(
    p_product_id BIGINT
)
RETURNS BIGINT
LANGUAGE SQL
STABLE
AS $$
    SELECT COALESCE(SUM(ib.quantity_on_hand), 0)
    FROM inventory_batches ib
    JOIN purchase_items pi
        ON ib.purchase_item_id = pi.purchase_item_id
    WHERE pi.product_id = p_product_id;
$$;


-- 02. Calculate eligible available stock

CREATE OR REPLACE FUNCTION get_available_stock(
    p_product_id BIGINT,
    p_reference_date DATE DEFAULT
        ((CURRENT_TIMESTAMP AT TIME ZONE 'Europe/Istanbul')::DATE)
)
RETURNS BIGINT
LANGUAGE SQL
STABLE
AS $$
    SELECT COALESCE(SUM(ib.quantity_on_hand), 0)
    FROM inventory_batches ib
    JOIN purchase_items pi
        ON ib.purchase_item_id = pi.purchase_item_id
    JOIN products p
        ON pi.product_id = p.product_id
    WHERE pi.product_id = p_product_id
      AND pi.expiry_date >= p_reference_date
      AND ib.quantity_on_hand > 0
      AND p.is_active = TRUE;
$$;


-- 03. Calculate physical inventory value

CREATE OR REPLACE FUNCTION get_inventory_value(
    p_product_id BIGINT
)
RETURNS NUMERIC
LANGUAGE SQL
STABLE
AS $$
    SELECT COALESCE(
        SUM(ib.quantity_on_hand * pi.unit_cost),
        0
    )
    FROM inventory_batches ib
    JOIN purchase_items pi
        ON ib.purchase_item_id = pi.purchase_item_id
    WHERE pi.product_id = p_product_id;
$$;

COMMIT;