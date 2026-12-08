-- =====================================================
-- PHARMA INTELLIGENCE SYSTEM — BMB 309 SQL ANALYTICS
-- Query Q02: Monthly Revenue & Month-over-Month Growth (CTE + LAG)
-- Category: Window Functions & CTE
-- Concepts: CTE, Window Functions (LAG), NULLIF, View (vw_daily_sales), GROUP BY
-- Business Purpose: Tracks monthly sales revenue across the 24-month period and calculates percentage growth compared to the previous month without division-by-zero errors.
-- Academic Note: Demonstrates Common Table Expressions (WITH), querying the analytical view vw_daily_sales, LAG() window function for period-over-period growth (BR-045), and cumulative running revenue.
-- =====================================================

WITH monthly AS (
    SELECT
        TO_CHAR(DATE_TRUNC('month', sale_date), 'YYYY-MM') AS month,
        SUM(transaction_count) AS transactions,
        SUM(units_sold) AS units_sold,
        SUM(total_revenue)::NUMERIC(16,2) AS revenue_try,
        SUM(total_gross_profit)::NUMERIC(16,2) AS gross_profit_try
    FROM vw_daily_sales
    GROUP BY DATE_TRUNC('month', sale_date)
)
SELECT
    month,
    transactions,
    units_sold,
    revenue_try,
    gross_profit_try,
    LAG(revenue_try) OVER (ORDER BY month) AS prev_month_revenue,
    ROUND(
        (revenue_try - LAG(revenue_try) OVER (ORDER BY month))
        / NULLIF(LAG(revenue_try) OVER (ORDER BY month), 0) * 100,
        2
    ) AS mom_growth_pct,
    SUM(revenue_try) OVER (ORDER BY month) AS cumulative_revenue_try
FROM monthly
ORDER BY month;
