# Test Plan, Verification Evidence, and Acceptance Criteria

## Pharma Intelligence System

- **Execution Date:** 2026-12-08
- **Environment:** Windows, PostgreSQL `18.7`, Python `3.14.3` (`.venv`), `pytest 9.2.0`, FastAPI `0.165.2`, Node.js `v24.14.0`, Vite `6.4.6`, React `18.3.1`
- **Dataset Under Test:** `15` categories, `30` manufacturers, `10` suppliers, `1,000` products, `1,535` purchases, `3,643` batches, `50,000` sales, `104,215` sale items, `107,858` stock movements (isolated test schemas used for all mutating tests so primary dataset is never altered).

## 1. Automated Execution Summary

- **Pytest Suite (`.\.venv\Scripts\python.exe -m pytest -v --tb=short`):** **`26 passed, 0 failed` (`20.21s`)**
  - `tests/test_database.py` (7 tests)
  - `tests/test_concurrency.py` (1 multi-threaded concurrency test)
  - `tests/test_integrity_and_rules.py` (3 comprehensive isolated-schema tests)
  - `tests/test_security_and_roles.py` (6 role, `SECURITY DEFINER`, SQLi & secret hygiene tests)
  - `tests/test_analytics_and_reproducibility.py` (5 reproducibility, numerical accuracy, ABC/XYZ, chronological forecasting & leak-free Validation interval calibration tests)
  - `tests/test_api_endpoints.py` (4 FastAPI endpoint, bilingual structured insight payload, validation, SQL Lab read-only & non-disclosure tests)
- **SQL Integration Scripts (all rolled back cleanly):** **`5/5 passed`** (`database/seed.sql`, `tests/test_fefo.sql`, `tests/test_advanced_transactions.sql`, `tests/test_role_transactions.sql`, `tests/test_security.sql`)
- **Frontend Production Build (`npm --prefix frontend run build`):** **`0 TypeScript errors`, `2,085 modules built`**
- **Real Browser QA (Desktop `1440×900` + Mobile `390×844`, English + Turkish, Dark + Light modes across all 11 routes):** **`0 console errors`, `0 failed HTTP requests`, `0px` table/page horizontal overflow (`1048px <= 1049.6px` on Inventory in both EN & TR), `26` verified screenshots archived in `docs/evidence/screenshots/`**
- **Windows One-Command Launcher (`start.ps1 -NoBrowser`):** Verified PostgreSQL connectivity (`pharma_app_user`), FastAPI (`127.0.0.1:8000/api/ping`) & Vite (`127.0.0.1:5173`) HTTP `200` readiness, and clean shutdown (`exit code 0`).

## 2. Verified Test Matrix (`TC-001` – `TC-040`)

### Database Integrity Tests

| Test ID | Test Scenario | Verification Method | Actual Result | Status |
|---|---|---|---|---|
| TC-001 | Insert a valid product | `test_clean_install_and_declarative_constraints` | Product inserted with generated `product_id` | PASS |
| TC-002 | Insert duplicate barcode / unique key | `test_clean_install_and_declarative_constraints` | Rejected with `IntegrityError` | PASS |
| TC-003 | Insert invalid foreign key (`category_id=999999`) | `test_clean_install_and_declarative_constraints` | Rejected with `ForeignKeyViolation` | PASS |
| TC-004 | Insert negative selling price (`-10.00`) | `test_clean_install_and_declarative_constraints` + API 422 | Rejected by CHECK constraint & Pydantic | PASS |
| TC-005 | Set negative inventory quantity (`-1`) | `test_clean_install_and_declarative_constraints` | Rejected by `quantity_on_hand >= 0` CHECK | PASS |
| TC-006 | Delete product with historical transactions | `test_clean_install_and_declarative_constraints` + `manage_delete_product` | Rejected by `ON DELETE RESTRICT` | PASS |

### Transaction, Concurrency & Inventory Tests

| Test ID | Test Scenario | Verification Method | Actual Result | Status |
|---|---|---|---|---|
| TC-007 | Sell product with sufficient inventory | `tests/test_fefo.sql`, `test_fefo_tiebreak_historical_cost_and_chronology` | Sale committed, stock reduced, movement recorded | PASS |
| TC-008 | Sell more units than available | `tests/test_fefo.sql`, `tests/test_advanced_transactions.sql` | Rejected (`Insufficient stock`); stock unchanged | PASS |
| TC-009 | Attempt to sell expired inventory | `tests/test_advanced_transactions.sql` (PASS 03) | Expired batch excluded and sale rejected | PASS |
| TC-010 | Sell product across multiple batches (FEFO + tie-break) | `tests/test_fefo.sql`, `test_fefo_tiebreak_historical_cost_and_chronology` | Earliest expiry (and lowest `batch_id` on tie) depleted first | PASS |
| TC-011 | Simulate failure during multi-product sale | `tests/test_advanced_transactions.sql` (PASS 02) | Entire transaction rolled back atomically | PASS |
| TC-012 | Concurrent sales against limited stock (10 units, two 7-unit requests) | `tests/test_concurrency.py::test_concurrent_sales` | 1 committed, 1 rejected, final stock = 3, 0 discrepancies | PASS |
| TC-013 | Record valid multi-item purchase | `tests/test_fefo.sql`, `tests/test_advanced_transactions.sql` | Batches and positive `PURCHASE` movements created | PASS |
| TC-014 | Simulate failed purchase (expired batch) | `tests/test_advanced_transactions.sql` (PASS 05) | All items and header rolled back cleanly | PASS |
| TC-015 | Reconcile stored batch balances with `stock_movements` | `test_inventory_reconciliation`, `loader.py --verify-only` | `0` discrepancies across all `3,643` batches (`107,858` movements) | PASS |
| TC-016 | Attempt to sell inactive product | `tests/test_advanced_transactions.sql` (PASS 04) | Rejected (`Product % is inactive`) | PASS |

### SQL Analytics & Numerical Correctness Tests

| Test ID | Test Scenario | Verification Method | Actual Result | Status |
|---|---|---|---|---|
| TC-017 | Calculate total 24-month revenue | `test_sql_financial_and_inventory_numerical_correctness` | Matches independent CSV sum (`₺104,920,606.76`) | PASS |
| TC-018 | Calculate historical COGS | `test_sql_financial_and_inventory_numerical_correctness` | Matches historical batch costs (`₺67,502,127.12`) | PASS |
| TC-019 | Calculate gross profit | `test_sql_financial_and_inventory_numerical_correctness` | Exact Revenue − COGS (`₺37,418,479.64`) | PASS |
| TC-020 | Calculate gross profit margin | `test_sql_financial_and_inventory_numerical_correctness` | Exact `35.66%` | PASS |
| TC-021 | Rank products by sales (window `RANK`/`DENSE_RANK`) | `/api/sales` + `database/queries/04_*.sql` | Deterministic rankings verified | PASS |
| TC-022 | Filter transactions by date range | `/api/overview` (`90D` vs `24M`) + browser QA | `6,548` sales (90D) vs `50,000` sales (24M) | PASS |
| TC-023 | Identify products without sales (`LEFT JOIN`) | `test_sql_financial_and_inventory_numerical_correctness` + `Q03` | Exact `12` never-sold SKUs detected | PASS |
| TC-024 | Growth calculation with zero previous revenue | `test_sql_financial_and_inventory_numerical_correctness` (`NULLIF`) | Returns `NULL` safely; zero division prevented | PASS |
| TC-025 | Calculate physical inventory valuation | `tests/test_database.py`, `database/seed.sql`, `/api/inventory/products` | Matches batch quantities × acquisition costs (`₺18,965,961.72`) | PASS |
| TC-026 | Evaluate expired vs near-expiry batches | `test_reference_date_consistency`, browser QA (`30d` vs `60d`) | `263` expired, `42` near-expiry (30d) / `52` (60d) as of `2026-11-30` | PASS |

### Application & API Tests

| Test ID | Test Scenario | Verification Method | Actual Result | Status |
|---|---|---|---|---|
| TC-027 | Start FastAPI + React/Vite web application (ADR-001) | `npm run build` + real browser QA across 11 routes | All 11 modules loaded cleanly (`0` console errors) | PASS |
| TC-028 | Connect to PostgreSQL via least-privilege roles | `test_runtime_roles_are_not_superusers`, `/api/system-health` | Connected as non-superuser `pharma_app_user` & `pharma_analyst_user` | PASS |
| TC-029 | Apply interactive filters (date preset, category, near-expiry, AX matrix) | Real browser QA pass 1 & 2 | Live SQL recalculation verified across UI | PASS |
| TC-030 | Submit invalid form / query inputs | `test_validation_errors_and_fefo_preview` | Returns HTTP `400` / `422` with clear validation detail | PASS |
| TC-031 | Execute curated read-only SQL query in SQL Lab | `test_sql_lab_enforces_curated_only_and_analyst_role` + browser QA | Runs as `pharma_analyst_user`; rejects unknown query IDs (`404`) | PASS |
| TC-032 | Safe error handling without exposing credentials | `test_system_health_exposes_zero_secrets`, `backend/utils.py` | Zero credentials present in API/error outputs | PASS |

### Security, Reproducibility & Performance Tests

| Test ID | Test Scenario | Verification Method | Actual Result | Status |
|---|---|---|---|---|
| TC-033 | Verify `.env` and secrets are not tracked by Git | `test_env_is_not_tracked_by_git` | `git ls-files .env` returned empty | PASS |
| TC-034 | Submit SQL injection payload as search text | `test_sql_injection_payload_treated_as_literal_data` | Safely bound as parameter; `1,000` products untouched | PASS |
| TC-035 | Generate synthetic data twice with Seed 42 | `test_master_data_seed_reproducibility` + SHA-256 checksums | Identical DataFrames and matching SHA-256 digests | PASS |
| TC-036 | Verify zero orphan foreign keys across dataset | `src.synthetic.validation` (`0` violations) | All referential checks passed | PASS |
| TC-037 | Clean full SQL schema installation in isolated environment | `test_clean_install_and_declarative_constraints` | All 8 core scripts installed & verified cleanly | PASS |
| TC-038 | Inspect datasets for patient / confidential PII | `test_synthetic_csv_checksums_and_privacy` | Zero PII or prescription columns exist | PASS |
| TC-039 | Evaluate representative queries via `EXPLAIN (ANALYZE, BUFFERS)` | `src.analytics.generate_sql_and_benchmarks` | 6 non-empty (`rows > 0`) benchmarks recorded in `docs/evidence/performance_benchmarks.md` | PASS |
| TC-040 | Compare indexed vs sequential-scan query latency | `docs/evidence/performance_benchmarks.md` | `7.29x` speedup on FEFO batch lookup (`0.136 ms` vs `0.991 ms`) and `4.18x` on SKU history (`4.686 ms` vs `19.589 ms`) | PASS |

## 3. Additional Extended Verification (Beyond Baseline Plan)

- **Negative cross-table movement & immutability tests:** `test_negative_cross_table_movement_and_immutability_triggers` verified duplicate purchase movements, forged sale movement quantities, and historical `UPDATE`/`DELETE` attempts across all 5 transaction tables are rejected.
- **`SECURITY DEFINER` non-superuser audit:** `test_security_definer_functions_owned_by_non_superuser_with_safe_search_path` verified all 8 functions are owned by `pharma_tx_owner` (`rolsuper = False`) with `search_path = pg_catalog, public, pg_temp`.
- **Chronological forecasting & leak-free uncertainty check:** `test_abc_xyz_and_forecasting_chronological_integrity` verified strict disjoint Train/Validation/Test splits, confirmed `Seasonal Ridge` (`14.12%` Test WAPE) outperforms Naive (`28.93%`) and 7-Day Seasonal Naive (`17.26%`), and verified that Test 80% prediction intervals are calibrated strictly on Validation residuals (`71.4%` out-of-sample test coverage).
- **Bilingual EN/TR persistence & minimalist UI QA:** Verified persistent `EN | TR` toggle across reloads (`localStorage`), `tr-TR` vs `en-US` number/currency/percentage/date formatting, localized insights/categories/models/checks, lowercase SQL headers without Turkish dotted-`İ` conversion, instant Dark/Light surface repaint, and `0px` horizontal overflow on Desktop (`1440×900`) and Mobile (`390×844`).

## 4. Windows PowerShell 5.1 Startup & Lifecycle Regression Matrix (ADR-008)

Executed via `powershell -NoProfile -ExecutionPolicy Bypass -File .\tests\test_launcher_ps51.ps1 -IncludeColdPostgresTest` on Windows PowerShell `5.1.26100.9818` (**`14/14 PASSED`**) plus true cold-start `start.bat` real-browser acceptance:

| Case ID | Scenario | Verification Assertion | Actual Result | Status |
|---|---|---|---|---|
| `T01` | PowerShell 5.1 AST syntax check | `Parser::ParseFile` on `start.ps1` | `0` parse errors | PASS |
| `T02` | `-Diagnostics` read-only mode | Checks `.env`, `.venv`, Node, Vite, PG, ports, DB login | `Exit=0`, `0` blocking issues | PASS |
| `T03` | Missing `.env` file (`-EnvFile`) | Fails fast before starting any process | `Exit=1`, clear error, `0` servers started | PASS |
| `T04` | Incomplete `.env` (secret hygiene) | Reports missing keys; zero secret leakage | `Exit=1`, `secretLeaked=False` | PASS |
| `T05` | Occupied backend port conflict | Reports owning PID; preserves unrelated listener; blocks frontend | `Exit=1`, `listenerPreserved=True`, `feBlocked=True` | PASS |
| `T06` | Occupied frontend port conflict | Reports owning PID; preserves unrelated listener; blocks backend | `Exit=1`, `listenerPreserved=True`, `beBlocked=True` | PASS |
| `T07a` | Bad `DB_APP_PASSWORD` credentials | Fails DB verification with zero secret leakage | `Exit=1`, `secretLeaked=False` | PASS |
| `T07b` | Backend readiness timeout rollback | Cleans backend stub + child listener; never starts Vite | `Exit=1`, `beCleaned=True`, `feSkipped=True` | PASS |
| `T08` | Frontend startup failure rollback | Rolls back both Vite and already-started FastAPI | `Exit=1`, `beRolledBack=True`, `feRolledBack=True` | PASS |
| `T09` | Launch from foreign working directory | Invoked from `%TEMP%` via `start.bat -SmokeTest` | `Exit=0`, script-relative paths resolved | PASS |
| `T10` | Warm start + duplicate launch + clean stop | Second launch detects healthy app without duplicates; shutdown preserves external PG & releases ports | `up=True`, `dupOk=True`, `samePids=True`, `released=True`, `extPgPreserved=True` | PASS |
| `T11a` | Cold start Cycle 1 (PostgreSQL stopped) | Auto-starts PG 18.7, FastAPI, Vite; verifies `50,000` sales via proxy; stops Vite + FastAPI + PG | `coldBefore=True`, `Exit=0`, `stoppedAll=True` | PASS |
| `T11b` | Cold relaunch Cycle 2 (`-KeepPostgres`) | Re-starts PG 18.7 from cold state; verifies proxied data; releases app ports while keeping PG warm | `Exit=0`, `portsClean=True`, `pgKeptWarm=True` | PASS |
| `T12` | Log sanitization & zero proxy errors | Audits `logs/launcher.log`, `logs/backend.*`, `logs/frontend.*` | `secretLeaked=False`, `frontendProxyEconnRefused=False` | PASS |
| `E2E-BAT` | True cold-start `start.bat` + real browser QA | Stopped PG → `start.bat` → Chromium `http://localhost:5173` (`24M`, `TR`, `/forecasting`, `/system-health`) | PG auto-started, FastAPI `2.3s`, Vite+proxy `3.1s`; `50,000` sales, `₺104.92M`, `0` console/HTTP/`ECONNREFUSED` errors | PASS |
