-- =====================================================
-- PHARMA INTELLIGENCE SYSTEM
-- Course: BMB 309 - Database Management
-- File: triggers.sql
-- Purpose: Automated inventory management
-- =====================================================

BEGIN;

-- =====================================================
-- 01. PURCHASE INVENTORY TRIGGER FUNCTION
-- =====================================================

CREATE OR REPLACE FUNCTION process_purchase_inventory()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    v_batch_id BIGINT;
    v_purchased_at TIMESTAMPTZ;
BEGIN

    SELECT purchased_at
    INTO STRICT v_purchased_at
    FROM purchases
    WHERE purchase_id = NEW.purchase_id;

    -- Prevent purchases of expired batches

    IF NEW.expiry_date <
       (v_purchased_at AT TIME ZONE 'Europe/Istanbul')::DATE
    THEN
        RAISE EXCEPTION
            'Cannot purchase an expired inventory batch';
    END IF;

    -- Create inventory batch

    INSERT INTO inventory_batches (
        purchase_item_id,
        quantity_on_hand
    )
    VALUES (
        NEW.purchase_item_id,
        NEW.quantity
    )
    RETURNING batch_id INTO v_batch_id;

    -- Record positive stock movement

    INSERT INTO stock_movements (
        batch_id,
        sale_item_id,
        movement_type,
        quantity_change,
        movement_at
    )
    VALUES (
        v_batch_id,
        NULL,
        'PURCHASE',
        NEW.quantity,
        v_purchased_at
    );

    RETURN NEW;

END;
$$;


-- =====================================================
-- 02. PURCHASE TRIGGER
-- =====================================================

CREATE TRIGGER trg_purchase_inventory
AFTER INSERT ON purchase_items
FOR EACH ROW
EXECUTE FUNCTION process_purchase_inventory();


-- =====================================================
-- 03. SALES VALIDATION FUNCTION
-- =====================================================

CREATE OR REPLACE FUNCTION validate_sale_inventory()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    v_stock INTEGER;
    v_expiry DATE;
    v_cost NUMERIC(12,2);
    v_active BOOLEAN;
    v_sold_at TIMESTAMPTZ;
    v_purchased_at TIMESTAMPTZ;
BEGIN

    SELECT sold_at
    INTO STRICT v_sold_at
    FROM sales
    WHERE sale_id = NEW.sale_id;

    -- Lock the selected inventory batch

    SELECT
        ib.quantity_on_hand,
        pi.expiry_date,
        pi.unit_cost,
        p.is_active,
        pu.purchased_at
    INTO STRICT
        v_stock,
        v_expiry,
        v_cost,
        v_active,
        v_purchased_at
    FROM inventory_batches ib
    JOIN purchase_items pi
        ON ib.purchase_item_id = pi.purchase_item_id
    JOIN products p
        ON pi.product_id = p.product_id
    JOIN purchases pu
        ON pi.purchase_id = pu.purchase_id
    WHERE ib.batch_id = NEW.batch_id
    FOR UPDATE OF ib;

    -- Validate transaction chronology

    IF v_sold_at < v_purchased_at THEN
        RAISE EXCEPTION
            'Sale cannot occur before inventory acquisition';
    END IF;

    -- Validate product status

    IF NOT v_active THEN
        RAISE EXCEPTION
            'Inactive products cannot be sold';
    END IF;

    -- Validate expiration date

    IF v_expiry <
       (v_sold_at AT TIME ZONE 'Europe/Istanbul')::DATE
    THEN
        RAISE EXCEPTION
            'Expired inventory cannot be sold';
    END IF;

    -- Validate requested quantity

    IF NEW.quantity IS NULL OR NEW.quantity <= 0 THEN
        RAISE EXCEPTION
            'Sale quantity must be positive';
    END IF;

    -- Validate available inventory

    IF NEW.quantity > v_stock THEN
        RAISE EXCEPTION
            'Insufficient stock. Available: %, Requested: %',
            v_stock,
            NEW.quantity;
    END IF;

    -- Preserve historical acquisition cost

    NEW.unit_cost := v_cost;

    RETURN NEW;

END;
$$;


-- =====================================================
-- 04. SALES VALIDATION TRIGGER
-- =====================================================

CREATE TRIGGER trg_validate_sale_inventory
BEFORE INSERT ON sale_items
FOR EACH ROW
EXECUTE FUNCTION validate_sale_inventory();


-- =====================================================
-- 05. SALES INVENTORY UPDATE FUNCTION
-- =====================================================

CREATE OR REPLACE FUNCTION process_sale_inventory()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    v_sold_at TIMESTAMPTZ;
BEGIN

    SELECT sold_at
    INTO STRICT v_sold_at
    FROM sales
    WHERE sale_id = NEW.sale_id;

    -- Reduce inventory

    UPDATE inventory_batches
    SET quantity_on_hand =
        quantity_on_hand - NEW.quantity
    WHERE batch_id = NEW.batch_id;

    -- Record negative stock movement

    INSERT INTO stock_movements (
        batch_id,
        sale_item_id,
        movement_type,
        quantity_change,
        movement_at
    )
    VALUES (
        NEW.batch_id,
        NEW.sale_item_id,
        'SALE',
        -NEW.quantity,
        v_sold_at
    );

    RETURN NEW;

END;
$$;


-- =====================================================
-- 06. SALES INVENTORY TRIGGER
-- =====================================================

CREATE TRIGGER trg_process_sale_inventory
AFTER INSERT ON sale_items
FOR EACH ROW
EXECUTE FUNCTION process_sale_inventory();


-- =====================================================
-- 07. PROTECT HISTORICAL TRANSACTIONS
-- =====================================================

CREATE OR REPLACE FUNCTION prevent_historical_changes()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN

    RAISE EXCEPTION
        'Historical records in % cannot be modified or deleted',
        TG_TABLE_NAME;

    RETURN NULL;

END;
$$;


CREATE TRIGGER trg_protect_sale_items
BEFORE UPDATE OR DELETE ON sale_items
FOR EACH ROW
EXECUTE FUNCTION prevent_historical_changes();


CREATE TRIGGER trg_protect_purchase_items
BEFORE UPDATE OR DELETE ON purchase_items
FOR EACH ROW
EXECUTE FUNCTION prevent_historical_changes();


CREATE TRIGGER trg_protect_stock_movements
BEFORE UPDATE OR DELETE ON stock_movements
FOR EACH ROW
EXECUTE FUNCTION prevent_historical_changes();


CREATE TRIGGER trg_protect_sales
BEFORE UPDATE OR DELETE ON sales
FOR EACH ROW
EXECUTE FUNCTION prevent_historical_changes();


CREATE TRIGGER trg_protect_purchases
BEFORE UPDATE OR DELETE ON purchases
FOR EACH ROW
EXECUTE FUNCTION prevent_historical_changes();


COMMIT;