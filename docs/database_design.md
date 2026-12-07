# Relational Database Design

## Pharma Intelligence System

Course: BMB 309 – Database Management

## 1. Database Overview

The Pharma Intelligence System uses PostgreSQL as its central relational database management system.

The database is designed to support product management, procurement, batch-based inventory tracking, sales transactions, stock movements, and analytical reporting.

## 2. Design Objectives

- Minimize unnecessary data redundancy.
- Maintain referential integrity.
- Preserve historical transaction information.
- Support batch-level inventory traceability.
- Enforce critical business rules.
- Support transactional consistency.
- Enable efficient analytical SQL queries.

## 3. Entity Definitions

| Entity | Primary Key | Purpose |
|---|---|---|
| categories | category_id | Product classification |
| manufacturers | manufacturer_id | Manufacturer information |
| suppliers | supplier_id | Supplier information |
| products | product_id | Product master data |
| purchases | purchase_id | Purchase transaction headers |
| purchase_items | purchase_item_id | Purchased product and batch details |
| inventory_batches | batch_id | Batch inventory and expiration tracking |
| sales | sale_id | Sales transaction headers |
| sale_items | sale_item_id | Sold inventory batch details |
| stock_movements | movement_id | Historical inventory movements |

## 4. Entity Relationships

| Parent Entity | Child Entity | Cardinality |
|---|---|---|
| categories | products | One-to-many |
| manufacturers | products | One-to-many |
| suppliers | purchases | One-to-many |
| purchases | purchase_items | One-to-many |
| products | purchase_items | One-to-many |
| purchase_items | inventory_batches | One-to-one |
| sales | sale_items | One-to-many |
| inventory_batches | sale_items | One-to-many |
| inventory_batches | stock_movements | One-to-many |
| sale_items | stock_movements | One-to-one for sale movements |

Each purchase item represents a single acquired batch. A purchase containing multiple batches of the same product will use multiple purchase items.

Products and sales have an indirect many-to-many relationship through inventory batches and sale items.

## 5. Inventory Design

Inventory quantities are maintained at batch level rather than exclusively at product level.

Each batch references its originating purchase item, allowing the product, purchase date, supplier, acquisition cost, and expiration date to be traced.

A batch stores its current physical inventory quantity.

Available sales inventory is calculated by excluding expired batches and inactive products.

The stock movement table records inventory increases and decreases.

The stored batch balance must reconcile with the sum of its associated stock movements.

This controlled redundancy supports operational efficiency and must be maintained through atomic transactions and verified reconciliation tests.

## 6. Sales Design

Sales transactions are separated into transaction headers and transaction items.

A sales item references a specific inventory batch.

When a requested product quantity requires multiple batches, multiple sales items will be generated.

Historical selling prices and acquisition costs will be preserved for financial analysis.

Sales and inventory operations must execute within a single database transaction.

## 7. Procurement Design

Purchase transactions are associated with suppliers.

Purchase items contain individual product quantities, acquisition costs, lot numbers, and expiration dates.

Successful purchase operations create corresponding inventory batches and positive stock movements.

Failed purchase transactions must be rolled back completely.

## 8. Inventory Allocation

Eligible batches will be allocated using the First Expiry, First Out (FEFO) approach.

Allocation will prioritize the earliest eligible expiration date.

When expiration dates are identical, a deterministic batch identifier ordering will be used.

Expired batches will not be allocated for sales.

## 9. Data Integrity

The database will enforce:

- Primary key uniqueness.
- Foreign key relationships.
- Required fields through NOT NULL constraints.
- Non-negative monetary values.
- Positive transaction quantities.
- Non-negative inventory balances.
- Unique product barcodes.
- Restricted deletion of historical transaction records.

Cross-table and multi-record business rules will be implemented using transaction logic and appropriate database mechanisms.

## 10. Data Type Strategy

- BIGINT generated identity columns for primary identifiers.
- VARCHAR or TEXT for descriptive fields.
- INTEGER for unit quantities.
- NUMERIC for monetary values.
- DATE for expiration dates.
- TIMESTAMPTZ for transaction timestamps.
- BOOLEAN for active and inactive product status.

## 11. Normalization

The relational schema will be evaluated against First, Second, and Third Normal Forms.

Transaction headers and transaction items are separated.

Product classifications, manufacturers, and suppliers are maintained in independent entities.

Derived values such as revenue and gross profit will primarily be calculated through SQL queries.

Any intentional redundancy must be documented and tested.

## 12. Privacy and Scope

The database will contain synthetic operational data only.

Patient records, prescription information, medical identifiers, and confidential pharmacy data are excluded.

The system is an academic prototype and is not intended to replace regulated pharmacy information systems.

## 13. Design Status

This document describes the proposed relational design.

The final schema, constraints, relationship diagram, and implementation tests will be used to verify the design.