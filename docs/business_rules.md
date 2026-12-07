# Business Rules

## Pharma Intelligence System

## 1. Product Rules

- BR-001: Every product must have a unique identifier.
- BR-002: Every product must belong to a valid category.
- BR-003: Every product must reference a valid manufacturer.
- BR-004: Product prices cannot be negative.
- BR-005: Minimum stock levels cannot be negative.
- BR-006: Products with historical transactions must not be physically deleted. They may be marked inactive.

## 2. Inventory Rules

- BR-007: Inventory quantities cannot be negative.
- BR-008: Inventory must be tracked at batch level.
- BR-009: Each inventory batch must belong to a valid product.
- BR-010: Each batch must preserve its acquisition cost.
- BR-011: Expired inventory must not be eligible for sale.
- BR-012: Eligible batches with the earliest expiration dates must be allocated first according to FEFO.
- BR-013: A product must be classified as low stock when its eligible available quantity is below its minimum stock level.
- BR-014: Inventory movements must be recorded for stock-changing operations.
- BR-015: Total inventory must reconcile with recorded inventory movements.

## 3. Sales Rules

- BR-016: Every sales transaction must contain at least one sales item.
- BR-017: Every sales item must reference a valid product and inventory batch.
- BR-018: Sales quantities must be positive.
- BR-019: A sale must not exceed eligible available inventory.
- BR-020: Selling prices and acquisition costs must be preserved at transaction time.
- BR-021: A sales transaction and its stock movements must be processed atomically.
- BR-022: Failed sales transactions must be rolled back completely.
- BR-023: Inactive products must not be available for new sales.
- BR-024: Concurrent transactions must not result in overselling.
- BR-025: Completed historical sales must not be silently modified or deleted.

## 4. Purchase Rules

- BR-026: Every purchase must reference a valid supplier.
- BR-027: Every purchase must contain at least one purchase item.
- BR-028: Purchase quantities must be positive.
- BR-029: Purchase unit costs cannot be negative.
- BR-030: Successful purchases must increase inventory.
- BR-031: Purchase records must preserve historical acquisition costs.
- BR-032: Purchase transactions and associated inventory movements must be atomic.

## 5. Financial Rules

- BR-033: Revenue equals the sum of sold quantities multiplied by recorded selling prices.
- BR-034: Cost of goods sold equals the sum of sold quantities multiplied by recorded acquisition costs.
- BR-035: Gross profit equals revenue minus cost of goods sold.
- BR-036: Gross profit margin equals gross profit divided by revenue multiplied by 100 when revenue is positive.
- BR-037: Inventory value equals available physical batch quantities multiplied by their acquisition costs.
- BR-038: Monetary calculations must use exact decimal representations.
- BR-039: All simulated monetary values must use TRY consistently.

## 6. Analytical Rules

- BR-040: Analytical date filters must be applied consistently.
- BR-041: Historical profitability must use transaction-time costs rather than current product costs.
- BR-042: Expiration alerts must distinguish expired products from near-expiry products.
- BR-043: ABC classification must use a documented metric and classification thresholds.
- BR-044: Supplier comparisons must compare equivalent products and units.
- BR-045: Period-over-period growth must handle zero previous-period revenue safely.

## 7. Data Privacy and Academic Rules

- BR-046: Only synthetic operational data shall be used.
- BR-047: Patient identifiers and prescription records shall not be collected.
- BR-048: Synthetic findings must not be represented as real pharmacy observations.
- BR-049: Database constraints and transaction logic must enforce critical business rules.
- BR-050: Core business rules must be associated with verification tests.

## Scope Assumptions

The system is an academic prototype for operational and analytical demonstrations.

Tax accounting, discounts, reimbursements, returns, and regulated prescription workflows are excluded from the initial implementation.

Gross profit is a simplified simulated metric and must not be interpreted as actual net pharmacy profit.