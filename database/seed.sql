-- =====================================================
-- PHARMA INTELLIGENCE SYSTEM
-- Initial inventory smoke test
-- Test data is rolled back
-- =====================================================

BEGIN;

DO $$
DECLARE
    v_category_id BIGINT;
    v_manufacturer_id BIGINT;
    v_supplier_id BIGINT;
    v_product_id BIGINT;
    v_purchase_id BIGINT;
    v_sale_id BIGINT;
    v_batch_id BIGINT;
BEGIN

    INSERT INTO categories (category_name)
    VALUES ('Test Supplements')
    RETURNING category_id INTO v_category_id;

    INSERT INTO manufacturers (manufacturer_name)
    VALUES ('Test Manufacturer')
    RETURNING manufacturer_id INTO v_manufacturer_id;

    INSERT INTO suppliers (supplier_name)
    VALUES ('Test Supplier')
    RETURNING supplier_id INTO v_supplier_id;

    INSERT INTO products (
        category_id,
        manufacturer_id,
        barcode,
        product_name,
        selling_price,
        minimum_stock
    )
    VALUES (
        v_category_id,
        v_manufacturer_id,
        'TEST-0001',
        'Vitamin C Test Product',
        250.00,
        5
    )
    RETURNING product_id INTO v_product_id;

    -- Create a purchase

    INSERT INTO purchases (supplier_id)
    VALUES (v_supplier_id)
    RETURNING purchase_id INTO v_purchase_id;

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
        v_product_id,
        'TEST-LOT-001',
        (CURRENT_TIMESTAMP AT TIME ZONE
            'Europe/Istanbul')::DATE + 365,
        20,
        150.00
    );

    -- Verify automatic purchase processing

    IF get_physical_stock(v_product_id) <> 20 THEN
        RAISE EXCEPTION
            'Purchase inventory test failed';
    END IF;

    RAISE NOTICE
        'PASS: Purchase created 20 units of stock';

    SELECT ib.batch_id
    INTO STRICT v_batch_id
    FROM inventory_batches ib
    JOIN purchase_items pi
        ON ib.purchase_item_id = pi.purchase_item_id
    WHERE pi.product_id = v_product_id;

    -- Create a sale

    INSERT INTO sales DEFAULT VALUES
    RETURNING sale_id INTO v_sale_id;

    INSERT INTO sale_items (
        sale_id,
        batch_id,
        quantity,
        unit_price,
        unit_cost
    )
    VALUES (
        v_sale_id,
        v_batch_id,
        3,
        250.00,
        150.00
    );

    -- Verify remaining stock

    IF get_physical_stock(v_product_id) <> 17 THEN
        RAISE EXCEPTION
            'Sales inventory test failed';
    END IF;

    RAISE NOTICE
        'PASS: Sale reduced stock from 20 to 17';

    -- Verify inventory value

    IF get_inventory_value(v_product_id) <> 2550 THEN
        RAISE EXCEPTION
            'Inventory valuation test failed';
    END IF;

    RAISE NOTICE
        'PASS: Remaining inventory value is 2550 TRY';

END;
$$;

-- Display stock movement evidence

SELECT
    movement_type,
    quantity_change
FROM stock_movements
WHERE batch_id IN (
    SELECT ib.batch_id
    FROM inventory_batches ib
    JOIN purchase_items pi
        ON ib.purchase_item_id = pi.purchase_item_id
    JOIN products p
        ON pi.product_id = p.product_id
    WHERE p.barcode = 'TEST-0001'
)
ORDER BY movement_id;

-- Remove temporary test records

ROLLBACK;