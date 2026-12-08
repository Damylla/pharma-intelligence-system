BEGIN;

INSERT INTO categories (category_name)
VALUES ('Security Test Category');

INSERT INTO manufacturers (manufacturer_name)
VALUES ('Security Test Manufacturer');

INSERT INTO suppliers (supplier_name)
VALUES ('Security Test Supplier');

INSERT INTO products (
    category_id,
    manufacturer_id,
    barcode,
    product_name,
    selling_price,
    minimum_stock
)
SELECT
    c.category_id,
    m.manufacturer_id,
    'SEC-TEST-001',
    'Security Test Product',
    250,
    5
FROM categories c
CROSS JOIN manufacturers m
WHERE c.category_name = 'Security Test Category'
AND m.manufacturer_name = 'Security Test Manufacturer';

SET LOCAL ROLE pharma_app;

DO $$
DECLARE
    v_product BIGINT;
    v_supplier BIGINT;
    v_sale BIGINT;
BEGIN
    SELECT product_id INTO STRICT v_product
    FROM products
    WHERE barcode = 'SEC-TEST-001';

    SELECT supplier_id INTO STRICT v_supplier
    FROM suppliers
    WHERE supplier_name = 'Security Test Supplier';

    PERFORM register_purchase(
        v_supplier,
        jsonb_build_array(
            jsonb_build_object(
                'product_id', v_product,
                'lot_number', 'SEC-LOT-001',
                'expiry_date', CURRENT_DATE + 365,
                'quantity', 10,
                'unit_cost', 150
            )
        )
    );

    IF get_physical_stock(v_product) <> 10 THEN
        RAISE EXCEPTION 'Purchase test failed';
    END IF;

    RAISE NOTICE 'PASS: Application purchase successful';

    v_sale := register_sale(
        jsonb_build_array(
            jsonb_build_object(
                'product_id', v_product,
                'quantity', 3
            )
        )
    );

    IF get_physical_stock(v_product) <> 7 THEN
        RAISE EXCEPTION 'Sales test failed';
    END IF;

    RAISE NOTICE 'PASS: Application sale successful';

    IF EXISTS (
        SELECT 1
        FROM vw_stock_reconciliation
        WHERE discrepancy <> 0
    ) THEN
        RAISE EXCEPTION 'Stock reconciliation failed';
    END IF;

    RAISE NOTICE 'PASS: Inventory reconciliation successful';

END;
$$;

RESET ROLE;

SET LOCAL ROLE pharma_analyst;

SELECT
    product_name,
    quantity,
    revenue,
    cogs,
    gross_profit
FROM vw_sales_details
WHERE product_name = 'Security Test Product';

RESET ROLE;

ROLLBACK;