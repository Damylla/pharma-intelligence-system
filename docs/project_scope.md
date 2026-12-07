# Pharma Intelligence System – Project Scope

## 1. Problem Definition

Pharmacies face operational challenges related to inventory availability, product expiration dates, procurement costs, changing demand, and sales performance.

Insufficient integration of operational data may result in overstocking, stock shortages, financial losses, and inefficient purchasing decisions.

## 2. Project Purpose

The purpose of this project is to develop a relational database-driven decision support system for pharmacy inventory management, sales analytics, profitability monitoring, and procurement analysis.

## 3. Project Objectives

- Design a normalized relational database.
- Maintain data integrity through database constraints.
- Implement database-driven inventory and sales operations.
- Generate meaningful business insights using SQL.
- Monitor inventory risks and expiration dates.
- Analyze product and category profitability.
- Compare supplier purchasing costs.
- Present analytical results through interactive dashboards.

## 4. Target Users

- Pharmacy owners
- Pharmacy managers
- Inventory management personnel
- Business analysts

## 5. In-Scope Features

- Product and category management
- Manufacturer management
- Supplier management
- Batch-based inventory tracking
- Expiration date monitoring
- Sales transaction management
- Purchase transaction management
- Stock movement tracking
- Revenue and gross profit analysis
- Supplier cost comparison
- SQL-based analytical reporting
- Interactive dashboards

## 6. Out-of-Scope Features

- Patient medical records
- Prescription processing
- Drug interaction recommendations
- Medical diagnosis
- Integration with government healthcare systems
- Real payment processing
- Real pharmacy financial records

## 7. Data Strategy

The project will use reproducible synthetic data that simulates realistic pharmacy operations.

The generated data will include product categories, suppliers, inventory batches, purchases, sales transactions, and seasonal demand patterns.

Synthetic observations will not be presented as actual pharmacy data.

## 8. Proposed Solution

PostgreSQL will serve as the central relational database management system.

Python will support data generation, data processing, and application integration.

SQL will be used for transactional operations and analytical queries.

Streamlit and Plotly will provide an interactive user interface and data visualizations.

## 9. Success Criteria

- A functional relational database with documented relationships.
- Valid primary keys, foreign keys, and integrity constraints.
- Successful database-driven CRUD operations.
- Verified SQL analytical queries.
- Consistent inventory and sales transactions.
- Working dashboards connected to PostgreSQL.
- Reproducible synthetic datasets.
- Documented test results.
- Academic report and presentation aligned with the BMB 309 project guidelines.

## 10. Project Limitations

- Synthetic data may not fully represent real pharmacy operations.
- The application is an academic prototype.
- Financial results are simulated and should not be used for real business decisions without validation.
- Demand forecasting is an optional extension.