# Test Plan and Acceptance Criteria

## Pharma Intelligence System

## 1. Testing Objectives

- Verify database integrity.
- Validate business rules.
- Verify SQL analytical results.
- Ensure transactional consistency.
- Test application functionality.
- Evaluate reproducibility and security.

## 2. Database Integrity Tests

| Test ID | Test Scenario | Expected Result |
|---|---|---|
| TC-001 | Insert a valid product | Record inserted successfully |
| TC-002 | Insert a duplicate primary key | Operation rejected |
| TC-003 | Insert an invalid foreign key | Operation rejected |
| TC-004 | Insert a negative price | Operation rejected |
| TC-005 | Insert a negative inventory quantity | Operation rejected |
| TC-006 | Delete a product with historical transactions | Operation rejected |

## 3. Transaction and Inventory Tests

| Test ID | Test Scenario | Expected Result |
|---|---|---|
| TC-007 | Sell a product with sufficient inventory | Sale recorded and stock reduced |
| TC-008 | Sell more units than available | Sale rejected and stock unchanged |
| TC-009 | Attempt to sell expired inventory | Expired batch excluded |
| TC-010 | Sell a product with multiple eligible batches | Earliest eligible expiration date prioritized |
| TC-011 | Simulate failure during a sales transaction | All associated changes rolled back |
| TC-012 | Execute concurrent sales against limited inventory | No negative inventory or overselling |
| TC-013 | Record a valid purchase | Inventory increased |
| TC-014 | Simulate purchase transaction failure | All associated changes rolled back |
| TC-015 | Reconcile inventory movements | Recorded balances match inventory quantities |
| TC-016 | Sell an inactive product | Operation rejected |

## 4. SQL Analytics Tests

| Test ID | Test Scenario | Expected Result |
|---|---|---|
| TC-017 | Calculate revenue from known transactions | Matches expected revenue |
| TC-018 | Calculate cost of goods sold | Matches historical acquisition costs |
| TC-019 | Calculate gross profit | Revenue minus cost of goods sold |
| TC-020 | Calculate gross profit margin | Matches expected percentage |
| TC-021 | Rank products by sales | Correct ranking |
| TC-022 | Filter transactions by date | Only matching transactions returned |
| TC-023 | Identify products without sales | Correct unsold products returned |
| TC-024 | Calculate growth with zero previous revenue | No division-by-zero error |
| TC-025 | Calculate inventory value | Matches batch quantities and costs |
| TC-026 | Evaluate near-expiry batches | Correct expiration risk classification |

## 5. Application Tests

| Test ID | Test Scenario | Expected Result |
|---|---|---|
| TC-027 | Start Streamlit application | Application loads successfully |
| TC-028 | Connect to PostgreSQL | Connection established |
| TC-029 | Apply dashboard filters | Correct results displayed |
| TC-030 | Submit invalid form inputs | Clear validation message |
| TC-031 | Execute predefined analytical query | Correct SQL results displayed |
| TC-032 | Simulate database connection failure | Error handled without exposing credentials |

## 6. Security and Reproducibility Tests

| Test ID | Test Scenario | Expected Result |
|---|---|---|
| TC-033 | Inspect Git repository for secrets | No real credentials tracked |
| TC-034 | Submit SQL injection-like text | Input safely treated as data |
| TC-035 | Generate synthetic data twice with the same seed and configuration | Equivalent generated datasets |
| TC-036 | Check synthetic foreign key relationships | No orphan records |
| TC-037 | Follow documented installation instructions | System reproducible in a clean environment |
| TC-038 | Inspect generated datasets | No real personal or confidential records |

## 7. Performance Tests

| Test ID | Test Scenario | Expected Result |
|---|---|---|
| TC-039 | Evaluate representative queries using EXPLAIN ANALYZE | Execution plans and timings documented |
| TC-040 | Compare relevant queries before and after indexing | Measured performance differences documented |

## 8. Requirements Traceability

| Requirement | Business Rule | Verification |
|---|---|---|
| FR-001 | BR-001 to BR-005 | TC-001 to TC-004 |
| FR-003 | BR-006 | TC-006 |
| FR-015 | BR-021 | TC-007 |
| FR-016 | BR-019 | TC-008 |
| FR-017 | BR-020 | TC-018 |
| FR-020 | BR-022 | TC-011 |
| FR-024 | BR-030 | TC-013 |
| FR-027 | BR-033 | TC-017 |
| FR-028 | BR-035 | TC-019 |
| NFR-003 | BR-049 | TC-034 |
| NFR-007 | BR-024 | TC-012 |
| NFR-014 | BR-050 | TC-035 |

The traceability table will be expanded during implementation to cover the remaining requirements.

## 9. Acceptance Criteria

The core project will be accepted as complete when:

- All mandatory academic requirements have supporting evidence.
- All implemented high-priority functional requirements have been verified.
- All critical database integrity and transaction tests pass.
- SQL analytical results match independently calculated expected results.
- The application connects to PostgreSQL successfully.
- Synthetic data generation is reproducible.
- Installation and usage documentation is complete.
- Known limitations are documented.

## 10. Test Results

All test cases are currently marked as Not Executed.

Actual test results, execution dates, software versions, and supporting evidence will be recorded during implementation.

No test shall be reported as passed before execution and verification.