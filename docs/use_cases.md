# Use Cases

## Pharma Intelligence System

## UC-001: Register a Product

**Actor:** Inventory Manager

**Preconditions:** Valid category and manufacturer records exist.

**Main Flow:**

1. Open the Inventory Management page.
2. Enter product information.
3. Select a category and manufacturer.
4. Set the minimum inventory level.
5. Submit the product.
6. Validate and insert the record into PostgreSQL.
7. Display the successful registration result.

**Alternative Flow:** Reject invalid or duplicate product information.

**Related Requirements:** FR-001, FR-005.

## UC-002: Record a Purchase

**Actor:** Inventory Manager

**Preconditions:** Valid supplier and product records exist.

**Main Flow:**

1. Select a supplier.
2. Add purchased products and quantities.
3. Enter batch information, expiration dates, and acquisition costs.
4. Submit the purchase.
5. Insert purchase records and inventory batches.
6. Record inventory movements.
7. Commit the transaction.

**Alternative Flow:** Roll back the transaction if validation or database operations fail.

**Related Requirements:** FR-021, FR-022, FR-023, FR-024.

## UC-003: Process a Sale

**Actor:** Pharmacy Employee

**Preconditions:** Active products and eligible inventory exist.

**Main Flow:**

1. Select one or more products.
2. Enter requested quantities.
3. Validate eligible available stock.
4. Allocate inventory batches using FEFO.
5. Create the sales transaction and sales items.
6. Record historical selling prices and acquisition costs.
7. Reduce inventory and record stock movements.
8. Commit the transaction.
9. Display the transaction summary.

**Alternative Flow:** Reject insufficient inventory and roll back incomplete transactions.

**Related Requirements:** FR-013 through FR-020.

## UC-004: Analyze Sales Performance

**Actor:** Pharmacy Manager

**Main Flow:**

1. Open the Sales Intelligence dashboard.
2. Select a reporting period and optional category.
3. Execute the relevant SQL queries.
4. Display revenue, sales quantities, and product rankings.
5. Interpret the analytical results.

**Related Requirements:** FR-027, FR-029, FR-030, FR-038, FR-039.

## UC-005: Monitor Inventory Risks

**Actor:** Inventory Manager

**Main Flow:**

1. Open the Expiry and Stock Risk dashboard.
2. Retrieve inventory quantities and expiration dates from PostgreSQL.
3. Identify expired and near-expiry batches.
4. Identify products below their minimum stock levels.
5. Display prioritized inventory risk indicators.

**Related Requirements:** FR-006 through FR-012.

## UC-006: Analyze Profitability

**Actor:** Pharmacy Owner

**Main Flow:**

1. Open the Profitability Analysis dashboard.
2. Select a date range.
3. Retrieve historical transaction-level revenue and acquisition costs.
4. Calculate gross profit and margin.
5. Display product and category profitability rankings.

**Related Requirements:** FR-028, FR-030, FR-037, FR-039.

## UC-007: Compare Suppliers

**Actor:** Pharmacy Manager

**Main Flow:**

1. Open the Supplier Intelligence dashboard.
2. Select a product or category.
3. Retrieve historical purchasing information.
4. Compare equivalent acquisition unit costs.
5. Display supplier expenditure and cost comparisons.

**Related Requirements:** FR-025, FR-026, FR-041.

## UC-008: Demonstrate SQL Analytics

**Actor:** Student or Academic Evaluator

**Main Flow:**

1. Open the SQL Analytics Lab.
2. Select a predefined analytical query.
3. Display the SQL statement and its explanation.
4. Execute the read-only query against PostgreSQL.
5. Display query results and relevant visualizations.
6. Explain the database concepts used in the query.

**Related Requirements:** FR-036, FR-042.

## UC-009: Manage Product Records

**Actor:** Inventory Manager

**Main Flow:**

1. Select an existing product.
2. Update editable product information.
3. Save the changes.
4. Delete an unused test product or deactivate a product with historical records.
5. Confirm the database operation.

**Alternative Flow:** Reject deletion when referential integrity would be violated.

**Related Requirements:** FR-002, FR-003, FR-004.