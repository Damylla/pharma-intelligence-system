# Exploratory Data Analysis (EDA) & Analytical Findings

- **Analysis Date:** 2026-12-08
- **Dataset Scope:** Synthetic 24-month operational data (`2024-12-01` – `2026-11-30`, Seed 42, `Europe/Istanbul`, TRY)
- **Disclosure:** All demand, price, margin, and seasonality curves are hypothetical synthetic modeling assumptions.

## 1. Descriptive Statistics (50,000 Sales Transactions)

| Metric | Value |
|---|---:|
| Total Sales Transactions | 50,000 |
| Mean Basket Value (TRY) | 2,098.41 |
| Median Basket Value (TRY) | 1,533.48 |
| Basket Value Std. Dev. (TRY) | 1,912.82 |
| Interquartile Range (P25 – P75) | 689.10 – 2,900.43 TRY |
| Min – Max Basket Value (TRY) | 51.23 – 18,669.26 |
| Mean Distinct Products / Basket | 2.08 |
| Mean Units / Basket | 2.70 |
| Catalog Products (Active / Inactive) | 1,000 (975 active / 25 inactive) |
| Current Mean / Median Catalog Price | 860.55 / 615.21 TRY |

## 2. ABC Classification Summary (24-Month Revenue)

| ABC Class | SKU Count | SKU Share % | Revenue (TRY) | Revenue Share % |
|---|---:|---:|---:|---:|
| Class A | 293 | 29.30% | 84,011,604.97 | 80.07% |
| Class B | 302 | 30.20% | 15,673,409.75 | 14.94% |
| Class C | 405 | 40.50% | 5,235,592.04 | 4.99% |

## 3. Out-of-Sample Demand Forecasting Benchmarks (Untouched Test Window: Sep–Nov 2026)

| Model | Family | Val WAPE % | Test WAPE % | Test MAE (Units) | Test RMSE (Units) |
|---|---|---:|---:|---:|---:|
| Seasonal Ridge (Fourier + Weekday) | Statistical / Linear | 12.16% | 14.12% | 27.55 | 34.34 |
| Autoregressive Ridge (Lags + Seasonality) | Statistical / ML | 12.55% | 14.85% | 28.99 | 35.70 |
| Gradient Boosted Trees (HGBR) | Machine Learning | 12.92% | 13.52% | 26.39 | 34.29 |
| Seasonal Naive (7-Day) | Baseline | 17.69% | 17.26% | 33.68 | 42.35 |
| Naive (Previous Day) | Baseline | 31.68% | 28.93% | 56.46 | 74.53 |

> **Leak-Free Uncertainty Interval Calibration:** Test-window 80% empirical prediction intervals are calibrated strictly on **Validation** residuals (`2026-06-01` – `2026-08-31`, 10th–90th percentiles) without touching the Test set. On the untouched Sep–Nov 2026 Test window, the Validation-calibrated 80% band achieved **`71.4%` empirical out-of-sample coverage** (reflecting modest autumn seasonal demand variance increases relative to summer validation).

## 4. Generated Visual Evidence

- `docs/evidence/charts/01_monthly_revenue_profit.png`
- `docs/evidence/charts/02_category_performance.png`
- `docs/evidence/charts/03_category_seasonality.png`
- `docs/evidence/charts/04_weekday_and_basket_dist.png`
- `docs/evidence/charts/05_abc_xyz_matrix.png`
- `docs/evidence/charts/06_forecast_backtest.png`