-- =====================================================
-- FEFO AND TRANSACTION INTEGRATION TEST
-- All test records will be rolled back
-- =====================================================

BEGIN;

DO $$
DECLARE
    v_category BIGINT;
    v_manufacturer BIGINT;
    v_supplier BIGINT;
    v_product BIGINT;
    v_purchase BIGINT;
    v_sale BIGINT;
    v_stock_before BIGINT;
    v_sales_before BIGINT;
    v_items_before BIGINT;
    v_movements_before BIGINT;
    v_first_stock INTEGER;
    v_second_stock INTEGER;
    v_rejected BOOLEAN := FALSE;
    v_today DATE :=
        (CURRENT_TIMESTAMP AT TIME ZONE
         'Europe/Istanbul')::DATE;
BEGIN

    INSERT INTO categories (category_name)
    VALUES ('FEFO Test Category')
    RETURNING category_id INTO v_category;

    INSERT INTO manufacturers (manufacturer_name)
    VALUES ('FEFO Test Manufacturer')
    RETURNING manufacturer_id INTO v_manufacturer;

    INSERT INTO suppliers (supplier_name)
    VALUES ('FEFO Test Supplier')
    RETURNING supplier_id INTO v_supplier;

    INSERT INTO products (
        category_id,
        manufacturer_id,
        barcode,
        product_name,
        selling_price,
        minimum_stock
    )
    VALUES (
        v_category,
        v_manufacturer,
        'FEFO-TEST-001',
        'FEFO Test Product',
        250.00,
        5
    )
    RETURNING product_id INTO v_product;

    -- Register two batches

    v_purchase := register_purchase(
        v_supplier,
        jsonb_build_array(
            jsonb_build_object(
                'product_id', v_product,
                'lot_number', 'FEFO-LOT-001',
                'expiry_date', v_today + 90,
                'quantity', 5,
                'unit_cost', 120
            ),
            jsonb_build_object(
                'product_id', v_product,
                'lot_number', 'FEFO-LOT-002',
                'expiry_date', v_today + 180,
                'quantity', 8,
                'unit_cost', 135
            )
        )
    );

    IF get_physical_stock(v_product) <> 13 THEN
        RAISE EXCEPTION 'Purchase test failed';
    END IF;

    RAISE NOTICE
        'PASS: Purchase created 13 units';

    -- Sell 7 units across two batches

    v_sale := register_sale(
        jsonb_build_array(
            jsonb_build_object(
                'product_id', v_product,
                'quantity', 7
            )
        )
    );

    -- Verify earliest batch depletion

    SELECT ib.quantity_on_hand
    INTO STRICT v_first_stock
    FROM inventory_batches ib
    JOIN purchase_items pi
        ON ib.purchase_item_id = pi.purchase_item_id
    WHERE pi.lot_number = 'FEFO-LOT-001'
      AND pi.product_id = v_product;

    SELECT ib.quantity_on_hand
    INTO STRICT v_second_stock
    FROM inventory_batches ib
    JOIN purchase_items pi
        ON ib.purchase_item_id = pi.purchase_item_id
    WHERE pi.lot_number = 'FEFO-LOT-002'
      AND pi.product_id = v_product;

    IF v_first_stock <> 0
       OR v_second_stock <> 6
    THEN
        RAISE EXCEPTION
            'FEFO allocation test failed';
    END IF;

    RAISE NOTICE
        'PASS: Earliest expiry batch depleted first';

    IF get_physical_stock(v_product) <> 6 THEN
        RAISE EXCEPTION
            'Remaining stock test failed';
    END IF;

    RAISE NOTICE
        'PASS: Remaining stock is 6 units';

    -- Verify historical cost

    IF (
        SELECT SUM(quantity * unit_cost)
        FROM sale_items
        WHERE sale_id = v_sale
    ) IS DISTINCT FROM 870::NUMERIC THEN
        RAISE EXCEPTION
            'Historical acquisition cost test failed';
    END IF;

    RAISE NOTICE
        'PASS: Historical sales cost is 870 TRY';

    -- Save state before failed sale

    v_stock_before :=
        get_physical_stock(v_product);

    SELECT COUNT(*) INTO v_sales_before
    FROM sales;

    SELECT COUNT(*) INTO v_items_before
    FROM sale_items;

    SELECT COUNT(*) INTO v_movements_before
    FROM stock_movements;

    -- Attempt to sell more than available

    BEGIN

        PERFORM register_sale(
            jsonb_build_array(
                jsonb_build_object(
                    'product_id', v_product,
                    'quantity', 10
                )
            )
        );

    EXCEPTION
        WHEN raise_exception THEN

            IF SQLERRM NOT LIKE 'Insufficient stock%' THEN
                RAISE;
            END IF;

            v_rejected := TRUE;

    END;

    IF NOT v_rejected THEN
        RAISE EXCEPTION
            'Insufficient stock was not rejected';
    END IF;

    RAISE NOTICE
        'PASS: Insufficient stock sale rejected';

    -- Verify rollback

    IF get_physical_stock(v_product) <>
       v_stock_before
       OR (SELECT COUNT(*) FROM sales) <>
          v_sales_before
       OR (SELECT COUNT(*) FROM sale_items) <>
          v_items_before
       OR (SELECT COUNT(*) FROM stock_movements) <>
          v_movements_before
    THEN
        RAISE EXCEPTION
            'Transaction rollback test failed';
    END IF;

    RAISE NOTICE
        'PASS: Failed transaction rolled back completely';

END;
$$;

ROLLBACK;