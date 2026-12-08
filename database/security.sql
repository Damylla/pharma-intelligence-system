-- Pharma Intelligence System
-- Role-based access control

BEGIN;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_roles
        WHERE rolname = 'pharma_app'
    ) THEN
        CREATE ROLE pharma_app NOLOGIN;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_roles
        WHERE rolname = 'pharma_analyst'
    ) THEN
        CREATE ROLE pharma_analyst NOLOGIN;
    END IF;
END;
$$;

REVOKE CREATE ON SCHEMA public FROM PUBLIC;

GRANT USAGE ON SCHEMA public
TO pharma_app, pharma_analyst;

REVOKE ALL ON ALL TABLES IN SCHEMA public
FROM pharma_app, pharma_analyst;

GRANT SELECT ON ALL TABLES IN SCHEMA public
TO pharma_app, pharma_analyst;

REVOKE ALL ON ALL SEQUENCES IN SCHEMA public
FROM pharma_app, pharma_analyst;

REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA public
FROM PUBLIC, pharma_app, pharma_analyst;

GRANT EXECUTE ON FUNCTION get_physical_stock(BIGINT)
TO pharma_app, pharma_analyst;

GRANT EXECUTE ON FUNCTION get_available_stock(BIGINT, DATE)
TO pharma_app, pharma_analyst;

GRANT EXECUTE ON FUNCTION get_inventory_value(BIGINT)
TO pharma_app, pharma_analyst;

ALTER FUNCTION register_purchase(BIGINT, JSONB, TIMESTAMPTZ)
SECURITY DEFINER;

ALTER FUNCTION register_purchase(BIGINT, JSONB, TIMESTAMPTZ)
SET search_path TO pg_catalog, public, pg_temp;

ALTER FUNCTION register_sale(JSONB, TIMESTAMPTZ)
SECURITY DEFINER;

ALTER FUNCTION register_sale(JSONB, TIMESTAMPTZ)
SET search_path TO pg_catalog, public, pg_temp;

GRANT EXECUTE ON FUNCTION
register_purchase(BIGINT, JSONB, TIMESTAMPTZ)
TO pharma_app;

GRANT EXECUTE ON FUNCTION
register_sale(JSONB, TIMESTAMPTZ)
TO pharma_app;

COMMIT;
