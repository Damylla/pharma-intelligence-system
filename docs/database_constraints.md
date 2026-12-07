# Database Constraints and Integrity Strategy

## Pharma Intelligence System

## 1. Declarative Constraints

| Rule | Database Mechanism |
|---|---|
| Unique entity identifiers | PRIMARY KEY |
| Valid entity relationships | FOREIGN KEY |
| Unique product barcodes | UNIQUE |
| Unique category names | UNIQUE |
| Required attributes | NOT NULL |
| Non-negative prices | CHECK |
| Non-negative acquisition costs | CHECK |
| Positive purchase quantities | CHECK |
| Positive sales quantities | CHECK |
| Non-negative stock quantities | CHECK |
| Non-negative minimum stock levels | CHECK |
| One inventory batch per purchase item | UNIQUE |
| Valid stock movement types | CHECK |
| Default active product status | DEFAULT |

## 2. Referential Integrity

Foreign keys will use restrictive deletion behavior for operational and historical records.

An entity associated with historical transactions must not be deleted if the deletion would compromise data integrity.

## 3. Stock Movement Validation

The database must enforce the following conditions:

- PURCHASE movements have positive quantity changes.
- PURCHASE movements have no sale item reference.
- SALE movements have negative quantity changes.
- SALE movements reference a valid sale item.
- A sales movement must reference the same batch as its sale item.
- Sales movement quantities must match their associated sale item quantities.
- Each batch must have one originating purchase movement.
- Each completed sale item must have one corresponding sales movement.

A partial unique index will be considered for preventing duplicate originating purchase movements.

Cross-table validation requires additional database mechanisms beyond ordinary CHECK constraints.

## 4. Transaction Management

Sales and purchase operations must execute atomically.

A successful operation must commit all associated database changes.

A failed operation must roll back all associated database changes.

The implementation will coordinate transaction processing through PostgreSQL and the Python database integration layer.

## 5. Concurrency Control

Concurrent stock-changing transactions must not create negative inventory.

Eligible inventory rows will be locked during sales allocation.

Lock acquisition will follow a consistent ordering to reduce deadlock risk.

Availability must be verified after acquiring the necessary locks.

## 6. Batch Allocation

The sales operation must allocate eligible batches in FEFO order.

Eligible batches are determined using:

- Active product status.
- Positive available batch quantity.
- Expiration date eligibility.

Ties will be resolved using the batch identifier.

## 7. Historical Data Preservation

Transaction-time selling prices and acquisition costs must be preserved.

Completed historical transactions and movements must not be silently edited or deleted.

## 8. Inventory Reconciliation

For each inventory batch:

Current physical quantity = SUM(recorded quantity changes)

Reconciliation queries will detect inconsistencies between stored stock balances and stock movements.

## 9. Constraint Implementation Strategy

| Business Rule | Planned Mechanism | Verification |
|---|---|---|
| BR-001 | Primary key | TC-002 |
| BR-002 | Foreign key | TC-003 |
| BR-004 | CHECK constraint | TC-004 |
| BR-006 | Restrictive foreign key and application policy | TC-006 |
| BR-007 | CHECK constraint | TC-005 |
| BR-011 | Sales allocation logic | TC-009 |
| BR-012 | FEFO allocation query | TC-010 |
| BR-015 | Atomic updates and reconciliation | TC-015 |
| BR-019 | Stock validation and locking | TC-008 |
| BR-021 | Transaction management | TC-011 |
| BR-024 | Row-level locking | TC-012 |
| BR-030 | Purchase transaction logic | TC-013 |
| BR-032 | Transaction management | TC-014 |
| BR-038 | NUMERIC data types | Financial calculation tests |

## 10. Implementation Status

All mechanisms described in this document are planned.

Actual database constraints, transaction logic, permissions, and integration tests will be implemented and verified in subsequent development phases.