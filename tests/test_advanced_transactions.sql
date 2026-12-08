-- =====================================================
-- PHARMA INTELLIGENCE SYSTEM
-- Advanced Transaction Integration Tests
-- =====================================================

BEGIN;

DO $$
DECLARE
    v_category BIGINT;
    v_manufacturer BIGINT;
    v_supplier BIGINT;

    v_product_a BIGINT;
    v_product_b BIGINT;
    v_product_expired BIGINT;

    v_sale BIGINT;

    v_sales_before BIGINT;
    v_purchases_before BIGINT;
    v_movements_before BIGINT;
    v_purchase_items_before BIGINT;
    v_batches_before BIGINT;

    v_rejected BOOLEAN;

    v_today DATE :=
        (CURRENT_TIMESTAMP AT TIME ZONE
         'Europe/Istanbul')::DATE;

BEGIN

    -- Create synthetic master records

    INSERT INTO categories (category_name)
    VALUES ('Advanced Test Category')
    RETURNING category_id INTO v_category;

    INSERT INTO manufacturers (manufacturer_name)
    VALUES ('Advanced Test Manufacturer')
    RETURNING manufacturer_id INTO v_manufacturer;

    INSERT INTO suppliers (supplier_name)
    VALUES ('Advanced Test Supplier')
    RETURNING supplier_id INTO v_supplier;


    -- Create test products

    INSERT INTO products (
        category_id, manufacturer_id,
        barcode, product_name,
        selling_price, minimum_stock
    )
    VALUES (
        v_category, v_manufacturer,
        'ADV-001', 'Test Product A',
        250, 5
    )
    RETURNING product_id INTO v_product_a;


    INSERT INTO products (
        category_id, manufacturer_id,
        barcode, product_name,
        selling_price, minimum_stock
    )
    VALUES (
        v_category, v_manufacturer,
        'ADV-002', 'Test Product B',
        180, 3
    )
    RETURNING product_id INTO v_product_b;


    INSERT INTO products (
        category_id, manufacturer_id,
        barcode, product_name,
        selling_price, minimum_stock
    )
    VALUES (
        v_category, v_manufacturer,
        'ADV-003', 'Expired Test Product',
        100, 2
    )
    RETURNING product_id INTO v_product_expired;


    -- Register valid inventory

    PERFORM register_purchase(
        v_supplier,
        jsonb_build_array(
            jsonb_build_object(
                'product_id', v_product_a,
                'lot_number', 'ADV-LOT-A',
                'expiry_date', v_today + 180,
                'quantity', 20,
                'unit_cost', 150
            ),
            jsonb_build_object(
                'product_id', v_product_b,
                'lot_number', 'ADV-LOT-B',
                'expiry_date', v_today + 180,
                'quantity', 10,
                'unit_cost', 110
            )
        )
    );


    -- =================================================
    -- TEST 01: MULTI-PRODUCT SALE
    -- =================================================

    v_sale := register_sale(
        jsonb_build_array(
            jsonb_build_object(
                'product_id', v_product_a,
                'quantity', 4
            ),
            jsonb_build_object(
                'product_id', v_product_b,
                'quantity', 3
            )
        )
    );

    IF get_physical_stock(v_product_a) <> 16
       OR get_physical_stock(v_product_b) <> 7
       OR (
           SELECT COUNT(DISTINCT product_id)
           FROM vw_sales_details
           WHERE sale_id = v_sale
       ) <> 2
    THEN
        RAISE EXCEPTION
            'Multi-product sale test failed';
    END IF;

    RAISE NOTICE
        'PASS 01: Multi-product sale completed';


    -- =================================================
    -- TEST 02: MULTI-PRODUCT ROLLBACK
    -- =================================================

    SELECT COUNT(*) INTO v_sales_before
    FROM sales;

    SELECT COUNT(*) INTO v_movements_before
    FROM stock_movements;

    v_rejected := FALSE;

    BEGIN

        PERFORM register_sale(
            jsonb_build_array(
                jsonb_build_object(
                    'product_id', v_product_a,
                    'quantity', 2
                ),
                jsonb_build_object(
                    'product_id', v_product_b,
                    'quantity', 100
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

    IF NOT v_rejected
       OR get_physical_stock(v_product_a) <> 16
       OR get_physical_stock(v_product_b) <> 7
       OR (SELECT COUNT(*) FROM sales)
          <> v_sales_before
       OR (SELECT COUNT(*) FROM stock_movements)
          <> v_movements_before
    THEN
        RAISE EXCEPTION
            'Multi-product rollback test failed';
    END IF;

    RAISE NOTICE
        'PASS 02: Multi-product transaction rolled back';


    -- =================================================
    -- TEST 03: EXPIRED INVENTORY
    -- =================================================

    PERFORM register_purchase(
        v_supplier,
        jsonb_build_array(
            jsonb_build_object(
                'product_id', v_product_expired,
                'lot_number', 'ADV-EXPIRED',
                'expiry_date', v_today - 10,
                'quantity', 5,
                'unit_cost', 60
            )
        ),
        CURRENT_TIMESTAMP - INTERVAL '60 days'
    );

    IF get_physical_stock(v_product_expired) <> 5
       OR get_available_stock(v_product_expired) <> 0
    THEN
        RAISE EXCEPTION
            'Expired inventory classification failed';
    END IF;

    v_rejected := FALSE;

    BEGIN

        PERFORM register_sale(
            jsonb_build_array(
                jsonb_build_object(
                    'product_id', v_product_expired,
                    'quantity', 1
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

    IF NOT v_rejected
       OR get_physical_stock(v_product_expired) <> 5
    THEN
        RAISE EXCEPTION
            'Expired inventory sale test failed';
    END IF;

    RAISE NOTICE
        'PASS 03: Expired inventory sale rejected';


    -- =================================================
    -- TEST 04: INACTIVE PRODUCT
    -- =================================================

    UPDATE products
    SET is_active = FALSE
    WHERE product_id = v_product_b;

    v_rejected := FALSE;

    BEGIN

        PERFORM register_sale(
            jsonb_build_array(
                jsonb_build_object(
                    'product_id', v_product_b,
                    'quantity', 1
                )
            )
        );

    EXCEPTION
        WHEN raise_exception THEN

            IF SQLERRM NOT LIKE 'Product % is inactive' THEN
                RAISE;
            END IF;

            v_rejected := TRUE;

    END;

    IF NOT v_rejected
       OR get_physical_stock(v_product_b) <> 7
       OR get_available_stock(v_product_b) <> 0
    THEN
        RAISE EXCEPTION
            'Inactive product test failed';
    END IF;

    RAISE NOTICE
        'PASS 04: Inactive product sale rejected';


    -- =================================================
    -- TEST 05: PURCHASE TRANSACTION ROLLBACK
    -- =================================================

    SELECT COUNT(*) INTO v_purchases_before
    FROM purchases;

    SELECT COUNT(*) INTO v_purchase_items_before
    FROM purchase_items;

    SELECT COUNT(*) INTO v_batches_before
    FROM inventory_batches;

    SELECT COUNT(*) INTO v_movements_before
    FROM stock_movements;

    v_rejected := FALSE;

    BEGIN

        PERFORM register_purchase(
            v_supplier,
            jsonb_build_array(
                jsonb_build_object(
                    'product_id', v_product_a,
                    'lot_number', 'ADV-VALID',
                    'expiry_date', v_today + 365,
                    'quantity', 10,
                    'unit_cost', 100
                ),
                jsonb_build_object(
                    'product_id', v_product_b,
                    'lot_number', 'ADV-INVALID',
                    'expiry_date', v_today - 30,
                    'quantity', 5,
                    'unit_cost', 100
                )
            )
        );

    EXCEPTION
        WHEN raise_exception THEN

            IF SQLERRM NOT LIKE
                'Cannot purchase an expired inventory batch%'
            THEN
                RAISE;
            END IF;

            v_rejected := TRUE;

    END;

    IF NOT v_rejected
       OR (SELECT COUNT(*) FROM purchases)
          <> v_purchases_before
       OR (SELECT COUNT(*) FROM purchase_items)
          <> v_purchase_items_before
       OR (SELECT COUNT(*) FROM inventory_batches)
          <> v_batches_before
       OR (SELECT COUNT(*) FROM stock_movements)
          <> v_movements_before
       OR get_physical_stock(v_product_a) <> 16
    THEN
        RAISE EXCEPTION
            'Purchase rollback test failed';
    END IF;

    RAISE NOTICE
        'PASS 05: Failed purchase rolled back completely';


    -- =================================================
    -- TEST 06: INVENTORY RECONCILIATION
    -- =================================================

    IF EXISTS (
        SELECT 1
        FROM vw_stock_reconciliation
        WHERE discrepancy <> 0
    )
    THEN
        RAISE EXCEPTION
            'Inventory reconciliation test failed';
    END IF;

    RAISE NOTICE
        'PASS 06: Inventory reconciliation successful';

END;
$$;

ROLLBACK;