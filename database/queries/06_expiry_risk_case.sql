-- =====================================================
-- PHARMA INTELLIGENCE SYSTEM — BMB 309 SQL ANALYTICS
-- Query Q06: Batch Expiration Exposure as of Simulation Reference Date (2026-11-30)
-- Category: Risk & FEFO
-- Concepts: CASE, DATE Arithmetic, INNER JOIN, GROUP BY, Filtering
-- Business Purpose: Separates current physical inventory batches into Expired, Near Expiry (<=30 days), Watchlist (31-90 days), and Healthy (>90 days) with financial exposure in TRY.
-- Academic Note: Demonstrates explicit reference-date evaluation (2026-11-30) distinguishing physical stock from sale-eligible stock and calculating exact batch acquisition-cost exposure (BR-037, BR-042).
-- =====================================================

SELECT
    CASE
        WHEN pi.expiry_date < DATE '2026-11-30' THEN '1. Expired'
        WHEN pi.expiry_date <= DATE '2026-11-30' + 30 THEN '2. Near Expiry (0-30d)'
        WHEN pi.expiry_date <= DATE '2026-11-30' + 90 THEN '3. Watchlist (31-90d)'
        ELSE '4. Valid (>90d)'
    END AS expiry_bucket,
    COUNT(ib.batch_id) AS batch_count,
    SUM(ib.quantity_on_hand) AS physical_units,
    SUM(ib.quantity_on_hand * pi.unit_cost)::NUMERIC(16,2) AS inventory_value_try,
    ROUND(
        SUM(ib.quantity_on_hand * pi.unit_cost) * 100.0
        / NULLIF(SUM(SUM(ib.quantity_on_hand * pi.unit_cost)) OVER (), 0),
        2
    ) AS value_share_pct
FROM inventory_batches ib
INNER JOIN purchase_items pi ON ib.purchase_item_id = pi.purchase_item_id
WHERE ib.quantity_on_hand > 0
GROUP BY expiry_bucket
ORDER BY expiry_bucket;
