-- =====================================================
-- PHARMA INTELLIGENCE SYSTEM — BMB 309 SQL ANALYTICS
-- Query Q10: Database Architecture Catalog (Constraints, Indexes, Triggers & Views)
-- Category: Database Internals
-- Concepts: System Catalogs, Constraints, Indexes, Triggers, Views, Functions
-- Business Purpose: Inspects PostgreSQL's own system metadata to verify all tables, integrity constraints, performance indexes, triggers, and analytical views.
-- Academic Note: Queries PostgreSQL information_schema and pg_catalog to provide live academic evidence of schema normalization, constraints, and index structures.
-- =====================================================

SELECT 'Base Tables' AS object_type, COUNT(*)::BIGINT AS object_count
FROM information_schema.tables
WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
UNION ALL
SELECT 'Analytical Views', COUNT(*)
FROM information_schema.views
WHERE table_schema = 'public'
UNION ALL
SELECT 'Table Constraints (PK/FK/UK/CHECK/NN)' AS object_type, COUNT(*)::BIGINT AS object_count
FROM pg_constraint c
JOIN pg_class cl ON cl.oid = c.conrelid
JOIN pg_namespace n ON n.oid = cl.relnamespace
WHERE n.nspname = 'public'
UNION ALL
SELECT 'Indexes (Manual + Constraint)', COUNT(*)
FROM pg_indexes
WHERE schemaname = 'public'
UNION ALL
SELECT 'Active Triggers', COUNT(*)
FROM pg_trigger t
JOIN pg_class cl ON cl.oid = t.tgrelid
JOIN pg_namespace n ON n.oid = cl.relnamespace
WHERE n.nspname = 'public' AND NOT t.tgisinternal
UNION ALL
SELECT 'User-Defined Functions', COUNT(*)
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
ORDER BY object_type;
