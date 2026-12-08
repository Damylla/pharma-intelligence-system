# Pharma Intelligence System

### Database-Driven Pharmacy Inventory, Sales Analytics, FEFO Operations & Decision Support Platform

![Status](https://img.shields.io/badge/Status-Completed-26785B)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-18.7-336791)
![FastAPI](https://img.shields.io/badge/FastAPI-0.165-009688)
![React](https://img.shields.io/badge/React-18.3_TypeScript-687CF5)
![Pytest](https://img.shields.io/badge/Tests-26_Passed-3CC88C)

---

## 1. Project Overview

**Pharma Intelligence System** is a full-stack, PostgreSQL-centered pharmacy decision support platform built both as a **BMB 309 — Database Management** university group project and as a production-conscious **Junior Data Scientist** portfolio application.

Rather than relying on in-memory spreadsheet logic, **PostgreSQL 18.7** serves as the authoritative transactional and analytical core: enforcing 3NF normalization, 84 integrity constraints, 31 indexes, 9 automated triggers, atomic multi-product **First Expiry, First Out (FEFO)** inventory allocation, historical selling-price and acquisition-cost preservation, concurrency row locking (`FOR UPDATE`), and least-privilege non-superuser access control.

---

## 2. Application Showcase (Verified Real-Browser Screenshots)

| Executive Overview (Signature macOS Pro Dark Mode — EN) | Executive Overview (Apple Light Mode — EN) |
|---|---|
| ![Executive Overview Dark](docs/evidence/screenshots/01_executive_overview_dark.png) | ![Executive Overview Light](docs/evidence/screenshots/02_executive_overview_light.png) |

| Executive Overview — Turkish Dark Mode (`TR`) | Executive Overview — Turkish Light Mode (`TR`) |
|---|---|
| ![Executive Overview Dark TR](docs/evidence/screenshots/01b_executive_overview_dark_tr.png) | ![Executive Overview Light TR](docs/evidence/screenshots/02b_executive_overview_light_tr.png) |

| Demand Forecasting (Leak-Free Backtest & 80% Interval) | SQL Analytics Lab (Curated Read-Only `pharma_analyst_user` + `EXPLAIN ANALYZE`) |
|---|---|
| ![Demand Forecasting](docs/evidence/screenshots/10_demand_forecasting.png) | ![SQL Analytics Lab](docs/evidence/screenshots/12_sql_analytics_lab.png) |

| Inventory Management — 0px-Overflow Catalog (`EN`) | System Health & Least-Privilege Audit (`TR`) |
|---|---|
| ![Inventory Management](docs/evidence/screenshots/04_inventory_management.png) | ![System Health TR](docs/evidence/screenshots/13b_system_health_tr.png) |

---

## 3. System Architecture

```mermaid
flowchart LR
    UI["React 18 + TypeScript + Vite<br/>Tailwind CSS · Recharts · Lucide<br/>(11 Modules · EN/TR · Dark & Light)"]
    API["FastAPI REST API<br/>Pydantic v2 · SQLAlchemy 2.1<br/>Parameterized Queries"]
    AN["Analytics & Forecasting Engine<br/>ABC/XYZ · Chronological Ridge / HGBR<br/>Pandas · NumPy · Scikit-learn"]
    APP_ROLE[("pharma_app_user<br/>(Non-Superuser · Audited Functions Only)")]
    ANA_ROLE[("pharma_analyst_user<br/>(Strictly READ ONLY)")]
    PG[("PostgreSQL 18.7 — pharma_intelligence<br/>10 Tables · 84 Constraints · 31 Indexes<br/>5 Views · 16 Functions · 9 Triggers")]

    UI -->|"/api/* JSON"| API
    API --> AN
    API -->|"Operational & CRUD"| APP_ROLE
    API -->|"SQL Analytics Lab"| ANA_ROLE
    AN -->|"SQL Aggregates"| APP_ROLE
    APP_ROLE --> PG
    ANA_ROLE --> PG
```

> **Architectural & UX Evolution (ADR-001, ADR-006 & ADR-007):** Early Phase 01–02 planning documents referenced Streamlit (`app.py` remained empty). Prior to UI implementation, the frontend and service layer were upgraded to **React + TypeScript + Vite + Tailwind CSS + Recharts + FastAPI** with a centralized bilingual **EN / TR** localization layer (English default for international portfolio review, one-click Turkish switcher with `tr-TR` locale formatting and `localStorage` persistence), Apple macOS Pro minimalist design, responsive dark/light accessibility, clean REST contracts, and strict database role isolation while keeping PostgreSQL 18.7 as the central source of truth. Full details are recorded in [docs/architecture_decisions.md](docs/architecture_decisions.md).

---

## 4. Functional Modules (11 Coherent Workspaces)

1. **Executive Overview:** Real-time revenue, historical gross profit & margin, transactions, average basket, previous-period deltas, daily/monthly dual-series trajectory, category health table, low-stock alerts, and deterministic **Database-Backed Business Intelligence Insights**.
2. **Sales Intelligence:** Multi-granularity temporal trends, weekday shopping rhythm, monthly seasonality, top-100 product & category rankings, basket size distribution, and market-basket category co-purchase associations.
3. **Inventory Management:** Searchable 1,000-SKU catalog distinguishing **physical stock** vs **sale-eligible (FEFO) stock**, historical cost valuation, click-to-inspect **FEFO Batch Modal**, and audited product/category/manufacturer/supplier CRUD (`manage_create_product`, `manage_update_product`, `manage_delete_product`).
4. **Profitability Analytics:** Strictly calculated from preserved historical `sale_items.unit_price` and `sale_items.unit_cost` snapshots (BR-020 / BR-041), proving historical prices remain unaffected by subsequent catalog price updates.
5. **Expiry & Stock Risk:** Clearly separates **Expired**, **Near-Expiry** (configurable `30d`/`60d`/`90d`), **Low Stock**, **Out of Stock**, **Inactive**, and **Slow-Moving** inventory with TRY financial exposure and explicit **Simulation Reference Date (`2026-11-30`) vs Live Date** distinction.
6. **Supplier Intelligence:** Procurement spend, order volume, supplier diversification (Herfindahl-Hirschman Index `HHI`), monthly outflow, and **apples-to-apples historical unit cost comparisons on identical SKUs** (BR-044) — strictly grounded in existing schema attributes without fabricating delivery/reliability metrics.
7. **ABC & XYZ Analysis:** Interactive 9-cell (`AX`–`CZ`) portfolio segmentation combining cumulative value share (configurable Revenue / Purchase Spend + thresholds) with monthly demand Coefficient of Variation (`CV`).
8. **Demand Forecasting:** Leakage-free chronological **Train (18M) / Validation (3M) / Test (3M)** evaluation benchmarking Naive & 7-Day Seasonal Naive baselines against Seasonal Ridge, Autoregressive Ridge, and Gradient Boosted Trees using MAE, RMSE, and WAPE, with empirical 80% uncertainty bands.
9. **Transaction Center:** Validated multi-product **FEFO Sale** (`register_sale`) with live read-only **FEFO Batch Allocation Preview**, multi-product **Supplier Purchase** (`register_purchase`), and immutable recent sales/purchases/stock-movement audit trail.
10. **SQL Analytics Lab:** 11 curated, syntax-highlighted read-only BMB 309 queries (`Q01`–`Q11`) covering `INNER JOIN`, `LEFT JOIN`, `GROUP BY`, `HAVING`, `CASE`, subqueries, CTEs, window functions (`LAG`, `DENSE_RANK`, `SUM OVER`), views, triggers, system catalogs, and live `EXPLAIN (ANALYZE, BUFFERS)`. Arbitrary user SQL is strictly prohibited.
11. **System Health:** Live PostgreSQL telemetry, non-superuser role proof (`pharma_app_user`, `pharma_analyst_user`, `pharma_tx_owner`), schema object catalog (`10` tables, `5` views, `84` constraints, `31` indexes, `9` triggers), and automated 11-check integrity & stock reconciliation audit (`0` violations).

---

## 5. Technology Stack

| Layer | Technologies (Verified Local Versions) |
|---|---|
| **Relational Database** | PostgreSQL `18.7` (C locale, UTF-8, `Europe/Istanbul`), PL/pgSQL, `psycopg2-binary 2.9.13` |
| **Backend API** | Python `3.14.3`, FastAPI `0.165.2`, Pydantic `2.14.4`, SQLAlchemy `2.1.10`, Uvicorn `0.56.0` |
| **Frontend UI** | React `18.3.1`, TypeScript `5.7.2`, Vite `6.4.6`, Tailwind CSS `3.4.17`, Recharts `2.15`, Lucide Icons, Radix UI |
| **Data Science & ML** | Pandas `3.1.2`, NumPy `2.5.5`, Scikit-learn `1.9.1`, SciPy `1.18.1`, Matplotlib `3.11.2`, Faker `40.69.0` |
| **Testing & QA** | Pytest `9.2.0`, `httpx 0.29.0`, Isolated PostgreSQL Test Schemas, Real-Browser Visual QA |

---

## 6. Project Structure

```text
pharma-intelligence-system/
├── backend/                     # FastAPI REST API (10 modular routers, Pydantic schemas, safe error translation)
├── frontend/                    # React + TypeScript + Vite + Tailwind CSS macOS Pro application (11 pages)
├── database/                    # PostgreSQL DDL, constraints, indexes, functions, triggers, views, RBAC
│   ├── schema.sql               # 10 normalized 3NF relational tables
│   ├── constraints.sql          # Additional CHECK, composite FK, partial unique index
│   ├── indexes.sql              # 13 manual B-tree and partial analytical/FEFO indexes
│   ├── functions.sql            # get_physical_stock, get_available_stock, get_inventory_value
│   ├── triggers.sql             # Automatic inventory, FEFO validation & historical immutability triggers
│   ├── transactions.sql         # Atomic register_purchase() and FEFO register_sale()
│   ├── views.sql                # 5 core analytical & reconciliation views
│   ├── integrity.sql            # Cross-table stock movement validation trigger
│   ├── security.sql             # Base NOLOGIN roles (pharma_app, pharma_analyst) & initial grants
│   ├── security_hardening.sql   # ADR-003 non-superuser pharma_tx_owner, audited CRUD & login roles
│   ├── validation.sql           # 13 automated database integrity & quality checks
│   └── queries/                 # 11 curated BMB 309 analytical SQL scripts (01_*.sql .. 11_*.sql)
├── src/
│   ├── database.py              # 3-tier SQLAlchemy pool manager (admin, pharma_app_user, pharma_analyst_user)
│   ├── setup_roles.py           # Idempotent least-privilege role & .env initializer (no hardcoded passwords)
│   ├── synthetic/               # Phase 05 config, master_data, demand, chronological simulator, validation & loader
│   └── analytics/               # ABC/XYZ engine, chronological demand forecasting, EDA & EXPLAIN benchmarks
├── tests/                       # 26 Pytest tests + 5 SQL integration scripts + 14-case PS 5.1 launcher regression suite
├── notebooks/                   # Reproducible Jupyter notebook (01_eda_and_analytics.ipynb)
├── docs/                        # Requirements, ER diagram (PNG+MD), ADRs, test plan, evidence charts & screenshots
├── report/                      # Complete Turkish BMB 309 Academic Report (Markdown + print-ready HTML)
├── presentation/                # Turkish Academic Presentation (script + interactive HTML slide deck)
├── start.bat / start.ps1        # Production Windows 5-stage launcher (auto PostgreSQL 18 + FastAPI + Vite + diagnostics)
├── launcher.config.json         # Portable launcher defaults (PostgreSQL paths, ports, timeouts, lifecycle policy)
├── .env.example                 # Safe environment variable template (no real credentials)
└── requirements.txt             # Exact pinned Python 3.14.3 dependencies
```

---

## 7. Quick Start (Zero-Setup Windows Launch)

Double-click **`start.bat`** in Windows Explorer or run **`.\start.ps1`** in Windows PowerShell 5.1 — **no manual PostgreSQL startup, virtual-environment activation, or separate terminals required**:

```powershell
# Standard launch (auto-starts existing PostgreSQL 18 cluster if stopped, verifies DB + FastAPI + Vite proxy, opens browser)
.\start.ps1

# Or double-click / Command Prompt
start.bat

# Read-only environment & connectivity diagnostics (checks .env, .venv, Node, Vite, PostgreSQL, ports, app-role DB login)
.\start.ps1 -Diagnostics

# Automated end-to-end startup + proxied /api/overview verification + clean shutdown (CI / smoke test)
.\start.ps1 -SmokeTest -NoBrowser

# Keep launcher-started PostgreSQL running after exiting the app
.\start.ps1 -KeepPostgres
```

- **Web Application:** `http://localhost:5173`
- **Live Readiness Probe:** `http://127.0.0.1:8000/api/ready` (verifies live `pharma_app_user` PostgreSQL connectivity)
- **Interactive OpenAPI Docs:** `http://127.0.0.1:8000/docs`
- **Sanitized Runtime Logs:** `logs/launcher.log`, `logs/backend.{stdout,stderr}.log`, `logs/frontend.{stdout,stderr}.log`, `logs/postgres.log` (git-ignored; passwords scrubbed automatically)
- **Portable Configuration:** Local defaults (`C:\Program Files\PostgreSQL\18\bin`, `%USERPROFILE%\PostgreSQL\pharma-data`, ports, timeouts) live in [launcher.config.json](launcher.config.json) and can be overridden via environment variables or CLI flags (`-PgBinDir`, `-PgDataDir`, `-BackendPort`, `-FrontendPort`).
- Press **`ENTER`** (or `Ctrl+C`) in the launcher window to stop managed services cleanly. If PostgreSQL was already running externally before launch, the launcher preserves it on exit.

---

## 8. Clean Installation & Reproducibility Guide

### Step 1: Python & Node Prerequisites
- PostgreSQL `18.x` (initialized with UTF-8 encoding and C locale on Windows)
- Python `3.14.x` and Node.js `20+` (verified on `Python 3.14.3` and `Node v24.14.0`)

```powershell
# 1. Create and activate Python virtual environment
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt

# 2. Install frontend packages
npm --prefix frontend install
```

### Step 2: Configure Environment Variables (`.env`)
Copy `.env.example` to `.env` and set your local PostgreSQL administrator credentials (`DB_HOST`, `DB_PORT`, `DB_NAME=pharma_intelligence`, `DB_USER=postgres`, `DB_PASSWORD`). **Never commit `.env`.**

### Step 3: Initialize PostgreSQL Schema (Exact SQL Execution Order)
Create the database `pharma_intelligence` in PostgreSQL, then execute the SQL scripts in **this exact order**:

1. `database/schema.sql`
2. `database/constraints.sql`
3. `database/indexes.sql`
4. `database/functions.sql`
5. `database/triggers.sql`
6. `database/transactions.sql`
7. `database/views.sql`
8. `database/integrity.sql`
9. `database/security.sql`
10. Apply least-privilege security hardening & generate local non-superuser credentials:
    ```powershell
    .\.venv\Scripts\python.exe -m src.setup_roles
    ```
    This executes `database/security_hardening.sql`, transfers all `SECURITY DEFINER` function ownership to non-superuser `pharma_tx_owner`, creates `pharma_app_user` and `pharma_analyst_user` with random local passwords, and saves them exclusively to git-ignored `.env`.

### Step 4: Generate & Chronologically Load the Synthetic Dataset (50,000 Sales)
```powershell
# Generate deterministic 24-month CSV artifacts (Seed 42, 2024-12-01..2026-11-30)
.\.venv\Scripts\python.exe -m src.synthetic.simulator

# Replay chronologically through PostgreSQL register_purchase() and register_sale()
# (Guarded against duplicate execution; never silently deletes existing records)
.\.venv\Scripts\python.exe -m src.synthetic.loader --batch-size 500

# Read-only verification without modifying data
.\.venv\Scripts\python.exe -m src.synthetic.loader --verify-only
```

### Step 5: Manual Launch Commands (Alternative to `start.bat`)
```powershell
# Terminal 1 — FastAPI Backend
.\.venv\Scripts\python.exe -m uvicorn backend.main:app --host 127.0.0.1 --port 8000

# Terminal 2 — React / Vite Frontend
npm --prefix frontend run dev -- --host 127.0.0.1 --port 5173
```

---

## 9. Verification, Benchmarks & Testing

```powershell
# Run full automated Pytest suite (26 tests; mutating tests run in isolated temp schemas)
.\.venv\Scripts\python.exe -m pytest -v --tb=short

# Run Windows PowerShell 5.1 launcher & lifecycle regression suite (14 tests including cold PG start/stop/relaunch)
powershell -NoProfile -ExecutionPolicy Bypass -File .\tests\test_launcher_ps51.ps1 -IncludeColdPostgresTest

# Run EXPLAIN (ANALYZE, BUFFERS) indexed vs. sequential-scan benchmarks
.\.venv\Scripts\python.exe -m src.analytics.generate_sql_and_benchmarks

# Regenerate EDA charts, ER diagram PNG, and Jupyter notebook
.\.venv\Scripts\python.exe -m src.analytics.eda

# Verify frontend TypeScript & production build
npm --prefix frontend run build
```

**Verified Results (2026-12-09):**
- **Dataset Loaded:** `1,000` products, `15` categories, `30` manufacturers, `10` suppliers, `1,535` purchases, `3,643` batches, `50,000` sales, `104,215` sale items, `107,858` stock movements (`₺104,920,606.76` revenue, `₺67,502,127.12` historical COGS, `₺37,418,479.64` gross profit, `0` integrity violations).
- **Automated Tests:** `26/26` Pytest passing (`19.20s`) + `5/5` SQL integration scripts passing + `14/14` Windows PowerShell 5.1 launcher regression tests passing + `npm --prefix frontend run build` (`0` errors, `2,085` modules).
- **Real-Browser Bilingual & Cold-Start QA:** Verified across all 11 modules in **English & Turkish**, **Dark & Light**, and **Desktop (`1440×900`) & Mobile (`390×844`)**, plus full end-to-end **cold-start `start.bat` browser acceptance** (PostgreSQL initially stopped → auto-started PostgreSQL 18.7 → FastAPI ready in `2.3s` → Vite + proxied `/api/ready` ready in `3.1s` → live `50,000` sales, `/forecasting`, and `/system-health` verified with `0` console errors, `0` failed HTTP requests, and `0` `ECONNREFUSED` entries in `logs/frontend.stderr.log`). `26` screenshots archived in [docs/evidence/screenshots/](docs/evidence/screenshots/).
- **Windows Startup & Lifecycle Redesign (ADR-008):** Lazy-importing ML analytics reduced FastAPI startup from `24.83s` to `2.3s–3.2s`; strict staged readiness, descendant/listener PID cleanup, partial-startup rollback, duplicate-instance reuse, port-conflict diagnostics, and secret log sanitization all passed across `14/14` automated PS 5.1 tests.
- **Query Performance (All Non-Empty `EXPLAIN (ANALYZE, BUFFERS)`):** FEFO hot-path batch lookup (`product_id=282`, `2` rows) improved **`7.29x`** (`0.136 ms` indexed vs `0.991 ms` seq-scan); single-product sales history (`50` rows) improved **`4.18x`** (`4.686 ms` vs `19.589 ms`); full 24-month 6-table scan (`B5`, `104,215` sale items) honestly confirmed PostgreSQL's optimizer chooses sequential + hash aggregation (`464.18 ms`). Full plans in [docs/evidence/performance_benchmarks.md](docs/evidence/performance_benchmarks.md).
- **Forecasting (Untouched Sep–Nov 2026 Test Set):** `Seasonal Ridge` achieved `14.12%` Test WAPE (`MAE 27.55` units) vs `17.26%` 7-Day Seasonal Naive and `28.93%` Naive Last-Day; leak-free Validation-calibrated 80% empirical prediction intervals achieved **`71.4%`** out-of-sample test coverage.

---

## 10. Security Architecture

- **Zero Superuser Runtime Usage:** Routine API endpoints connect as non-superuser `pharma_app_user` (`pharma_app`); the SQL Analytics Lab connects as strictly read-only `pharma_analyst_user` (`pharma_analyst`) inside `SET TRANSACTION READ ONLY`.
- **Audited `SECURITY DEFINER` Boundary:** All 8 mutation functions (`register_purchase`, `register_sale`, and master-data CRUD functions) are owned by non-superuser `pharma_tx_owner` with `SET search_path TO pg_catalog, public, pg_temp`. Neither application role holds direct `INSERT/UPDATE/DELETE` privileges on any table.
- **Zero Unrestricted SQL Execution:** SQL Analytics Lab executes only predefined query IDs from an audited server-side catalog.
- **Secret Hygiene:** `.env` is strictly excluded via `.gitignore` and verified untracked by automated tests.

---

## 11. Data Privacy, Academic Context & Model Limitations

- **Academic Context:** Developed for **BMB 309 — Database Management**. Complete Turkish report in [report/BMB309_Proje_Raporu.md](report/BMB309_Proje_Raporu.md) and Turkish presentation in [presentation/BMB309_Sunum.md](presentation/BMB309_Sunum.md). Transparent AI usage disclosure is documented in [docs/ai_usage.md](docs/ai_usage.md).
- **Synthetic Data Only:** All pricing, margins, seasonal patterns, and transaction records are **explicitly hypothetical synthetic modeling assumptions** (Seed 42). No real patient records, prescriptions, personal identifiers, or commercial pharmacy data were accessed or generated from real records.
- **Limitations:** Tax accounting, insurance reimbursements, discounts, product returns, clinical VEN classification, and regulated prescription dispensing are outside project scope. Strong forecasting accuracy on synthetic seasonal data validates methodological rigor (leakage-free chronological splits and baseline benchmarking) and must **not** be interpreted as verified real-world commercial or clinical accuracy.
