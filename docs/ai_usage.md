# AI Usage and Academic Integrity Disclosure

## Pharma Intelligence System (BMB 309 — Database Management)

## 1. Purpose

This document provides a transparent record of artificial intelligence (AI) tool usage across every development phase of the Pharma Intelligence System project, in compliance with university academic integrity standards.

## 2. AI Tools Used

- **ChatGPT** (Phases 01–04): Requirements planning, database schema brainstorming, documentation structuring, and SQL debugging support.
- **Google Antigravity Coding Assistant** (Phases 05–12): Synthetic data engineering, PostgreSQL least-privilege security hardening, FastAPI backend and React/TypeScript frontend implementation, analytical modeling (ABC/XYZ & forecasting), automated test suite authoring, browser QA verification, and report/presentation drafting.

## 3. Scope of Assistance

- Project roadmap planning and Architecture Decision Records (ADR-001 through ADR-007)
- Synthetic pharmacy simulation modeling (`src/synthetic/`)
- PostgreSQL least-privilege `SECURITY DEFINER` refactoring (`database/security_hardening.sql`)
- FastAPI REST endpoints (`backend/`) and React + TypeScript + Tailwind CSS UI (`frontend/`)
- Curated BMB 309 read-only SQL queries (`database/queries/`) and `EXPLAIN ANALYZE` benchmarking
- ABC/XYZ segmentation (`src/analytics/abc_xyz.py`), chronological demand forecasting (`src/analytics/forecasting.py`), and EDA visualization (`src/analytics/eda.py`)
- Isolated Pytest automated test suite (`tests/`)
- Academic report and presentation structure and Turkish technical writing assistance

## 4. Verification & Student Accountability

AI-generated outputs were **never** accepted as unverified claims. Every component was directly executed and validated in the local Windows / PostgreSQL 18.7 / Python 3.14.3 / Node.js 24.14.0 environment:

- All 10 tables, 84 constraints, 31 indexes, 5 views, 16 functions, and 9 triggers were verified live against PostgreSQL 18.7.
- All 50,000 synthetic sales transactions were replayed chronologically through real PostgreSQL `register_purchase()` and `register_sale()` functions with `0` integrity or reconciliation violations.
- All automated Pytest and SQL integration tests were executed locally and verified to pass.
- All application screenshots, `EXPLAIN (ANALYZE, BUFFERS)` query execution plans, and forecasting WAPE/MAE/RMSE figures come from actual local runs.
- All academic references were independently checked against official PostgreSQL, WHO, PubMed/PMC, Scikit-learn, and FastAPI documentation — zero references or metrics were fabricated.

## 5. Data Privacy Guarantee

No real patient records, prescription identifiers, personal identity numbers, confidential commercial pharmacy records, or database credentials (`.env`) were ever collected, generated from real records, uploaded, or committed to version control.

## 6. Phase-by-Phase AI Assistance & Verification Log

| Phase | Scope | AI Assistance | Concrete Verification Performed |
|---|---|---|---|
| Phase 01 | Project initialization & scope | Repository layout and initial documentation | Git history and folder structure verified |
| Phase 02 | Requirements, business rules & literature review | Draft requirements, rules, test plan, literature structure | Verified against BMB 309 rubric and official citations |
| Phase 03 | Relational database design & normalization | 3NF schema, ER diagram, data dictionary drafts | Verified against 1NF/2NF/3NF and `docs/er_diagram.png` |
| Phase 04 | PostgreSQL implementation & concurrency | DDL scripts, FEFO PL/pgSQL functions, triggers, RBAC | Verified via PostgreSQL 18.7, 5 SQL scripts & 8 baseline Pytest tests |
| Phase 05 | Synthetic data engineering & loading | Demand model, chronological simulator, guarded loader | Verified 50,000 sales loaded via `register_sale()`, 0/11 violations, exact financial match |
| Phase 06 | SQL analytics & benchmarking | 11 curated BMB 309 SQL files & `EXPLAIN ANALYZE` runner | Executed as `pharma_analyst_user`, real indexed vs. seq-scan timings recorded |
| Phase 07 | Security hardening & FastAPI backend | Non-superuser `pharma_tx_owner`, login roles, 10 API routers | Verified via role privilege tests and API endpoint tests |
| Phase 08 | React/TypeScript macOS Pro UI | Design system, dual-layer shell, 11 full modules | Verified via `tsc --noEmit`, `vite build`, and 2 real-browser QA passes |
| Phase 09 | Advanced analytics (ABC/XYZ & Forecasting) | Configurable ABC/XYZ & chronological leakage-free forecasting | Verified out-of-sample WAPE/MAE/RMSE and numerical ground-truth tests |
| Phase 10 | Automated QA, EN/TR localization & visual refinement | 26 isolated Pytest tests, centralized EN/TR i18n, minimalist Apple UI cleanup, leak-free interval calibration, 26 real screenshots | Verified 26/26 Pytest passing (`20.21s`), 0 browser console/HTTP errors, 0px overflow |
| Phase 11 | Turkish BMB 309 Academic Report | Structured Turkish report drafting & table/figure assembly | Verified all numbers against live DB, EDA report, and non-empty `EXPLAIN` benchmarks |
| Phase 12 | Turkish Presentation & Windows Launcher | Slide narrative, speaking notes, `start.ps1`/`start.bat`, final README | Verified end-to-end `start.ps1 -NoBrowser` HTTP 200 readiness & clean teardown |
