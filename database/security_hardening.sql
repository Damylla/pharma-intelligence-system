-- =====================================================
-- PHARMA INTELLIGENCE SYSTEM
-- Course: BMB 309 - Database Management
-- File: security_hardening.sql
-- Purpose: ADR-003 least-privilege SECURITY DEFINER ownership,
--          audited master-data CRUD functions, and dedicated
--          non-superuser login roles (no hardcoded passwords).
-- =====================================================

BEGIN;

-- 01. Dedicated non-superuser owner role for SECURITY DEFINER functions

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'pharma_tx_owner') THEN
        CREATE ROLE pharma_tx_owner
            NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT;
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'pharma_app_user') THEN
        CREATE ROLE pharma_app_user
            LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE INHERIT IN ROLE pharma_app;
    ELSE
        GRANT pharma_app TO pharma_app_user;
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'pharma_analyst_user') THEN
        CREATE ROLE pharma_analyst_user
            LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE INHERIT IN ROLE pharma_analyst;
    ELSE
        GRANT pharma_analyst TO pharma_analyst_user;
    END IF;
END;
$$;

-- 02. Grant minimal required privileges to pharma_tx_owner

REVOKE ALL ON SCHEMA public FROM pharma_tx_owner;
GRANT USAGE ON SCHEMA public TO pharma_tx_owner;

REVOKE ALL ON ALL TABLES IN SCHEMA public FROM pharma_tx_owner;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM pharma_tx_owner;

GRANT SELECT ON ALL TABLES IN SCHEMA public TO pharma_tx_owner;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO pharma_tx_owner;

-- Operational write privileges needed by register_purchase and register_sale triggers
GRANT INSERT ON
    purchases,
    purchase_items,
    inventory_batches,
    sales,
    sale_items,
    stock_movements
TO pharma_tx_owner;

GRANT UPDATE (quantity_on_hand) ON inventory_batches TO pharma_tx_owner;

-- Controlled master-data privileges for audited CRUD functions
GRANT INSERT, UPDATE, DELETE ON products TO pharma_tx_owner;
GRANT INSERT ON categories, manufacturers, suppliers TO pharma_tx_owner;

GRANT EXECUTE ON FUNCTION get_physical_stock(BIGINT) TO pharma_tx_owner;
GRANT EXECUTE ON FUNCTION get_available_stock(BIGINT, DATE) TO pharma_tx_owner;
GRANT EXECUTE ON FUNCTION get_inventory_value(BIGINT) TO pharma_tx_owner;

-- 03. Transfer existing SECURITY DEFINER transaction functions away from superuser

ALTER FUNCTION register_purchase(BIGINT, JSONB, TIMESTAMPTZ)
    OWNER TO pharma_tx_owner;
ALTER FUNCTION register_purchase(BIGINT, JSONB, TIMESTAMPTZ)
    SECURITY DEFINER;
ALTER FUNCTION register_purchase(BIGINT, JSONB, TIMESTAMPTZ)
    SET search_path TO pg_catalog, public, pg_temp;

ALTER FUNCTION register_sale(JSONB, TIMESTAMPTZ)
    OWNER TO pharma_tx_owner;
ALTER FUNCTION register_sale(JSONB, TIMESTAMPTZ)
    SECURITY DEFINER;
ALTER FUNCTION register_sale(JSONB, TIMESTAMPTZ)
    SET search_path TO pg_catalog, public, pg_temp;

-- 04. Audited master-data CRUD functions (owned by non-superuser pharma_tx_owner)

CREATE OR REPLACE FUNCTION manage_create_product(
    p_category_id BIGINT,
    p_manufacturer_id BIGINT,
    p_barcode VARCHAR(32),
    p_product_name VARCHAR(200),
    p_selling_price NUMERIC(12,2),
    p_minimum_stock INTEGER,
    p_is_active BOOLEAN DEFAULT TRUE
)
RETURNS BIGINT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO pg_catalog, public, pg_temp
AS $$
DECLARE
    v_product_id BIGINT;
BEGIN
    IF p_barcode IS NULL OR TRIM(p_barcode) = '' THEN
        RAISE EXCEPTION 'Barcode cannot be empty';
    END IF;
    IF p_product_name IS NULL OR TRIM(p_product_name) = '' THEN
        RAISE EXCEPTION 'Product name cannot be empty';
    END IF;
    IF p_selling_price IS NULL OR p_selling_price < 0 THEN
        RAISE EXCEPTION 'Selling price cannot be negative';
    END IF;
    IF p_minimum_stock IS NULL OR p_minimum_stock < 0 THEN
        RAISE EXCEPTION 'Minimum stock cannot be negative';
    END IF;

    INSERT INTO products (
        category_id,
        manufacturer_id,
        barcode,
        product_name,
        selling_price,
        minimum_stock,
        is_active
    )
    VALUES (
        p_category_id,
        p_manufacturer_id,
        TRIM(p_barcode),
        TRIM(p_product_name),
        p_selling_price,
        p_minimum_stock,
        COALESCE(p_is_active, TRUE)
    )
    RETURNING product_id INTO v_product_id;

    RETURN v_product_id;
END;
$$;

ALTER FUNCTION manage_create_product(BIGINT, BIGINT, VARCHAR, VARCHAR, NUMERIC, INTEGER, BOOLEAN)
    OWNER TO pharma_tx_owner;

CREATE OR REPLACE FUNCTION manage_update_product(
    p_product_id BIGINT,
    p_category_id BIGINT,
    p_manufacturer_id BIGINT,
    p_product_name VARCHAR(200),
    p_selling_price NUMERIC(12,2),
    p_minimum_stock INTEGER,
    p_is_active BOOLEAN
)
RETURNS BIGINT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO pg_catalog, public, pg_temp
AS $$
DECLARE
    v_updated BIGINT;
BEGIN
    IF p_product_name IS NULL OR TRIM(p_product_name) = '' THEN
        RAISE EXCEPTION 'Product name cannot be empty';
    END IF;
    IF p_selling_price IS NULL OR p_selling_price < 0 THEN
        RAISE EXCEPTION 'Selling price cannot be negative';
    END IF;
    IF p_minimum_stock IS NULL OR p_minimum_stock < 0 THEN
        RAISE EXCEPTION 'Minimum stock cannot be negative';
    END IF;

    UPDATE products
    SET
        category_id = p_category_id,
        manufacturer_id = p_manufacturer_id,
        product_name = TRIM(p_product_name),
        selling_price = p_selling_price,
        minimum_stock = p_minimum_stock,
        is_active = p_is_active
    WHERE product_id = p_product_id
    RETURNING product_id INTO v_updated;

    IF v_updated IS NULL THEN
        RAISE EXCEPTION 'Product % not found', p_product_id;
    END IF;

    RETURN v_updated;
END;
$$;

ALTER FUNCTION manage_update_product(BIGINT, BIGINT, BIGINT, VARCHAR, NUMERIC, INTEGER, BOOLEAN)
    OWNER TO pharma_tx_owner;

CREATE OR REPLACE FUNCTION manage_delete_product(
    p_product_id BIGINT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO pg_catalog, public, pg_temp
AS $$
DECLARE
    v_has_history BOOLEAN;
    v_deleted BIGINT;
BEGIN
    SELECT EXISTS (
        SELECT 1 FROM purchase_items WHERE product_id = p_product_id
    ) INTO v_has_history;

    IF v_has_history THEN
        RAISE EXCEPTION
            'Product % has historical inventory or transaction records and cannot be deleted. Deactivate it instead.',
            p_product_id;
    END IF;

    DELETE FROM products
    WHERE product_id = p_product_id
    RETURNING product_id INTO v_deleted;

    IF v_deleted IS NULL THEN
        RAISE EXCEPTION 'Product % not found', p_product_id;
    END IF;

    RETURN TRUE;
END;
$$;

ALTER FUNCTION manage_delete_product(BIGINT)
    OWNER TO pharma_tx_owner;

CREATE OR REPLACE FUNCTION manage_create_category(p_category_name VARCHAR(100))
RETURNS BIGINT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO pg_catalog, public, pg_temp
AS $$
DECLARE
    v_id BIGINT;
BEGIN
    IF p_category_name IS NULL OR TRIM(p_category_name) = '' THEN
        RAISE EXCEPTION 'Category name cannot be empty';
    END IF;
    INSERT INTO categories (category_name)
    VALUES (TRIM(p_category_name))
    RETURNING category_id INTO v_id;
    RETURN v_id;
END;
$$;

ALTER FUNCTION manage_create_category(VARCHAR)
    OWNER TO pharma_tx_owner;

CREATE OR REPLACE FUNCTION manage_create_manufacturer(p_manufacturer_name VARCHAR(150))
RETURNS BIGINT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO pg_catalog, public, pg_temp
AS $$
DECLARE
    v_id BIGINT;
BEGIN
    IF p_manufacturer_name IS NULL OR TRIM(p_manufacturer_name) = '' THEN
        RAISE EXCEPTION 'Manufacturer name cannot be empty';
    END IF;
    INSERT INTO manufacturers (manufacturer_name)
    VALUES (TRIM(p_manufacturer_name))
    RETURNING manufacturer_id INTO v_id;
    RETURN v_id;
END;
$$;

ALTER FUNCTION manage_create_manufacturer(VARCHAR)
    OWNER TO pharma_tx_owner;

CREATE OR REPLACE FUNCTION manage_create_supplier(p_supplier_name VARCHAR(150))
RETURNS BIGINT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO pg_catalog, public, pg_temp
AS $$
DECLARE
    v_id BIGINT;
BEGIN
    IF p_supplier_name IS NULL OR TRIM(p_supplier_name) = '' THEN
        RAISE EXCEPTION 'Supplier name cannot be empty';
    END IF;
    INSERT INTO suppliers (supplier_name)
    VALUES (TRIM(p_supplier_name))
    RETURNING supplier_id INTO v_id;
    RETURN v_id;
END;
$$;

ALTER FUNCTION manage_create_supplier(VARCHAR)
    OWNER TO pharma_tx_owner;

-- 05. Restrict EXECUTE privileges strictly (least privilege)

REVOKE EXECUTE ON FUNCTION
    manage_create_product(BIGINT, BIGINT, VARCHAR, VARCHAR, NUMERIC, INTEGER, BOOLEAN),
    manage_update_product(BIGINT, BIGINT, BIGINT, VARCHAR, NUMERIC, INTEGER, BOOLEAN),
    manage_delete_product(BIGINT),
    manage_create_category(VARCHAR),
    manage_create_manufacturer(VARCHAR),
    manage_create_supplier(VARCHAR)
FROM PUBLIC, pharma_analyst;

GRANT EXECUTE ON FUNCTION
    manage_create_product(BIGINT, BIGINT, VARCHAR, VARCHAR, NUMERIC, INTEGER, BOOLEAN),
    manage_update_product(BIGINT, BIGINT, BIGINT, VARCHAR, NUMERIC, INTEGER, BOOLEAN),
    manage_delete_product(BIGINT),
    manage_create_category(VARCHAR),
    manage_create_manufacturer(VARCHAR),
    manage_create_supplier(VARCHAR)
TO pharma_app;

-- Confirm pharma_app & pharma_analyst can connect to database and read all views
GRANT CONNECT ON DATABASE pharma_intelligence TO pharma_app_user, pharma_analyst_user;

COMMIT;
