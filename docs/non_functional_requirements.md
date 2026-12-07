# Non-Functional Requirements

## Pharma Intelligence System

| ID | Category | Requirement |
|---|---|---|
| NFR-001 | Security | Database credentials must be stored in environment variables. |
| NFR-002 | Security | Sensitive credentials must not be committed to GitHub. |
| NFR-003 | Security | User-provided SQL parameters must be handled safely through parameterized queries. |
| NFR-004 | Privacy | No real patient or confidential pharmacy information shall be used. |
| NFR-005 | Data Integrity | Primary keys, foreign keys, and appropriate constraints must be enforced. |
| NFR-006 | Reliability | Failed transactional operations must be rolled back. |
| NFR-007 | Reliability | Concurrent sales must not cause negative inventory. |
| NFR-008 | Performance | Frequently queried database columns must be evaluated for indexing. |
| NFR-009 | Performance | Representative analytical queries must be evaluated using EXPLAIN ANALYZE. |
| NFR-010 | Usability | The application must provide clear navigation and readable dashboards. |
| NFR-011 | Usability | Validation and database errors must be communicated clearly. |
| NFR-012 | Maintainability | Database, application, analytics, and testing components must be separated. |
| NFR-013 | Maintainability | Source code and important SQL queries must be documented. |
| NFR-014 | Reproducibility | Synthetic data generation must support a fixed random seed. |
| NFR-015 | Reproducibility | Installation and database initialization instructions must be documented. |
| NFR-016 | Testing | Core database and business operations must have verification tests. |
| NFR-017 | Portability | The project must be reproducible in a documented Python and PostgreSQL environment. |
| NFR-018 | Academic Integrity | External sources and AI-assisted development must be disclosed. |
| NFR-019 | Documentation | Database models, queries, results, and limitations must be documented. |
| NFR-020 | Localization | Application interfaces and source code must use English consistently. |

## Verification Policy

Non-functional requirements must be evaluated through appropriate tests, configuration inspection, code review, documentation review, or measured query execution results.

Performance results must include the dataset size and test environment. No unverified performance claims shall be reported.