# Literature Review and Technological Background

## Pharma Intelligence System

Course: BMB 309 – Database Management

## 1. Relational Database Management

Relational database systems organize structured information into tables connected through primary and foreign keys.

In the Pharma Intelligence System, products, categories, manufacturers, suppliers, purchases, sales, inventory batches, and stock movements represent interconnected business entities.

PostgreSQL provides mechanisms for enforcing relationships, validating data, executing analytical queries, and managing transactional operations [1].

The proposed database design will aim to reduce redundancy and maintain data consistency through normalization.

## 2. PostgreSQL and Transaction Management

Pharmacy inventory management requires consistency between sales transactions and available inventory quantities.

PostgreSQL supports transaction isolation and explicit locking mechanisms that can be used to coordinate concurrent database operations [2].

The proposed system will use database transactions to ensure that sales records and inventory updates are completed together.

If an operation fails, its associated changes will be rolled back.

Row-level locking will be evaluated to prevent concurrent transactions from selling the same unavailable inventory.

## 3. SQL-Based Data Analytics

PostgreSQL supports relational joins, aggregate functions, common table expressions, window functions, views, and query execution analysis [1].

These techniques will be applied to pharmacy management problems:

| SQL Concept | Project Application |
|---|---|
| JOIN | Combining products, categories, and transactions |
| GROUP BY | Category-level revenue analysis |
| HAVING | Filtering aggregated sales results |
| Subqueries | Identifying below-average product performance |
| CTE | Multi-stage analytical calculations |
| Window Functions | Product rankings and sales growth |
| Views | Reusable dashboard data sources |
| Transactions | Consistent sales and inventory operations |
| Constraints | Data integrity |
| Indexes | Query performance optimization |
| EXPLAIN ANALYZE | Query execution evaluation |

## 4. Pharmaceutical Inventory Management and FEFO

Pharmaceutical inventory management requires attention to product availability, expiration dates, and batch-level traceability.

The World Health Organization describes inventory rotation based on expiration dates and the importance of tracking pharmaceutical batches [3].

The proposed system will implement First Expiry, First Out (FEFO) allocation.

Eligible inventory batches with the earliest expiration dates will receive allocation priority.

Expired products will be excluded from available sales inventory.

This implementation is intended for academic demonstration and does not establish regulatory compliance.

## 5. ABC Inventory Analysis

ABC analysis classifies inventory items according to their relative financial importance.

A study of pharmaceutical inventory management at Dessie Referral Hospital examined ABC-VEN classification using historical inventory data [4].

Related research has also investigated ABC-VEN analysis as part of pharmaceutical inventory waste management [5].

The proposed project will use expenditure-based ABC classification to identify products requiring different levels of financial inventory control.

The initial classification thresholds will be:

- Class A: First 80% of cumulative inventory expenditure.
- Class B: Next 15% of cumulative inventory expenditure.
- Class C: Remaining 5% of cumulative inventory expenditure.

These thresholds represent project design assumptions rather than universal classification requirements.

Clinical VEN classification is outside the initial project scope.

## 6. Application Development and Database Integration

Streamlit provides tools for building Python-based data applications. Its SQL connection mechanisms support SQLAlchemy-based database integration [6].

The project will use Python, SQLAlchemy, and PostgreSQL to support database operations.

Streamlit will provide the user interface, while Plotly will support interactive visualizations.

Business indicators and analytical results will primarily be calculated through SQL rather than relying exclusively on in-memory data processing.

## 7. Comparison with Related Studies

| Dimension | Related Inventory Studies | Proposed System |
|---|---|---|
| Primary focus | Pharmaceutical inventory classification | Integrated inventory and sales management |
| Data source | Historical institutional observations | Reproducible synthetic data |
| Inventory analysis | ABC and VEN classification | ABC, FEFO, and stock risk analysis |
| Transaction processing | Depends on the individual study | Planned transactional sales and purchases |
| Financial analytics | Primarily expenditure analysis | Revenue, cost, and gross profit |
| Academic focus | Inventory management research | Relational database engineering and SQL |

The proposed project differs in its educational emphasis on integrating relational database design, transactional operations, SQL analytics, and interactive reporting.

It does not claim to outperform existing research or demonstrate real-world pharmacy improvements using synthetic data.

## 8. Technology Selection and Alternatives

PostgreSQL was selected because the problem involves structured business entities, explicit relationships, transactional operations, and analytical SQL queries.

SQLite was considered as an alternative because of its lightweight architecture. However, PostgreSQL was preferred for demonstrating server-based database operation and concurrent inventory transactions.

Neo4j was considered as a graph database alternative. It was not selected because relationship traversal is not the primary requirement of the proposed system.

The selection reflects the educational and operational requirements of the project rather than a general claim that one database technology is superior to another.

## 9. References

[1] PostgreSQL Global Development Group. PostgreSQL Documentation: The SQL Language.
https://www.postgresql.org/docs/current/sql.html

[2] PostgreSQL Global Development Group. PostgreSQL Documentation: Explicit Locking.
https://www.postgresql.org/docs/current/explicit-locking.html

[3] World Health Organization. Warehouse and Stock Management.
https://emanual.who.int/p17new/s09/Pages/9-3-4-Warehouse-and-Stock-Management.aspx

[4] Critical Analysis of Pharmaceuticals Inventory Management Using the ABC-VEN Matrix in Dessie Referral Hospital, Ethiopia (2020).
https://pubmed.ncbi.nlm.nih.gov/32983944/

[5] Reducing Pharmaceutical and Non-Pharmaceutical Inventory Waste in Tertiary Hospital: Impact of ABC-VEN Analysis in a Zero-Waste Strategy Over 7 Years (2024).
https://pmc.ncbi.nlm.nih.gov/articles/PMC11545607/

[6] Streamlit Documentation. Connect Streamlit to PostgreSQL.
https://docs.streamlit.io/develop/tutorials/databases/postgresql

## Documentation Status

This literature review provides the initial theoretical background.

The final academic report will include complete bibliographic details, implementation-specific explanations, verified results, and the actual software versions used in the project.