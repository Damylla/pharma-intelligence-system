# Architecture Decision Records (ADRs)

## Pharma Intelligence System

This document records significant technical and architectural decisions made during the continuation and completion of the Pharma Intelligence System (Phases 05–12), preserving full alignment with the BMB 309 relational database architecture established in Phases 01–04.

---

## ADR-001: Application Stack Evolution (FastAPI + React/TypeScript over Streamlit)

- **Date:** 2026-12-08
- **Status:** Approved & Adopted (2026-12-08)
- **Context:**
  - Early planning documents (`README.md`, `docs/project_scope.md`, `docs/methodology.md`) originally proposed Streamlit + Plotly.
  - At the end of Phase 04, `app.py` was an empty 0-byte file and `pages/` contained only `.gitkeep`, meaning no UI implementation existed yet.
  - Project requirements prioritize a refined, commercial-grade Apple-inspired user experience with light/dark modes, responsive layouts, accessible keyboard navigation, strict API boundaries, and least-privilege PostgreSQL connection pools.
- **Decision:**
  - Build the frontend with **React + TypeScript + Vite + Tailwind CSS + Lucide Icons + Recharts** (`frontend/`).
  - Build the backend API layer with **FastAPI + Pydantic v2 + SQLAlchemy 2.x** (`backend/`), connecting directly to the existing PostgreSQL 18.7 schema (`pharma_intelligence`).
  - Retain PostgreSQL as the central source of truth: all core financial, inventory, risk, supplier, and analytical metrics are computed through parameterized SQL queries, views, and PL/pgSQL functions rather than replacing SQL with Python-only calculations.
- **Consequences:**
  - Clear separation of concerns between presentation (`frontend/`), REST API (`backend/`), data engineering & analytics (`src/`), and relational database (`database/`).
  - Enables dedicated least-privilege database engines (`pharma_app_user` for operational API endpoints, `pharma_analyst_user` for read-only SQL Analytics Lab).
  - Historical Phase 01–04 documents remain preserved; this architectural evolution is transparently documented in the README and BMB 309 academic report.

---

## ADR-002: Python 3.14.3 and Node.js 24.14.0 Runtime Compatibility

- **Date:** 2026-12-08
- **Status:** Verified
- **Context:**
  - Local environment runs **Python 3.14.3** (`.venv`), **PostgreSQL 18.7**, and **Node.js v24.14.0 / npm 11.9.0**.
  - Existing virtual environment contains `SQLAlchemy 2.1.10`, `psycopg2-binary 2.9.13`, `pandas 3.1.2`, `numpy 2.5.5`, `pytest 9.2.0`, `starlette 1.10.0`, `uvicorn 0.56.0`.
- **Decision:**
  - Verify prebuilt `cp314` Windows wheels via `pip install --dry-run` before installing `fastapi`, `pydantic`, `httpx`, `scikit-learn`, `scipy`, and `statsmodels`.
  - Pin verified versions in `requirements.txt` after installation so clean installs remain reproducible.

---

## ADR-003: Least-Privilege PostgreSQL Roles and Non-Superuser `SECURITY DEFINER` Ownership

- **Date:** 2026-12-08
- **Status:** Approved (2026-12-08) — Implementation in Progress
- **Context:**
  - Phase 04 established `pharma_app` (`NOLOGIN`) and `pharma_analyst` (`NOLOGIN`), and marked `register_purchase` and `register_sale` as `SECURITY DEFINER` with `search_path = pg_catalog, public, pg_temp`.
  - However, both functions are currently owned by the `postgres` superuser, and `.env` currently connects as `postgres`.
  - Routine application execution must not use the `postgres` superuser, and `SECURITY DEFINER` functions should not execute with superuser privileges.
- **Decision:**
  - Create a dedicated non-superuser `NOLOGIN` role `pharma_tx_owner` granted only the exact table/sequence privileges needed by `register_purchase`, `register_sale`, and audited master-data CRUD functions (`create_product`, `update_product`, `delete_unused_product`, `create_category`, `create_manufacturer`, `create_supplier`).
  - Transfer ownership of all `SECURITY DEFINER` functions from `postgres` to `pharma_tx_owner` while keeping `SET search_path TO pg_catalog, public, pg_temp` (explicitly placing `pg_temp` last per PostgreSQL security guidelines).
  - Create dedicated non-superuser `LOGIN` roles:
    - `pharma_app_user` (member of `pharma_app`) for the FastAPI application runtime.
    - `pharma_analyst_user` (member of `pharma_analyst`) for the read-only SQL Analytics Lab.
  - Keep `postgres` exclusively for administrative DDL initialization, bulk data loading, and isolated schema testing.
  - Store local development credentials exclusively in gitignored `.env`, documenting required variable names in `.env.example` without secrets.
- **Consequences:**
  - `pharma_app` retains zero direct `INSERT/UPDATE/DELETE` privileges on any table; all mutations pass through audited PL/pgSQL functions and triggers.
  - `pharma_analyst_user` enforces read-only SQL Lab execution at the database privilege level (defense in depth).

---

## ADR-004: Chronological Synthetic Data Replay Through Real Database Transaction Functions

- **Date:** 2026-12-08
- **Status:** Adopted
- **Context:**
  - Phase 05 requires 1,000 products, 15 categories, 30 manufacturers, 10 suppliers, and exactly 50,000 successful sales over 24 months (`2024-12-01` to `2026-11-30`, `Europe/Istanbul`, `seed=42`).
  - `register_sale` reads the current `products.selling_price` and `products.is_active` at execution time and enforces FEFO, expiry, chronology, stock availability, and `stock_movements` via database triggers.
  - Bypassing triggers or bulk-copying raw `sale_items` would violate the requirement not to bypass database integrity mechanisms.
- **Decision:**
  - Generate deterministic chronological event streams (`PURCHASE`, `PRICE_UPDATE`, `PRODUCT_STATUS`, `SALE`) in Python (`src/synthetic/demand.py` and `src/synthetic/simulator.py`), strictly separating simulation-only features (`base_unit_cost`, `target_margin`, `popularity`, `preferred_supplier_id`) from database table columns.
  - Load master tables (`categories`, `manufacturers`, `suppliers`, `products`) with explicit mapping from synthetic IDs to PostgreSQL `IDENTITY` keys.
  - Replay all purchases, periodic price adjustments, product deactivations, and all 50,000 sales in strict chronological order using PostgreSQL's own `register_purchase(...)`, `register_sale(...)`, and `UPDATE products` in batched atomic transactions with progress reporting and idempotency guards.
- **Consequences:**
  - Every single one of the 50,000 sales is validated by PostgreSQL triggers, FEFO allocation, and stock movement integrity rules.
  - Historical `sale_items.unit_price` and `sale_items.unit_cost` genuinely differ from final `products.selling_price` and later batch costs, demonstrating BR-020 and BR-041 authentically.

---

## ADR-005: Explicit Dual-Date Temporal Model (Simulation Reference Date vs. Live Date)

- **Date:** 2026-12-08
- **Status:** Adopted
- **Context:**
  - The synthetic operational dataset covers `2024-12-01` through `2026-11-30` (`REFERENCE_DATE = 2026-11-30`), whereas live system time is later (`2026-12-08` and onward).
  - Existing Phase 04 views (`vw_inventory_details`, `vw_product_stock`) evaluate expiry against `CURRENT_TIMESTAMP AT TIME ZONE 'Europe/Istanbul'`, while `get_available_stock(p_product_id, p_reference_date)` already accepts an explicit reference date parameter.
- **Decision:**
  - Preserve all five Phase 04 views without breaking changes.
  - Expose an explicit, user-visible **Reference Date Mode** across the API and UI:
    - `simulation` (`2026-11-30`): Default for historical analytics, ABC/XYZ, demand forecasting, and reproducible synthetic inventory-risk snapshots.
    - `live` (`CURRENT_DATE` in `Europe/Istanbul`): Used for live Transaction Center operations and live operational expiry monitoring.
  - Display the active reference date clearly on all analytics and risk screens so KPI labels and date ranges remain strictly temporally consistent.


---

## ADR-006: Visual Identity Update — Apple macOS Pro Graphite Healthcare Intelligence System

- **Date:** 2026-12-08
- **Status:** Adopted (Supersedes Initial Green-Dominant Palette)
- **Context:**
  - User provided a primary visual direction update inspired by an Apple macOS Pro-style graphite healthcare intelligence interface, emphasizing refined obsidian/graphite surfaces, compact-yet-readable typography, dual-layer navigation (icon rail + expandable contextual sidebar), subtle hairline borders, controlled top-edge lighting, and periwinkle/glacier-blue data visualizations.
  - The interface must remain original (zero copied reference branding or patient-clinical features), slightly more spacious and intuitive for non-technical pharmacy owners, and strictly grounded in actual PostgreSQL data (no fabricated AI insights).
- **Decision:**
  - Adopt **Dark Mode as the default signature experience** using Obsidian (`#141416`), Graphite (`#1C1C1E`), Titanium (`#2C2C2E`), Periwinkle (`#687CF5`), Glacier Blue (`#43BCE8`), and Silver White (`#F5F5F7`), paired with an equally polished, spacious Apple-inspired Light Mode (`#F5F5F7` canvas, `#FFFFFF` cards, calibrated accessible periwinkle `#4F63DF` and glacier `#1895C4`).
  - Implement a **dual-layer navigation shell**: a compact 56px icon navigation rail for workspace switching paired with an expandable 228px contextual sidebar, refined breadcrumbs in the translucent top header bar, and a responsive mobile drawer.
  - Standardize Recharts visualizations around periwinkle and glacier-blue series with subtle vertical gradient fills and crisp dark/light floating tooltips.
  - Include a visually distinctive **Business Intelligence Insights** panel powered 100% by deterministic PostgreSQL queries and rule-based financial/inventory diagnostics (never misrepresenting deterministic analytics as generative AI).
- **Consequences:**
  - Stronger visual distinction, cohesive pro-grade hierarchy, lower visual fatigue in long analytical sessions, and seamless toggling between signature Dark Mode and crisp Light Mode.

---

## ADR-007: Centralized Bilingual EN/TR Localization, Apple Minimalist Refinement & Leak-Free Interval Calibration

- **Date:** 2026-12-08
- **Status:** Adopted
- **Context:**
  - The Pharma Intelligence System serves both an international Junior Data Scientist portfolio audience (English default) and Turkish pharmacy owners / BMB 309 academic reviewers (Turkish UI).
  - Independent acceptance auditing identified three opportunities for final release refinement:
    1. Replacing verbose technical/academic text, business-rule codes (`BR-020`, `BR-044`, `ADR-003`), and framework/function names on everyday owner screens with calm, minimalist Apple-style disclosure patterns (`InfoDisclosure`, `InfoTooltip`) while preserving full technical transparency inside SQL Analytics Lab and System Health.
    2. Eliminating test-set leakage in empirical 80% forecasting prediction intervals: backtest intervals on the untouched Test window (`2026-09-01`–`2026-11-30`) must be calibrated strictly on Validation residuals (`2026-06-01`–`2026-08-31`), reporting honest out-of-sample test interval coverage.
    3. Ensuring `EXPLAIN (ANALYZE, BUFFERS)` benchmarks dynamically query populated `IDENTITY` keys (`rows_returned > 0`) rather than hardcoded IDs offset by earlier rolled-back SQL test sequences.
- **Decision:**
  - Introduce a centralized, strongly typed TypeScript localization layer (`frontend/src/i18n/translations.ts` and `frontend/src/i18n/formatters.ts`) exposed through `AppContext` (`language`, `setLanguage`, `t`), persisted in `localStorage` (`pharma-lang`), defaulting to English (`en`), with a compact `EN | TR` segmented control in the top navigation bar.
  - Keep all source code, SQL queries, database identifiers, API schemas, and developer documentation in English; localize all user-facing UI labels, category names, statuses, weekdays, ABC/XYZ stocking policies, forecasting model labels, system quality check descriptions, SQL Lab explanatory metadata, and locale-aware currency/number/percentage/date formatting (`en-US` vs `tr-TR`).
  - Attach structured `metrics` payloads to `/api/overview` Business Intelligence Insights so the frontend renders concise, naturally localized findings in both English and Turkish without mixing languages.
  - Calibrate Test-window 80% prediction intervals strictly from Validation residuals in `src/analytics/forecasting.py`, returning `test_interval_80_coverage_pct` in response metadata, and reserve combined out-of-sample (`Validation + Test`) residuals solely for forward post-`2026-11-30` projections.
- **Consequences:**
  - Instant, zero-reload switching between polished English and natural Turkish across all 11 modules with cleaner visual density and zero horizontal overflow on desktop/mobile.
  - Strictly leak-free out-of-sample uncertainty evaluation and non-empty query performance benchmarks.

---

## ADR-008: Production Windows Startup Orchestration, Lazy Analytics Imports, Strict Vite Port/Proxy & Lifecycle Governance

- **Date:** 2026-12-09
- **Status:** Adopted
- **Context:**
  - Manual Windows startup testing from a cold machine state exposed two compounding failures: (1) PostgreSQL `10061` connection refused on `localhost:5432`, and (2) Vite opening on `127.0.0.1:5173` while FastAPI was unreachable on `127.0.0.1:8000`, producing repeated proxy `ECONNREFUSED` errors.
  - Forensic investigation identified six verified root causes:
    1. **RC-1 (User-Managed PostgreSQL 18.7 Cluster):** Local PostgreSQL 18.7 runs as a user-managed cluster (`C:\Program Files\PostgreSQL\18\bin`, `%USERPROFILE%\PostgreSQL\pharma-data`) rather than an auto-started Windows Service; the previous `start.ps1` only checked TCP connectivity and never started PostgreSQL.
    2. **RC-2 (Slow Eager Analytics Imports Blocking Uvicorn Bind):** `backend/routers/analytics.py` eagerly imported `src/analytics/forecasting.py` (`scikit-learn`, `scipy`, `pandas`, `numpy`) at FastAPI module import time, causing a measured **`24.83s`** cold startup delay before Uvicorn bound `127.0.0.1:8000`. The legacy launcher started Vite immediately in parallel, timed out after `15s`, ignored the failure warning, and opened the browser anyway.
    3. **RC-3 (Duplicate Vite CLI Arguments & Silent Port Drift):** `frontend/package.json` passed `--port 5173` while `start.ps1` appended `-- --host 127.0.0.1 --port 5173`, and `frontend/vite.config.ts` omitted `strictPort: true` and configurable proxy targets.
    4. **RC-4 (Opaque Failures & Shallow Health Probes):** Separate unlogged console windows hid crashes, `/api/ping` did not verify live PostgreSQL connectivity, and no premature-exit detection existed.
    5. **RC-5 (Process Governance & Windows `.venv` Launcher Stub Orphans):** No duplicate instance detection, port conflict reporting, partial-startup rollback, or external PostgreSQL preservation existed. Additionally, on Windows Python 3.14, `.venv\Scripts\python.exe` (`venvlauncher.exe`) spawns a child `python.exe` process running Uvicorn; terminating only the parent stub PID orphaned the listener on port `8000`.
    6. **RC-6 (`start.bat` Double-Click Ergonomics):** Missing `-NoProfile`, missing exit-code propagation, and immediate window closure on errors when double-clicked from Windows Explorer.
- **Decision:**
  - **Lazy Analytics Imports (`backend/routers/analytics.py`):** Defer `compute_abc_xyz` and `run_demand_forecast` imports into their respective route handlers, reducing FastAPI startup from **`24.83s` down to `2.3s–3.2s`** (`~8x` faster) while preserving identical runtime behavior.
  - **Live DB-Backed Readiness Endpoint (`backend/main.py`):** Add `GET /api/ready` executing a live `pharma_app_user` connectivity check (`200 ready` or `503 not_ready`, zero credentials exposed), keeping `/api/ping` backwards-compatible.
  - **Strict Vite Config (`frontend/package.json`, `frontend/vite.config.ts`):** Remove duplicate `--port` flag from `package.json`, bind `host: "127.0.0.1"`, enforce `strictPort: true`, and support `VITE_API_TARGET` for proxy routing.
  - **5-Stage PowerShell 5.1 Orchestrator (`start.ps1`, `start.bat`, `launcher.config.json`):**
    1. Script-relative paths (working-directory independent, space/non-ASCII safe), layered configuration (`CLI > Env > .env > launcher.config.json`), and centralized secret scrubbing (`Protect-SanitizedText`) across console output and `logs/*.log`.
    2. Automatic discovery and safe startup of the existing PostgreSQL 18 cluster via `pg_ctl.exe start -l logs\postgres.log` (never running `initdb`, never mutating data/credentials, never killing unrelated PostgreSQL instances), followed by `pg_isready` and `pharma_app_user` DB verification.
    3. Strict sequential startup gate: PostgreSQL verified → FastAPI launched directly via `.venv\Scripts\python.exe` & verified via `/api/ready` → Vite launched directly via `node.exe` + `vite.js --strictPort` & verified via BOTH frontend HTTP and proxied `/api/ready` → browser opened last.
    4. Full process/instance governance: healthy duplicate instance reuse, port conflict diagnostics without killing unrelated processes, descendant + bound TCP listener PID tracking (`.runtime/launcher-state.json`) to eliminate Windows `.venv` stub orphans, automatic partial-startup rollback, graceful shutdown, and external PostgreSQL session preservation.
    5. Built-in `-Diagnostics`, `-SmokeTest`, `-NoBrowser`, and `-KeepPostgres` modes, plus `start.bat` Explorer double-click error pause and exit-code preservation.
- **Consequences:**
  - Double-clicking `start.bat` from a cold Windows state (PostgreSQL stopped) reliably starts PostgreSQL 18.7, FastAPI (`~2.3–3.2s`), and Vite + verified API proxy (`~3–4s`), opening a live database-backed UI with zero manual commands and zero `ECONNREFUSED` proxy errors.
  - Permanently covered by a 14-case Windows PowerShell 5.1 regression suite (`tests/test_launcher_ps51.ps1`).
