# Curated Analytical SQL Queries (`database/queries/`)

All queries below are strictly read-only (`SELECT`) and executed in the application's
SQL Analytics Lab using the least-privilege `pharma_analyst_user` role inside
`SET TRANSACTION READ ONLY`.

| File | Code | Title | Demonstrated BMB 309 Concepts |
|---|---|---|---|
| [01_category_profitability.sql](01_category_profitability.sql) | Q01 | Category Revenue, Historical COGS & Gross Margin | SELECT, INNER JOIN, GROUP BY, HAVING, Aggregate Functions, Window Function |
| [02_monthly_growth_window.sql](02_monthly_growth_window.sql) | Q02 | Monthly Revenue & Month-over-Month Growth (CTE + LAG) | CTE, Window Functions (LAG), NULLIF, View (vw_daily_sales), GROUP BY |
| [03_unsold_products_left_join.sql](03_unsold_products_left_join.sql) | Q03 | Products Without Any Sales (LEFT JOIN + IS NULL) | LEFT JOIN, GROUP BY, HAVING, COALESCE, Functions (get_physical_stock) |
| [04_below_avg_products_subquery.sql](04_below_avg_products_subquery.sql) | Q04 | Category Top & Below-Average Performers (Scalar Subquery + DENSE_RANK) | CTE, Subquery, DENSE_RANK(), PARTITION BY, CASE |
| [05_abc_pareto_cte.sql](05_abc_pareto_cte.sql) | Q05 | ABC Inventory Classification via Cumulative Revenue (CTE + Window) | CTE, Window Functions, CASE, GROUP BY, Pareto 80/15/5 |
| [06_expiry_risk_case.sql](06_expiry_risk_case.sql) | Q06 | Batch Expiration Exposure as of Simulation Reference Date (2026-11-30) | CASE, DATE Arithmetic, INNER JOIN, GROUP BY, Filtering |
| [07_supplier_cost_comparison.sql](07_supplier_cost_comparison.sql) | Q07 | Apples-to-Apples Supplier Unit Cost Comparison (Equivalent Products) | CTE, GROUP BY, HAVING, Aggregate Functions, Multi-Table JOIN |
| [08_basket_copurchase_self_join.sql](08_basket_copurchase_self_join.sql) | Q08 | Market Basket Co-Purchase Category Pairs (Self-JOIN + HAVING) | CTE, Self-JOIN, DISTINCT, GROUP BY, HAVING |
| [09_stock_reconciliation_audit.sql](09_stock_reconciliation_audit.sql) | Q09 | Stock Reconciliation & Movement Ledger Audit (View + Aggregation) | View (vw_stock_reconciliation), Aggregate Functions, Trigger Verification |
| [10_schema_metadata_catalog.sql](10_schema_metadata_catalog.sql) | Q10 | Database Architecture Catalog (Constraints, Indexes, Triggers & Views) | System Catalogs, Constraints, Indexes, Triggers, Views, Functions |
| [11_historical_price_preservation.sql](11_historical_price_preservation.sql) | Q11 | Historical Selling Price Preservation Proof (Snapshot vs Current Price) | INNER JOIN, GROUP BY, HAVING, Aggregate Functions, BR-020 |
