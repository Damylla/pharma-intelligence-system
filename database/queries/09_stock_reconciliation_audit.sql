-- =====================================================
-- PHARMA INTELLIGENCE SYSTEM — BMB 309 SQL ANALYTICS
-- Query Q09: Stock Reconciliation & Movement Ledger Audit (View + Aggregation)
-- Category: Integrity & Triggers
-- Concepts: View (vw_stock_reconciliation), Aggregate Functions, Trigger Verification
-- Business Purpose: Verifies that current shelf stock across every single batch matches the exact sum of every historical purchase and sale movement recorded in PostgreSQL.
-- Academic Note: Audits controlled redundancy (BR-015 / TC-015) enforced by trg_purchase_inventory, trg_process_sale_inventory, and trg_validate_stock_movement.
-- =====================================================

SELECT
    COUNT(*) AS total_batches,
    SUM(quantity_on_hand) AS total_physical_units,
    SUM(movement_balance) AS total_movement_units,
    COUNT(*) FILTER (WHERE discrepancy = 0) AS reconciled_batches,
    COUNT(*) FILTER (WHERE discrepancy <> 0) AS discrepant_batches
FROM vw_stock_reconciliation;
