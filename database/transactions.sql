-- =====================================================
-- PHARMA INTELLIGENCE SYSTEM
-- Course: BMB 309 - Database Management
-- File: transactions.sql
-- Purpose: Atomic purchase and FEFO sales operations
-- =====================================================

BEGIN;

-- =====================================================
-- 01. REGISTER PURCHASE
-- =====================================================

CREATE OR REPLACE FUNCTION register_purchase(
    p_supplier_id BIGINT,
    p_items JSONB,
    p_purchased_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
)
RETURNS BIGINT
LANGUAGE plpgsql
AS $$
DECLARE
    v_purchase_id BIGINT;
    v_item JSONB;
BEGIN

    IF p_items IS NULL
       OR jsonb_typeof(p_items) IS DISTINCT FROM 'array'
    THEN
        RAISE EXCEPTION 'Purchase items must be an array';
    END IF;

    IF jsonb_array_length(p_items) = 0 THEN
        RAISE EXCEPTION
            'Purchase must contain at least one item';
    END IF;

    INSERT INTO purchases (
        supplier_id,
        purchased_at
    )
    VALUES (
        p_supplier_id,
        p_purchased_at
    )
    RETURNING purchase_id INTO v_purchase_id;

    FOR v_item IN
        SELECT value
        FROM jsonb_array_elements(p_items)
        ORDER BY (value->>'product_id')::BIGINT
    LOOP

        INSERT INTO purchase_items (
            purchase_id,
            product_id,
            lot_number,
            expiry_date,
            quantity,
            unit_cost
        )
        VALUES (
            v_purchase_id,
            (v_item->>'product_id')::BIGINT,
            v_item->>'lot_number',
            (v_item->>'expiry_date')::DATE,
            (v_item->>'quantity')::INTEGER,
            (v_item->>'unit_cost')::NUMERIC
        );

    END LOOP;

    RETURN v_purchase_id;

END;
$$;


-- =====================================================
-- 02. REGISTER MULTI-PRODUCT FEFO SALE
-- =====================================================

CREATE OR REPLACE FUNCTION register_sale(
    p_items JSONB,
    p_sold_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
)
RETURNS BIGINT
LANGUAGE plpgsql
AS $$
DECLARE
    v_sale_id BIGINT;
    v_item JSONB;
    v_product_id BIGINT;
    v_requested INTEGER;
    v_remaining INTEGER;
    v_allocate INTEGER;
    v_price NUMERIC(12,2);
    v_active BOOLEAN;
    v_batch RECORD;
BEGIN

    -- Validate input

    IF p_items IS NULL
       OR jsonb_typeof(p_items) IS DISTINCT FROM 'array'
    THEN
        RAISE EXCEPTION 'Sale items must be an array';
    END IF;

    IF jsonb_array_length(p_items) = 0 THEN
        RAISE EXCEPTION
            'Sale must contain at least one product';
    END IF;

    -- Create transaction header

    INSERT INTO sales (sold_at)
    VALUES (p_sold_at)
    RETURNING sale_id INTO v_sale_id;

    -- Process products in deterministic order

    FOR v_item IN
        SELECT value
        FROM jsonb_array_elements(p_items)
        ORDER BY (value->>'product_id')::BIGINT
    LOOP

        v_product_id :=
            (v_item->>'product_id')::BIGINT;

        v_requested :=
            (v_item->>'quantity')::INTEGER;

        IF v_product_id IS NULL
           OR v_requested IS NULL
           OR v_requested <= 0
        THEN
            RAISE EXCEPTION
                'Invalid product or sale quantity';
        END IF;

        -- Lock product and read current selling price

        SELECT selling_price, is_active
        INTO STRICT v_price, v_active
        FROM products
        WHERE product_id = v_product_id
        FOR UPDATE;

        IF NOT v_active THEN
            RAISE EXCEPTION
                'Product % is inactive', v_product_id;
        END IF;

        v_remaining := v_requested;

        -- Select eligible batches in FEFO order

        FOR v_batch IN

            SELECT
                ib.batch_id,
                ib.quantity_on_hand,
                pi.unit_cost,
                pi.expiry_date
            FROM inventory_batches ib
            JOIN purchase_items pi
                ON ib.purchase_item_id =
                   pi.purchase_item_id
            JOIN purchases pu
                ON pi.purchase_id = pu.purchase_id
            WHERE pi.product_id = v_product_id
              AND ib.quantity_on_hand > 0
              AND pi.expiry_date >=
                  (p_sold_at AT TIME ZONE
                   'Europe/Istanbul')::DATE
              AND pu.purchased_at <= p_sold_at
            ORDER BY
                pi.expiry_date,
                ib.batch_id
            FOR UPDATE OF ib

        LOOP

            EXIT WHEN v_remaining = 0;

            v_allocate := LEAST(
                v_remaining,
                v_batch.quantity_on_hand
            );

            INSERT INTO sale_items (
                sale_id,
                batch_id,
                quantity,
                unit_price,
                unit_cost
            )
            VALUES (
                v_sale_id,
                v_batch.batch_id,
                v_allocate,
                v_price,
                v_batch.unit_cost
            );

            v_remaining :=
                v_remaining - v_allocate;

        END LOOP;

        -- Reject incomplete allocation

        IF v_remaining > 0 THEN
            RAISE EXCEPTION
                'Insufficient stock for product %. Requested: %, Missing: %',
                v_product_id,
                v_requested,
                v_remaining;
        END IF;

    END LOOP;

    RETURN v_sale_id;

END;
$$;

COMMIT;