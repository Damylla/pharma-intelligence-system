# Database Normalization

## Pharma Intelligence System

## 1. Purpose

Normalization is applied to reduce data redundancy and prevent insertion, update, and deletion anomalies.

## 2. Unnormalized Data Structure

A single pharmacy transaction dataset could contain product names, category names, manufacturer information, supplier information, quantities, purchase costs, selling prices, and transaction details.

Storing these attributes together would introduce repeated information and unnecessary dependencies.

## 3. First Normal Form (1NF)

The proposed database satisfies the intended requirements of First Normal Form through:

- Atomic attribute values.
- Unique record identifiers.
- Separate transaction item records.
- Elimination of repeating column groups.

For example, multiple products belonging to a sale are represented by separate sale item records.

## 4. Second Normal Form (2NF)

Transaction header information is separated from transaction item information.

Attributes that describe a product, supplier, or transaction header are stored in their corresponding entities.

The final design will evaluate functional dependencies against all relevant candidate keys to eliminate partial dependencies.

## 5. Third Normal Form (3NF)

Product categories, manufacturers, and suppliers are maintained in independent tables.

Product records reference categories and manufacturers through foreign keys.

Purchase records reference suppliers through foreign keys.

These design decisions reduce transitive dependencies involving descriptive entity information.

## 6. Controlled Redundancy

Current inventory balances are stored in inventory batches, while stock movements preserve historical changes.

This is an intentional operational design decision.

Inventory balances and movement records must remain consistent through atomic transaction processing and reconciliation tests.

Historical transaction prices and costs are preserved to support reproducible financial analysis.

## 7. Derived Attributes

The following analytical values will primarily be calculated rather than stored as independent master data attributes:

- Revenue
- Cost of goods sold
- Gross profit
- Gross profit margin
- Inventory value
- Product ranking
- Monthly growth rate

SQL views and analytical queries will provide these calculated results.

## 8. Conclusion

The proposed design aims to achieve Third Normal Form where appropriate.

Final normalization validation will be performed after the complete table attributes, candidate keys, and functional dependencies have been defined.

Intentional redundancy will be documented and controlled through database transactions and verification tests.