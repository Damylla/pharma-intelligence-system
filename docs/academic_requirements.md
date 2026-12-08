# BMB 309 – Academic Requirements Traceability Matrix

## Project Information

- **Project:** Pharma Intelligence System
- **Course:** BMB 309 – Database Management
- **Database:** PostgreSQL 18.7 (`pharma_intelligence`)
- **Approach:** 3NF Relational Database Engineering, Transactional FEFO Logic, SQL Analytics, Full-Stack Decision Support (FastAPI + React/TypeScript)
- **Verification Date:** 2026-12-08

## 1. Problem Definition and Project Objectives

- [x] Clearly defined real-world problem (`docs/project_scope.md`, `report/BMB309_Proje_Raporu.md`)
- [x] Project objectives and scope (`docs/project_scope.md`, `docs/functional_requirements.md`)
- [x] Proposed solution (`docs/architecture_decisions.md`, `README.md`)
- [x] Target users and usage scenarios (`docs/use_cases.md`)

## 2. Literature Review and Technological Background

- [x] Database technology selection and justification (`docs/references/literature_review.md`)
- [x] Relational database concepts (`docs/database_design.md`, `docs/normalization.md`)
- [x] Explanation of analytical methods (`docs/references/literature_review.md`, `src/analytics/`)
- [x] Connection with course topics (`database/queries/`, `backend/routers/sql_lab.py`)
- [x] Comparison with similar studies (`docs/references/literature_review.md`)
- [x] Reliable academic and technical references (`docs/references/literature_review.md`, `report/BMB309_Proje_Raporu.md`)
- [x] In-text citations and bibliography (`report/BMB309_Proje_Raporu.md`)

## 3. Methodology

- [x] Data source description (`docs/methodology.md`, `src/synthetic/config.py`)
- [x] Synthetic data disclosure (`data/synthetic/simulation_metadata.json`, UI banners, README, Report)
- [x] Data preprocessing methodology (`src/synthetic/simulator.py`, `src/synthetic/validation.py`, `src/synthetic/loader.py`)
- [x] Entity-Relationship diagram (`docs/er_diagram.md` and 220-DPI rendered `docs/er_diagram.png`)
- [x] Table definitions (`database/schema.sql`, `docs/data_dictionary.md`)
- [x] Primary and foreign keys (`database/schema.sql`, `database/constraints.sql`)
- [x] Database relationships and cardinalities (`docs/database_design.md`, `docs/er_diagram.png`)
- [x] Database design decisions (`docs/database_design.md`, `docs/architecture_decisions.md`)
- [x] SQL query implementation and explanations (`database/queries/01_*.sql` .. `11_*.sql`)
- [x] Data processing workflow (`docs/methodology.md`, `README.md`, `report/BMB309_Proje_Raporu.md`)
- [x] Method selection and justification (`docs/architecture_decisions.md`, `src/analytics/forecasting.py`)

## 4. Concrete Project Outputs and Demonstration

- [x] Working database (PostgreSQL 18.7, 10 tables, 50,000 sales, 104,215 sale items, 0 violations)
- [x] Working application (FastAPI + React/TypeScript, 11 functional modules, bilingual EN/TR with persistent preference, Apple minimalist UI, dark & light modes)
- [x] Record insertion demonstration (`manage_create_product`, `register_purchase`, `register_sale`)
- [x] Record update demonstration (`manage_update_product`, product price/active status updates)
- [x] Record deletion demonstration (`manage_delete_product` — allows unused delete, blocks historical delete via `ON DELETE RESTRICT`)
- [x] SQL query results (`database/queries/`, SQL Analytics Lab, `docs/evidence/screenshots/12_sql_analytics_lab.png`)
- [x] Analytical tables and charts (`docs/evidence/charts/01_*.png` .. `06_*.png`, `docs/evidence/eda_report.md`)
- [x] Application screenshots (`docs/evidence/screenshots/` — `26` verified screenshots covering EN & TR, desktop `1440×900`, FEFO modal, mobile `390×844`, dark & light modes)
- [x] Interpretation of analytical findings (`docs/evidence/eda_report.md`, `report/BMB309_Proje_Raporu.md`)
- [x] Evidence of the database's central role (PostgreSQL triggers, FEFO PL/pgSQL functions, SQL views, `pharma_analyst_user` SQL Lab)

## 5. Conclusion and Discussion

- [x] Summary of verified results (`report/BMB309_Proje_Raporu.md`, `docs/evidence/`)
- [x] Evaluation of project objectives (`report/BMB309_Proje_Raporu.md`)
- [x] Strengths of the selected approach (`docs/architecture_decisions.md`, `report/BMB309_Proje_Raporu.md`)
- [x] Project limitations (`README.md`, `report/BMB309_Proje_Raporu.md`, UI disclosures)
- [x] Technical challenges and solutions (`docs/evidence/database_setup.md`, `docs/architecture_decisions.md`, `report/BMB309_Proje_Raporu.md`)
- [x] Future improvement recommendations (`report/BMB309_Proje_Raporu.md`, `presentation/BMB309_Sunum.md`)

## 6. Report Format

- [x] Cover page with placeholders for unknown student details (`report/BMB309_Proje_Raporu.md`)
- [x] Course information (BMB 309 — Veritabanı Yönetimi)
- [x] Group member name & student ID placeholders (never fabricated)
- [x] Table of contents
- [x] Five mandatory main sections
- [x] Numbered figures and tables
- [x] Verified references & bibliography
- [x] Appendices (SQL catalog, benchmark summary, test evidence)

## 7. Presentation

- [x] Problem and objectives (`presentation/BMB309_Sunum.md`, `presentation/BMB309_Sunum_Slaytlari.html`)
- [x] Technology selection
- [x] Database model and design
- [x] Important SQL queries
- [x] Working application demonstration narrative & backup screenshots
- [x] Results and limitations
- [x] Future improvements
- [x] Speaking notes & group member participation cues

## 8. Academic Integrity and Data Privacy

- [x] Original project implementation
- [x] External source attribution
- [x] AI usage disclosure (`docs/ai_usage.md`)
- [x] Code structured cleanly and documented for group review
- [x] Data privacy verification (`tests/test_analytics_and_reproducibility.py::test_synthetic_csv_checksums_and_privacy`)
- [x] Synthetic dataset transparency and non-clinical scope disclosure

## 9. Final Delivery

- [x] Source code (`backend/`, `frontend/src/`, `src/`)
- [x] SQL schema, constraint, index, function, trigger, view, and security scripts (`database/*.sql`)
- [x] Curated SQL query files (`database/queries/01_*.sql` .. `11_*.sql`)
- [x] Reproducible synthetic datasets (`data/synthetic/*.csv`, `simulation_metadata.json`)
- [x] Installation & one-command Windows launch workflow (`README.md`, `start.ps1`, `start.bat`)
- [x] Academic report (`report/BMB309_Proje_Raporu.md`, `report/BMB309_Proje_Raporu.html`)
- [x] Presentation files (`presentation/BMB309_Sunum.md`, `presentation/BMB309_Sunum_Slaytlari.html`)

## 10. End-to-End Requirements Traceability Matrix

| Requirement Area | Implementation Artifact | Verification / Test IDs | Evidence | Status |
|---|---|---|---|---|
| Problem definition & scope | `docs/project_scope.md`, `docs/use_cases.md` | Documentation review | `report/BMB309_Proje_Raporu.md` | Verified |
| Literature review | `docs/references/literature_review.md` | Citation check | Verified official & PubMed/WHO URLs | Verified |
| Relational design & ER diagram | `docs/database_design.md`, `docs/er_diagram.md`, `docs/er_diagram.png` | `test_required_tables`, `test_total_tables` | `docs/er_diagram.png` | Verified |
| Data dictionary & normalization | `docs/data_dictionary.md`, `docs/normalization.md` | Schema catalog inspection (`Q10`) | `docs/evidence/database_setup.md` | Verified |
| PostgreSQL schema, constraints & indexes | `database/schema.sql`, `constraints.sql`, `indexes.sql` | TC-001..TC-006, TC-039..TC-040 | 10 tables, 84 constraints, 31 indexes | Verified |
| FEFO transactions, triggers & concurrency | `database/functions.sql`, `triggers.sql`, `transactions.sql`, `integrity.sql` | TC-007..TC-016, `test_concurrency.py`, `test_integrity_and_rules.py` | `docs/evidence/transaction_tests.md`, 0 violations | Verified |
| Least-privilege RBAC & `SECURITY DEFINER` | `database/security.sql`, `database/security_hardening.sql`, `src/setup_roles.py` | `test_security_and_roles.py`, `tests/test_security.sql` | `docs/evidence/screenshots/13_system_health.png` | Verified |
| Synthetic data engineering & loading | `src/synthetic/config.py`, `master_data.py`, `demand.py`, `simulator.py`, `validation.py`, `loader.py` | TC-035..TC-038, `loader.py --verify-only` | 50,000 sales loaded, 0 violations, SHA-256 verified | Verified |
| Curated SQL analytics & `EXPLAIN ANALYZE` | `database/queries/01_*.sql`..`11_*.sql`, `backend/routers/sql_lab.py` | TC-017..TC-026, TC-031, TC-039..TC-040 | `docs/evidence/performance_benchmarks.md`, `12_sql_analytics_lab.png` | Verified |
| Controlled CRUD & REST API | `backend/main.py`, `backend/routers/*.py`, `backend/schemas.py` | TC-027..TC-032, `tests/test_api_endpoints.py` | All 15+ routes tested 200 OK / 400 / 404 / 422 | Verified |
| Apple macOS Pro Web Application (11 Modules, EN/TR) | `frontend/src/App.tsx`, `i18n/`, `components/`, `pages/*.tsx` | `tsc --noEmit`, `vite build`, 4 real-browser QA passes (EN & TR) | `docs/evidence/screenshots/` (`26` PNGs, `0` errors, `0px` overflow) | Verified |
| EDA, ABC/XYZ & Leak-Free Demand Forecasting | `src/analytics/eda.py`, `abc_xyz.py`, `forecasting.py`, `notebooks/01_eda_and_analytics.ipynb` | `test_abc_xyz_and_forecasting_chronological_integrity` | `docs/evidence/eda_report.md` (`14.12%` WAPE, `71.4%` Val-calibrated 80% coverage), `docs/evidence/charts/*.png` | Verified |
| Windows startup & installation guide | `start.ps1`, `start.bat`, `README.md`, `.env.example` | End-to-end `start.ps1 -NoBrowser` HTTP `200` launch + clean teardown test | `README.md`, `start.ps1` | Verified |
| Turkish Academic Report & Presentation | `report/BMB309_Proje_Raporu.md`, `report/BMB309_Proje_Raporu.html`, `presentation/BMB309_Sunum.md`, `presentation/BMB309_Sunum_Slaytlari.html` | Rubric audit & numerical cross-check | `report/`, `presentation/` | Verified |
