-- =====================================================
-- PHARMA INTELLIGENCE SYSTEM
-- File: views.sql
-- Purpose: Analytical database views
-- =====================================================

BEGIN;

-- 01. Detailed batch inventory

CREATE OR REPLACE VIEW vw_inventory_details AS

SELECT
    ib.batch_id,
    p.product_id,
    p.product_name,
    p.barcode,
    c.category_name,
    m.manufacturer_name,
    s.supplier_name,
    pi.lot_number,
    pi.expiry_date,
    ib.quantity_on_hand,
    pi.unit_cost,
    p.selling_price,
    p.minimum_stock,
    p.is_active,

    ib.quantity_on_hand * pi.unit_cost
        AS inventory_value,

    pi.expiry_date -
        (CURRENT_TIMESTAMP AT TIME ZONE
         'Europe/Istanbul')::DATE
        AS days_until_expiry,

    CASE
        WHEN pi.expiry_date <
             (CURRENT_TIMESTAMP AT TIME ZONE
              'Europe/Istanbul')::DATE
            THEN 'Expired'

        WHEN pi.expiry_date <=
             (CURRENT_TIMESTAMP AT TIME ZONE
              'Europe/Istanbul')::DATE + 30
            THEN 'Near Expiry'

        ELSE 'Valid'
    END AS expiry_status

FROM inventory_batches ib

JOIN purchase_items pi
    ON ib.purchase_item_id = pi.purchase_item_id

JOIN products p
    ON pi.product_id = p.product_id

JOIN categories c
    ON p.category_id = c.category_id

JOIN manufacturers m
    ON p.manufacturer_id = m.manufacturer_id

JOIN purchases pu
    ON pi.purchase_id = pu.purchase_id

JOIN suppliers s
    ON pu.supplier_id = s.supplier_id;


-- 02. Product stock summary

CREATE OR REPLACE VIEW vw_product_stock AS

SELECT
    p.product_id,
    p.product_name,
    p.barcode,
    c.category_name,
    p.minimum_stock,
    p.is_active,

    get_physical_stock(p.product_id)
        AS physical_stock,

    get_available_stock(p.product_id)
        AS available_stock,

    get_inventory_value(p.product_id)
        AS inventory_value,

    CASE
        WHEN NOT p.is_active THEN 'Inactive'
        WHEN get_available_stock(p.product_id) = 0
            THEN 'Out of Stock'
        WHEN get_available_stock(p.product_id) <
             p.minimum_stock
            THEN 'Low Stock'
        ELSE 'In Stock'
    END AS stock_status

FROM products p

JOIN categories c
    ON p.category_id = c.category_id;


-- 03. Detailed sales records

CREATE OR REPLACE VIEW vw_sales_details AS

SELECT
    s.sale_id,
    si.sale_item_id,
    s.sold_at,

    (s.sold_at AT TIME ZONE
     'Europe/Istanbul')::DATE AS sale_date,

    p.product_id,
    p.product_name,
    c.category_name,
    si.batch_id,
    si.quantity,
    si.unit_price,
    si.unit_cost,

    si.quantity * si.unit_price AS revenue,

    si.quantity * si.unit_cost AS cogs,

    si.quantity *
        (si.unit_price - si.unit_cost)
        AS gross_profit

FROM sale_items si

JOIN sales s
    ON si.sale_id = s.sale_id

JOIN inventory_batches ib
    ON si.batch_id = ib.batch_id

JOIN purchase_items pi
    ON ib.purchase_item_id = pi.purchase_item_id

JOIN products p
    ON pi.product_id = p.product_id

JOIN categories c
    ON p.category_id = c.category_id;


-- 04. Daily financial performance

CREATE OR REPLACE VIEW vw_daily_sales AS

SELECT
    sale_date,

    COUNT(DISTINCT sale_id)
        AS transaction_count,

    SUM(quantity) AS units_sold,

    SUM(revenue) AS total_revenue,

    SUM(cogs) AS total_cogs,

    SUM(gross_profit) AS total_gross_profit,

    ROUND(
        SUM(gross_profit) /
        NULLIF(SUM(revenue), 0) * 100,
        2
    ) AS gross_margin_pct

FROM vw_sales_details

GROUP BY sale_date;


-- 05. Inventory reconciliation

CREATE OR REPLACE VIEW vw_stock_reconciliation AS

SELECT
    ib.batch_id,
    ib.quantity_on_hand,

    COALESCE(SUM(sm.quantity_change), 0)
        AS movement_balance,

    ib.quantity_on_hand -
        COALESCE(SUM(sm.quantity_change), 0)
        AS discrepancy

FROM inventory_batches ib

LEFT JOIN stock_movements sm
    ON ib.batch_id = sm.batch_id

GROUP BY
    ib.batch_id,
    ib.quantity_on_hand;

COMMIT;