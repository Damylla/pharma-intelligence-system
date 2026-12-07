# Entity Relationship Diagram

## Pharma Intelligence System

```mermaid
erDiagram
    CATEGORIES ||--o{ PRODUCTS : classifies
    MANUFACTURERS ||--o{ PRODUCTS : produces
    SUPPLIERS ||--o{ PURCHASES : supplies
    PURCHASES ||--|{ PURCHASE_ITEMS : contains
    PRODUCTS ||--o{ PURCHASE_ITEMS : purchased_as
    PURCHASE_ITEMS ||--|| INVENTORY_BATCHES : creates
    SALES ||--|{ SALE_ITEMS : contains
    INVENTORY_BATCHES ||--o{ SALE_ITEMS : allocated_to
    INVENTORY_BATCHES ||--o{ STOCK_MOVEMENTS : records
    SALE_ITEMS o|--|| STOCK_MOVEMENTS : generates

    CATEGORIES {
        bigint category_id PK
        varchar category_name UK
    }

    MANUFACTURERS {
        bigint manufacturer_id PK
        varchar manufacturer_name
    }

    SUPPLIERS {
        bigint supplier_id PK
        varchar supplier_name
    }

    PRODUCTS {
        bigint product_id PK
        bigint category_id FK
        bigint manufacturer_id FK
        varchar barcode UK
        varchar product_name
        numeric selling_price
        integer minimum_stock
        boolean is_active
    }

    PURCHASES {
        bigint purchase_id PK
        bigint supplier_id FK
        timestamptz purchased_at
    }

    PURCHASE_ITEMS {
        bigint purchase_item_id PK
        bigint purchase_id FK
        bigint product_id FK
        varchar lot_number
        date expiry_date
        integer quantity
        numeric unit_cost
    }

    INVENTORY_BATCHES {
        bigint batch_id PK
        bigint purchase_item_id FK,UK
        integer quantity_on_hand
    }

    SALES {
        bigint sale_id PK
        timestamptz sold_at
    }

    SALE_ITEMS {
        bigint sale_item_id PK
        bigint sale_id FK
        bigint batch_id FK
        integer quantity
        numeric unit_price
        numeric unit_cost
    }

    STOCK_MOVEMENTS {
        bigint movement_id PK
        bigint batch_id FK
        bigint sale_item_id FK,UK
        varchar movement_type
        integer quantity_change
        timestamptz movement_at
    }
```

## Relationship Notes

- A product belongs to one category and one manufacturer.
- A supplier may provide multiple purchases.
- Each completed purchase contains at least one purchase item.
- Each purchase item creates one inventory batch.
- Each completed sale contains at least one sale item.
- Each sale item references one inventory batch.
- A batch may be associated with multiple stock movements.
- Each sale item generates one negative stock movement.
- Purchase stock movements do not reference sale items.

## Design Status

Proposed logical database model. Cardinalities and business
rules will be verified during PostgreSQL implementation.
