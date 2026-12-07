# Data Dictionary

## Pharma Intelligence System

Course: BMB 309 – Database Management

Database Management System: PostgreSQL

## 1. Naming Conventions

- Table names use plural snake_case.
- Column names use snake_case.
- Primary keys use entity_id naming.
- Foreign keys reference corresponding entity identifiers.
- Monetary values use NUMERIC(12,2).
- Transaction timestamps use TIMESTAMPTZ.
- Expiration dates use DATE.
- All monetary values are expressed in TRY.

## 2. Constraint Abbreviations

| Abbreviation | Meaning |
|---|---|
| PK | Primary Key |
| FK | Foreign Key |
| UK | Unique Constraint |
| NN | NOT NULL |
| CHECK | Value Validation |
| IDENTITY | Automatically Generated Identifier |

## 3. Table: categories

Purpose: Stores product classification information.

| Column | Data Type | Constraints | Description |
|---|---|---|---|
| category_id | BIGINT | PK, IDENTITY | Unique category identifier |
| category_name | VARCHAR(100) | NN, UK | Category name |

## 4. Table: manufacturers

Purpose: Stores manufacturer information.

| Column | Data Type | Constraints | Description |
|---|---|---|---|
| manufacturer_id | BIGINT | PK, IDENTITY | Unique manufacturer identifier |
| manufacturer_name | VARCHAR(150) | NN, UK | Manufacturer name |

## 5. Table: suppliers

Purpose: Stores supplier information.

| Column | Data Type | Constraints | Description |
|---|---|---|---|
| supplier_id | BIGINT | PK, IDENTITY | Unique supplier identifier |
| supplier_name | VARCHAR(150) | NN, UK | Supplier name |

## 6. Table: products

Purpose: Stores product master data.

| Column | Data Type | Constraints | Description |
|---|---|---|---|
| product_id | BIGINT | PK, IDENTITY | Unique product identifier |
| category_id | BIGINT | FK, NN | References categories |
| manufacturer_id | BIGINT | FK, NN | References manufacturers |
| barcode | VARCHAR(32) | NN, UK | Unique product barcode |
| product_name | VARCHAR(200) | NN | Product name |
| selling_price | NUMERIC(12,2) | NN, CHECK >= 0 | Current unit selling price |
| minimum_stock | INTEGER | NN, CHECK >= 0 | Minimum eligible stock threshold |
| is_active | BOOLEAN | NN, DEFAULT TRUE | Product availability status |

## 7. Table: purchases

Purpose: Stores purchase transaction headers.

| Column | Data Type | Constraints | Description |
|---|---|---|---|
| purchase_id | BIGINT | PK, IDENTITY | Unique purchase identifier |
| supplier_id | BIGINT | FK, NN | References suppliers |
| purchased_at | TIMESTAMPTZ | NN, DEFAULT CURRENT_TIMESTAMP | Purchase transaction timestamp |

## 8. Table: purchase_items

Purpose: Stores individual acquired product batches and purchasing costs.

| Column | Data Type | Constraints | Description |
|---|---|---|---|
| purchase_item_id | BIGINT | PK, IDENTITY | Unique purchase item identifier |
| purchase_id | BIGINT | FK, NN | References purchases |
| product_id | BIGINT | FK, NN | References products |
| lot_number | VARCHAR(80) | NN | Manufacturer lot identifier |
| expiry_date | DATE | NN | Batch expiration date |
| quantity | INTEGER | NN, CHECK > 0 | Purchased unit quantity |
| unit_cost | NUMERIC(12,2) | NN, CHECK >= 0 | Acquisition cost per unit |

Each purchase item represents one acquired batch.

Different purchase transactions may contain the same manufacturer lot number. Therefore, lot_number is not globally unique.

## 9. Table: inventory_batches

Purpose: Stores the current physical stock balance of each acquired batch.

| Column | Data Type | Constraints | Description |
|---|---|---|---|
| batch_id | BIGINT | PK, IDENTITY | Unique inventory batch identifier |
| purchase_item_id | BIGINT | FK, NN, UK | References originating purchase item |
| quantity_on_hand | INTEGER | NN, CHECK >= 0 | Current physical stock quantity |

Product identity, expiration date, supplier, and acquisition cost are obtained through relational joins.

Eligible available stock excludes expired batches and inactive products.

## 10. Table: sales

Purpose: Stores completed sales transaction headers.

| Column | Data Type | Constraints | Description |
|---|---|---|---|
| sale_id | BIGINT | PK, IDENTITY | Unique sale identifier |
| sold_at | TIMESTAMPTZ | NN, DEFAULT CURRENT_TIMESTAMP | Sales transaction timestamp |

## 11. Table: sale_items

Purpose: Stores batch-level sales details.

| Column | Data Type | Constraints | Description |
|---|---|---|---|
| sale_item_id | BIGINT | PK, IDENTITY | Unique sales item identifier |
| sale_id | BIGINT | FK, NN | References sales |
| batch_id | BIGINT | FK, NN | References inventory_batches |
| quantity | INTEGER | NN, CHECK > 0 | Sold unit quantity |
| unit_price | NUMERIC(12,2) | NN, CHECK >= 0 | Historical unit selling price |
| unit_cost | NUMERIC(12,2) | NN, CHECK >= 0 | Historical acquisition cost |

Historical prices and costs must remain unchanged when current product prices are updated.

Product identity is obtained through the inventory batch and its originating purchase item.

## 12. Table: stock_movements

Purpose: Records the history of physical inventory changes.

| Column | Data Type | Constraints | Description |
|---|---|---|---|
| movement_id | BIGINT | PK, IDENTITY | Unique movement identifier |
| batch_id | BIGINT | FK, NN | References inventory_batches |
| sale_item_id | BIGINT | FK, UK, Nullable | References sale_items for sales movements |
| movement_type | VARCHAR(20) | NN, CHECK | PURCHASE or SALE |
| quantity_change | INTEGER | NN, CHECK != 0 | Signed inventory change |
| movement_at | TIMESTAMPTZ | NN, DEFAULT CURRENT_TIMESTAMP | Movement timestamp |

Purchase movements must have positive quantity changes.

Sales movements must have negative quantity changes and reference a valid sale item belonging to the same inventory batch.

Purchase movements must not reference sale items.

Each inventory batch must have exactly one originating purchase movement.

Each completed sale item must generate exactly one sales movement.

## 13. Derived Analytical Attributes

The following values are calculated using SQL queries and views rather than stored as independent attributes.

| Attribute | Calculation |
|---|---|
| Revenue | SUM(quantity * unit_price) |
| Cost of Goods Sold | SUM(quantity * unit_cost) |
| Gross Profit | Revenue - Cost of Goods Sold |
| Gross Profit Margin | Gross Profit / Revenue * 100 |
| Physical Inventory Value | SUM(quantity_on_hand * acquisition_cost) |
| Available Stock | Sum of eligible batch quantities |
| Days Until Expiry | expiry_date - reporting_date |

Gross profit margin is NULL when revenue equals zero.

## 14. Referential Integrity Policy

Foreign key relationships must prevent orphan records.

Historical purchases, sales, inventory batches, and stock movements must not be silently deleted.

Products associated with historical transactions may be deactivated instead of deleted.

## 15. Temporal and Monetary Conventions

- The reporting time zone is Europe/Istanbul.
- For this prototype, expiry_date represents the last eligible calendar date.
- Batch expiration is evaluated against the relevant transaction or reporting date.
- Monetary values represent simplified synthetic amounts.
- Taxes, discounts, returns, and reimbursements are outside the initial scope.

## 16. Design Validation

The data dictionary defines the proposed schema.

All data types, constraints, default values, and relationships must be verified against the implemented PostgreSQL schema.

Cross-table rules and transactional consistency require additional database mechanisms and integration tests.