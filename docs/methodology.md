# Project Methodology

## Pharma Intelligence System

Course: BMB 309 – Database Management

## 1. Research and Development Approach

The project combines relational database design, synthetic data engineering, SQL analytics, and application development.

The database serves as the central component of the proposed decision support system.

## 2. Data Source

The project will use reproducible synthetic pharmacy operational data.

The planned dataset includes:

- 1,000 products.
- 15 product categories.
- 10 suppliers.
- Approximately 50,000 sales transactions.
- Approximately 24 months of simulated operations.
- Purchase transactions.
- Inventory batches.
- Stock movement records.

These values represent initial generation targets and may be adjusted during implementation.

The final report will document the actual generated dataset size.

## 3. Synthetic Data Generation

Python and Faker will be used to generate synthetic operational records.

A fixed random seed and a fixed simulation reference date will support reproducibility.

The simulation will include product categories, seasonal demand patterns, procurement costs, inventory availability, and expiration dates.

Generated sales must be consistent with historical inventory availability and batch expiration dates.

No real patient or confidential pharmacy information will be used.

## 4. Data Validation and ETL

The planned data engineering workflow includes:

1. Generate master data.
2. Validate identifiers and data types.
3. Generate chronological purchase and sales events.
4. Validate relational dependencies.
5. Reject inconsistent records.
6. Load records into PostgreSQL.
7. Verify referential integrity.
8. Reconcile inventory balances.

## 5. Relational Database Model

The database consists of ten proposed relational tables.

Primary keys, foreign keys, uniqueness constraints, validation constraints, and documented relationships will be implemented.

The database design aims to satisfy Third Normal Form where appropriate.

Intentional redundancy in physical inventory balances will be controlled through transactional updates and reconciliation tests.

## 6. Transaction Processing

Purchase and sales operations will execute within atomic database transactions.

Sales allocation will use FEFO to prioritize eligible batches with earlier expiration dates.

Concurrent inventory operations will be controlled through appropriate locking and transaction management.

## 7. SQL Analytics

The analytical layer will address:

- Revenue trends.
- Product and category performance.
- Gross profit and gross profit margin.
- Inventory valuation.
- Expiration and stock risks.
- Supplier acquisition cost comparisons.
- ABC inventory classification.
- Product purchase associations.
- Seasonal demand patterns.

SQL techniques will include joins, aggregations, subqueries, common table expressions, window functions, and views.

## 8. Application Development

Python and SQLAlchemy will support database integration.

Streamlit will provide an interactive user interface.

Plotly will visualize verified query results.

Dashboard indicators will primarily be derived from PostgreSQL queries.

## 9. Evaluation and Testing

The project will be evaluated through:

- Database integrity tests.
- Transaction tests.
- Concurrency tests.
- Business rule validation.
- SQL result verification.
- Application tests.
- Reproducibility tests.
- Query performance evaluation.

Expected results will be compared with actual outputs using controlled test datasets.

## 10. Academic Evidence Collection

The project will preserve:

- Entity-Relationship diagrams.
- Database schema definitions.
- Data dictionaries.
- SQL query files.
- Query results.
- Application screenshots.
- Test results.
- Query execution plans.
- Technical documentation.
- Source references and AI usage records.

## 11. Limitations

Synthetic data cannot establish actual pharmacy behavior or real-world business improvements.

The system is an academic prototype.

It excludes patient records, prescription processing, regulated healthcare workflows, real payments, taxation, and reimbursement operations.

Optional forecasting functionality will only be included if the core project requirements are completed.

## 12. Methodology Status

This document describes the planned methodology.

Actual implementation details, dataset statistics, evaluation results, encountered issues, and final limitations will be documented as the project progresses.