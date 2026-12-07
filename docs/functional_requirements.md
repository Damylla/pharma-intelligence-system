# Functional Requirements

## Pharma Intelligence System

Course: BMB 309 – Database Management

## 1. Product Management

| ID | Requirement | Priority |
|---|---|---|
| FR-001 | Add new products to the database. | High |
| FR-002 | Update existing product information. | High |
| FR-003 | Delete eligible products without violating referential integrity. | High |
| FR-004 | Search and filter products. | High |
| FR-005 | Manage product categories and manufacturers. | High |

## 2. Inventory Management

| ID | Requirement | Priority |
|---|---|---|
| FR-006 | Track inventory quantities by product and batch. | High |
| FR-007 | Store and monitor product expiration dates. | High |
| FR-008 | Identify products below their minimum stock levels. | High |
| FR-009 | Identify expired and near-expiry products. | High |
| FR-010 | Record inventory movements. | High |
| FR-011 | Calculate total inventory value using batch acquisition costs. | High |
| FR-012 | Identify slow-moving inventory. | Medium |

## 3. Sales Management

| ID | Requirement | Priority |
|---|---|---|
| FR-013 | Create sales transactions. | High |
| FR-014 | Associate multiple products with a sales transaction. | High |
| FR-015 | Automatically reduce inventory after successful sales. | High |
| FR-016 | Prevent sales exceeding eligible available inventory. | High |
| FR-017 | Store historical transaction prices and acquisition costs. | High |
| FR-018 | Retrieve historical sales transactions. | High |
| FR-019 | Calculate sales transaction totals. | High |
| FR-020 | Roll back incomplete or unsuccessful transactions. | High |

## 4. Supplier and Purchase Management

| ID | Requirement | Priority |
|---|---|---|
| FR-021 | Manage supplier information. | High |
| FR-022 | Record purchase transactions. | High |
| FR-023 | Associate purchased products with suppliers and inventory batches. | High |
| FR-024 | Increase inventory after successful purchase transactions. | High |
| FR-025 | Compare historical supplier acquisition costs. | Medium |
| FR-026 | Analyze procurement expenditure. | Medium |

## 5. SQL Analytics

| ID | Requirement | Priority |
|---|---|---|
| FR-027 | Calculate daily, monthly, and yearly revenue. | High |
| FR-028 | Calculate product-level gross profit. | High |
| FR-029 | Analyze category-level sales performance. | High |
| FR-030 | Rank products by revenue, quantity sold, and gross profit. | High |
| FR-031 | Identify products without sales during a selected period. | High |
| FR-032 | Calculate period-over-period sales growth. | High |
| FR-033 | Perform ABC inventory classification. | Medium |
| FR-034 | Analyze product purchase associations. | Medium |
| FR-035 | Analyze seasonal sales patterns. | Medium |
| FR-036 | Generate analytical outputs through SQL views and queries. | High |

## 6. Dashboard and Reporting

| ID | Requirement | Priority |
|---|---|---|
| FR-037 | Display key business performance indicators. | High |
| FR-038 | Provide interactive date and category filters. | High |
| FR-039 | Visualize revenue and gross profit trends. | High |
| FR-040 | Display inventory and expiration risk indicators. | High |
| FR-041 | Display supplier comparison results. | Medium |
| FR-042 | Display selected SQL queries and their execution results. | High |
| FR-043 | Export selected analytical results as CSV files. | Medium |

## 7. Data Engineering

| ID | Requirement | Priority |
|---|---|---|
| FR-044 | Generate reproducible synthetic pharmacy datasets