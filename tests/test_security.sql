BEGIN;

SET LOCAL ROLE pharma_analyst;

SELECT COUNT(*) AS readable_products
FROM products;

DO $$
BEGIN
    BEGIN
        PERFORM register_sale('[]'::jsonb);
        RAISE EXCEPTION 'FAIL: Analyst can execute sales';
    EXCEPTION
        WHEN insufficient_privilege THEN
            RAISE NOTICE 'PASS: Analyst cannot execute sales';
    END;

    BEGIN
        DELETE FROM products WHERE FALSE;
        RAISE EXCEPTION 'FAIL: Analyst can delete products';
    EXCEPTION
        WHEN insufficient_privilege THEN
            RAISE NOTICE 'PASS: Analyst cannot delete products';
    END;
END;
$$;

RESET ROLE;

SET LOCAL ROLE pharma_app;

DO $$
BEGIN
    BEGIN
        UPDATE inventory_batches
        SET quantity_on_hand = 0
        WHERE FALSE;

        RAISE EXCEPTION 'FAIL: Direct stock update allowed';
    EXCEPTION
        WHEN insufficient_privilege THEN
            RAISE NOTICE 'PASS: Direct stock update blocked';
    END;

    BEGIN
        PERFORM register_sale('[]'::jsonb);
        RAISE EXCEPTION 'FAIL: Empty sale accepted';
    EXCEPTION
        WHEN raise_exception THEN
            IF SQLERRM <> 'Sale must contain at least one product' THEN
                RAISE;
            END IF;

            RAISE NOTICE 'PASS: Application can execute controlled sales function';
    END;
END;
$$;

RESET ROLE;

ROLLBACK;