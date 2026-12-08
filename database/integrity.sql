BEGIN;

CREATE OR REPLACE FUNCTION validate_stock_movement()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    v_quantity INTEGER;
    v_batch_id BIGINT;
    v_expected_time TIMESTAMPTZ;
BEGIN
    IF NEW.movement_type = 'PURCHASE' THEN

        SELECT pi.quantity, pu.purchased_at
        INTO STRICT v_quantity, v_expected_time
        FROM inventory_batches ib
        JOIN purchase_items pi
            ON ib.purchase_item_id = pi.purchase_item_id
        JOIN purchases pu
            ON pi.purchase_id = pu.purchase_id
        WHERE ib.batch_id = NEW.batch_id;

        IF NEW.quantity_change <> v_quantity THEN
            RAISE EXCEPTION 'Invalid purchase movement quantity';
        END IF;

    ELSIF NEW.movement_type = 'SALE' THEN

        SELECT si.quantity, si.batch_id, s.sold_at
        INTO STRICT v_quantity, v_batch_id, v_expected_time
        FROM sale_items si
        JOIN sales s ON si.sale_id = s.sale_id
        WHERE si.sale_item_id = NEW.sale_item_id;

        IF NEW.quantity_change <> -v_quantity
           OR NEW.batch_id <> v_batch_id THEN
            RAISE EXCEPTION 'Invalid sale movement';
        END IF;

    ELSE
        RAISE EXCEPTION 'Invalid stock movement type';
    END IF;

    IF NEW.movement_at IS DISTINCT FROM v_expected_time THEN
        RAISE EXCEPTION 'Invalid stock movement timestamp';
    END IF;

    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_validate_stock_movement
BEFORE INSERT ON stock_movements
FOR EACH ROW
EXECUTE FUNCTION validate_stock_movement();

REVOKE EXECUTE ON FUNCTION validate_stock_movement()
FROM PUBLIC, pharma_app, pharma_analyst;

COMMIT;