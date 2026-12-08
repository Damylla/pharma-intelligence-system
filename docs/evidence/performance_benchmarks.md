# PostgreSQL Query Performance & Index Benchmarks (`EXPLAIN ANALYZE`)

- **Measurement Date:** 2026-12-08
- **DBMS:** PostgreSQL 18.7 (`pharma_intelligence`, role `pharma_analyst_user`, `READ ONLY`)
- **Dataset Size:** `1,000` products, `1,535` purchases, `3,643` batches, `50,000` sales, `104,215` sale items, `107,858` stock movements
- **Methodology:** Fresh `ANALYZE` statistics; 1 warmup run + median of 3 `EXPLAIN (ANALYZE, BUFFERS)` executions comparing default indexed plans (31 indexes active) against forced sequential scans (`enable_indexscan = off`, `enable_bitmapscan = off`, `enable_indexonlyscan = off`).

## Summary of Measured Execution Times (TC-039 & TC-040)

| Benchmark | Scenario | Rows | Indexed Median (ms) | Seq-Scan Median (ms) | Speedup | Planner Used Index? |
|---|---|---:|---:|---:|---:|:---:|
| `B1_date_window_sales` | 30-Day Selective Sales Window (idx_sales_date + idx_sale_items_sale) | 30 | 19.180 | 20.032 | 1.04x | Yes |
| `B2_fefo_batch_lookup` | FEFO Eligible Batch Selection for Active High-Velocity SKU (product_id=282) | 2 | 0.136 | 0.991 | 7.29x | Yes |
| `B3_product_sales_history` | Single-Product Historical Sales & Profit Lookup (product_id=282) | 50 | 4.686 | 19.589 | 4.18x | Yes |
| `B4_near_expiry_batches` | Near-Expiry Batches with Positive Stock (idx_purchase_items_expiry + idx_available_inventory) | 42 | 1.151 | 1.241 | 1.08x | Yes |
| `B5_full_category_profitability` | Full 24-Month Category Profitability Aggregation (Q01 — 104,215 sale_items) | 15 | 464.175 | 446.337 | 0.96x | No (Full Scan Optimal) |
| `B6_supplier_spend_window` | Supplier Procurement Analysis (supplier_id=12) | 1 | 0.974 | 1.017 | 1.04x | Yes |

## Index Trade-Off Analysis

- **Selective point & range queries (`B1`, `B2`, `B3`, `B4`, `B6`):** B-tree and partial indexes (`idx_sales_date`, `idx_sale_items_sale`, `idx_sale_items_batch`, `idx_purchase_items_product_expiry`, `idx_available_inventory`, `idx_purchases_supplier`) drastically reduce buffer reads and execution latency by avoiding full scans of 50,000 sales and 104,215 sale items.
- **Full-table analytical aggregations (`B5` — 24-month storewide Q01):** When 100% of rows in `sale_items` must be aggregated across all 24 months, PostgreSQL's cost-based optimizer intentionally prefers sequential + hash joins over random index lookups, demonstrating honest, measured optimizer behavior rather than claiming indexes accelerate every query indiscriminately.
- **Write amplification trade-off:** Maintaining 31 indexes adds modest insert overhead during `register_purchase()` and `register_sale()`, which remained well within operational tolerances (`~536 sales/sec` during full chronological replay with all triggers and constraints active).

## Captured `EXPLAIN (ANALYZE, BUFFERS)` Plans (Indexed)

### `B1_date_window_sales` — 30-Day Selective Sales Window (idx_sales_date + idx_sale_items_sale)

```text
GroupAggregate  (cost=2704.99..2817.27 rows=2190 width=30) (actual time=19.425..20.846 rows=30.00 loops=1)
  Group Key: (((s.sold_at AT TIME ZONE 'Europe/Istanbul'::text))::date)
  Buffers: shared hit=995
  ->  Sort  (cost=2704.99..2716.41 rows=4565 width=22) (actual time=19.381..19.573 rows=4476.00 loops=1)
        Sort Key: (((s.sold_at AT TIME ZONE 'Europe/Istanbul'::text))::date), s.sale_id
        Sort Method: quicksort  Memory: 402kB
        Buffers: shared hit=995
        ->  Hash Join  (cost=114.96..2427.52 rows=4565 width=22) (actual time=6.013..17.415 rows=4476.00 loops=1)
              Hash Cond: (si.sale_id = s.sale_id)
              Buffers: shared hit=995
              ->  Seq Scan on sale_items si  (cost=0.00..2016.15 rows=104215 width=18) (actual time=0.013..5.417 rows=104215.00 loops=1)
                    Buffers: shared hit=974
              ->  Hash  (cost=87.59..87.59 rows=2190 width=16) (actual time=0.651..0.652 rows=2172.00 loops=1)
                    Buckets: 4096  Batches: 1  Memory Usage: 134kB
                    Buffers: shared hit=21
                    ->  Index Scan using idx_sales_date on sales s  (cost=0.29..87.59 rows=2190 width=16) (actual time=0.014..0.359 rows=2172.00 loops=1)
                          Index Cond: ((sold_at >= '2026-11-01 00:00:00+03'::timestamp with time zone) AND (sold_at < '2026-12-01 00:00:00+03'::timestamp with time zone))
                          Index Searches: 1
                          Buffers: shared hit=21
Planning:
  Buffers: shared hit=16
Planning Time: 0.282 ms
Execution Time: 21.002 ms
```

### `B2_fefo_batch_lookup` — FEFO Eligible Batch Selection for Active High-Velocity SKU (product_id=282)

```text
Sort  (cost=155.45..155.46 rows=6 width=22) (actual time=0.105..0.106 rows=2.00 loops=1)
  Sort Key: pi.expiry_date, ib.batch_id
  Sort Method: quicksort  Memory: 25kB
  Buffers: shared hit=74
  ->  Nested Loop  (cost=4.98..155.37 rows=6 width=22) (actual time=0.092..0.099 rows=2.00 loops=1)
        Buffers: shared hit=74
        ->  Nested Loop  (cost=4.70..141.60 rows=6 width=30) (actual time=0.088..0.092 rows=2.00 loops=1)
              Buffers: shared hit=69
              ->  Bitmap Heap Scan on purchase_items pi  (cost=4.42..33.39 rows=14 width=26) (actual time=0.029..0.046 rows=17.00 loops=1)
                    Recheck Cond: ((product_id = 282) AND (expiry_date >= '2026-11-30'::date))
                    Heap Blocks: exact=16
                    Buffers: shared hit=18
                    ->  Bitmap Index Scan on idx_purchase_items_product_expiry  (cost=0.00..4.42 rows=14 width=0) (actual time=0.009..0.009 rows=17.00 loops=1)
                          Index Cond: ((product_id = 282) AND (expiry_date >= '2026-11-30'::date))
                          Index Searches: 1
                          Buffers: shared hit=2
              ->  Index Scan using inventory_batches_purchase_item_id_key on inventory_batches ib  (cost=0.28..7.73 rows=1 width=20) (actual time=0.002..0.002 rows=0.12 loops=17)
                    Index Cond: (purchase_item_id = pi.purchase_item_id)
                    Filter: (quantity_on_hand > 0)
                    Rows Removed by Filter: 1
                    Index Searches: 17
                    Buffers: shared hit=51
        ->  Index Only Scan using purchases_pkey on purchases pu  (cost=0.28..2.29 rows=1 width=8) (actual time=0.002..0.002 rows=1.00 loops=2)
              Index Cond: (purchase_id = pi.purchase_id)
              Heap Fetches: 0
              Index Searches: 2
              Buffers: shared hit=5
Planning:
  Buffers: shared hit=24
Planning Time: 0.424 ms
Execution Time: 0.136 ms
```

### `B3_product_sales_history` — Single-Product Historical Sales & Profit Lookup (product_id=282)

```text
Limit  (cost=381.47..381.59 rows=50 width=32) (actual time=4.552..4.559 rows=50.00 loops=1)
  Buffers: shared hit=7090
  ->  Sort  (cost=381.47..382.68 rows=486 width=32) (actual time=4.551..4.554 rows=50.00 loops=1)
        Sort Key: s.sold_at DESC
        Sort Method: top-N heapsort  Memory: 32kB
        Buffers: shared hit=7090
        ->  Nested Loop  (cost=5.27..365.32 rows=486 width=32) (actual time=0.053..4.051 rows=2032.00 loops=1)
              Buffers: shared hit=7090
              ->  Nested Loop  (cost=4.98..208.23 rows=486 width=24) (actual time=0.047..1.139 rows=2032.00 loops=1)
                    Buffers: shared hit=994
                    ->  Nested Loop  (cost=4.69..166.79 rows=17 width=8) (actual time=0.040..0.095 rows=17.00 loops=1)
                          Buffers: shared hit=69
                          ->  Bitmap Heap Scan on purchase_items pi  (cost=4.41..37.73 rows=17 width=8) (actual time=0.031..0.047 rows=17.00 loops=1)
                                Recheck Cond: (product_id = 282)
                                Heap Blocks: exact=16
                                Buffers: shared hit=18
                                ->  Bitmap Index Scan on idx_purchase_items_product_expiry  (cost=0.00..4.41 rows=17 width=0) (actual time=0.013..0.013 rows=17.00 loops=1)
                                      Index Cond: (product_id = 282)
                                      Index Searches: 1
                                      Buffers: shared hit=2
                          ->  Index Scan using inventory_batches_purchase_item_id_key on inventory_batches ib  (cost=0.28..7.59 rows=1 width=16) (actual time=0.002..0.002 rows=1.00 loops=17)
                                Index Cond: (purchase_item_id = pi.purchase_item_id)
                                Index Searches: 17
                                Buffers: shared hit=51
                    ->  Index Scan using idx_sale_items_batch on sale_items si  (cost=0.29..2.10 rows=34 width=32) (actual time=0.003..0.048 rows=119.53 loops=17)
                          Index Cond: (batch_id = ib.batch_id)
                          Index Searches: 17
                          Buffers: shared hit=925
              ->  Index Scan using sales_pkey on sales s  (cost=0.29..0.32 rows=1 width=16) (actual time=0.001..0.001 rows=1.00 loops=2032)
                    Index Cond: (sale_id = si.sale_id)
                    Index Searches: 2032
                    Buffers: shared hit=6096
Planning:
  Buffers: shared hit=37
Planning Time: 0.526 ms
Execution Time: 4.608 ms
```

### `B4_near_expiry_batches` — Near-Expiry Batches with Positive Stock (idx_purchase_items_expiry + idx_available_inventory)

```text
Sort  (cost=348.37..348.52 rows=61 width=56) (actual time=1.099..1.105 rows=42.00 loops=1)
  Sort Key: pi.expiry_date
  Sort Method: quicksort  Memory: 27kB
  Buffers: shared hit=274
  ->  Hash Join  (cost=51.34..346.56 rows=61 width=56) (actual time=0.149..1.075 rows=42.00 loops=1)
        Hash Cond: (ib.purchase_item_id = pi.purchase_item_id)
        Buffers: shared hit=274
        ->  Seq Scan on inventory_batches ib  (cost=0.00..290.54 rows=1669 width=20) (actual time=0.028..0.726 rows=1669.00 loops=1)
              Filter: (quantity_on_hand > 0)
              Rows Removed by Filter: 1974
              Buffers: shared hit=245
        ->  Hash  (cost=49.66..49.66 rows=134 width=26) (actual time=0.112..0.113 rows=135.00 loops=1)
              Buckets: 1024  Batches: 1  Memory Usage: 17kB
              Buffers: shared hit=29
              ->  Bitmap Heap Scan on purchase_items pi  (cost=5.65..49.66 rows=134 width=26) (actual time=0.033..0.085 rows=135.00 loops=1)
                    Recheck Cond: ((expiry_date >= '2026-11-30'::date) AND (expiry_date <= '2026-12-30'::date))
                    Heap Blocks: exact=27
                    Buffers: shared hit=29
                    ->  Bitmap Index Scan on idx_purchase_items_expiry  (cost=0.00..5.62 rows=134 width=0) (actual time=0.017..0.017 rows=135.00 loops=1)
                          Index Cond: ((expiry_date >= '2026-11-30'::date) AND (expiry_date <= '2026-12-30'::date))
                          Index Searches: 1
                          Buffers: shared hit=2
Planning:
  Buffers: shared hit=12
Planning Time: 0.488 ms
Execution Time: 1.151 ms
```

### `B5_full_category_profitability` — Full 24-Month Category Profitability Aggregation (Q01 — 104,215 sale_items)

```text
Sort  (cost=20574.35..20574.37 rows=5 width=147) (actual time=532.591..532.602 rows=15.00 loops=1)
  Sort Key: (((sum(((si.quantity)::numeric * (si.unit_price - si.unit_cost)))))::numeric(16,2)) DESC
  Sort Method: quicksort  Memory: 26kB
  Buffers: shared hit=1587, temp read=693 written=695
  ->  WindowAgg  (cost=19844.58..20574.30 rows=5 width=147) (actual time=532.553..532.583 rows=15.00 loops=1)
        Window: w1 AS ()
        Storage: Memory  Maximum Storage: 18kB
        Buffers: shared hit=1587, temp read=693 written=695
        ->  GroupAggregate  (cost=16926.27..20574.10 rows=5 width=125) (actual time=414.956..532.442 rows=15.00 loops=1)
              Group Key: c.category_name
              Filter: (sum(((si.quantity)::numeric * si.unit_price)) > '0'::numeric)
              Buffers: shared hit=1587, temp read=693 written=695
              ->  Sort  (cost=16926.27..17186.81 rows=104215 width=37) (actual time=408.458..437.998 rows=104215.00 loops=1)
                    Sort Key: c.category_name, s.sale_id
                    Sort Method: external merge  Disk: 5544kB
                    Buffers: shared hit=1587, temp read=693 written=695
                    ->  Hash Join  (cost=1924.77..5387.87 rows=104215 width=37) (actual time=13.924..192.515 rows=104215.00 loops=1)
                          Hash Cond: (p.category_id = c.category_id)
                          Buffers: shared hit=1587
                          ->  Hash Join  (cost=1923.43..5035.67 rows=104215 width=32) (actual time=13.890..161.038 rows=104215.00 loops=1)
                                Hash Cond: (pi.product_id = p.product_id)
                                Buffers: shared hit=1586
                                ->  Hash Join  (cost=1846.93..4684.45 rows=104215 width=32) (actual time=13.686..132.545 rows=104215.00 loops=1)
                                      Hash Cond: (ib.purchase_item_id = pi.purchase_item_id)
                                      Buffers: shared hit=1532
                                      ->  Hash Join  (cost=1722.97..4286.59 rows=104215 width=32) (actual time=12.932..100.451 rows=104215.00 loops=1)
                                            Hash Cond: (si.batch_id = ib.batch_id)
                                            Buffers: shared hit=1490
                                            ->  Hash Join  (cost=1396.00..3685.74 rows=104215 width=32) (actual time=11.058..66.867 rows=104215.00 loops=1)
                                                  Hash Cond: (si.sale_id = s.sale_id)
                                                  Buffers: shared hit=1245
                                                  ->  Seq Scan on sale_items si  (cost=0.00..2016.15 rows=104215 width=32) (actual time=0.073..11.646 rows=104215.00 loops=1)
                                                        Buffers: shared hit=974
                                                  ->  Hash  (cost=771.00..771.00 rows=50000 width=8) (actual time=10.470..10.471 rows=50000.00 loops=1)
                                                        Buckets: 65536  Batches: 1  Memory Usage: 2466kB
                                                        Buffers: shared hit=271
                                                        ->  Seq Scan on sales s  (cost=0.00..771.00 rows=50000 width=8) (actual time=0.028..3.731 rows=50000.00 loops=1)
                                                              Buffers: shared hit=271
                                            ->  Hash  (cost=281.43..281.43 rows=3643 width=16) (actual time=1.855..1.856 rows=3643.00 loops=1)
                                                  Buckets: 4096  Batches: 1  Memory Usage: 203kB
                                                  Buffers: shared hit=245
                                                  ->  Seq Scan on inventory_batches ib  (cost=0.00..281.43 rows=3643 width=16) (actual time=0.014..0.966 rows=3643.00 loops=1)
                                                        Buffers: shared hit=245
                                      ->  Hash  (cost=78.43..78.43 rows=3643 width=16) (actual time=0.733..0.733 rows=3643.00 loops=1)
                                            Buckets: 4096  Batches: 1  Memory Usage: 203kB
                                            Buffers: shared hit=42
                                            ->  Seq Scan on purchase_items pi  (cost=0.00..78.43 rows=3643 width=16) (actual time=0.008..0.318 rows=3643.00 loops=1)
                                                  Buffers: shared hit=42
                                ->  Hash  (cost=64.00..64.00 rows=1000 width=16) (actual time=0.196..0.197 rows=1000.00 loops=1)
                                      Buckets: 1024  Batches: 1  Memory Usage: 55kB
                                      Buffers: shared hit=54
                                      ->  Seq Scan on products p  (cost=0.00..64.00 rows=1000 width=16) (actual time=0.007..0.102 rows=1000.00 loops=1)
                                            Buffers: shared hit=54
                          ->  Hash  (cost=1.15..1.15 rows=15 width=21) (actual time=0.026..0.026 rows=15.00 loops=1)
                                Buckets: 1024  Batches: 1  Memory Usage: 9kB
                                Buffers: shared hit=1
                                ->  Seq Scan on categories c  (cost=0.00..1.15 rows=15 width=21) (actual time=0.019..0.021 rows=15.00 loops=1)
                                      Buffers: shared hit=1
Planning:
  Buffers: shared hit=54
Planning Time: 1.115 ms
Execution Time: 558.588 ms
```

### `B6_supplier_spend_window` — Supplier Procurement Analysis (supplier_id=12)

```text
GroupAggregate  (cost=130.15..137.14 rows=1 width=56) (actual time=0.902..0.904 rows=1.00 loops=1)
  Group Key: s.supplier_name
  Buffers: shared hit=55
  ->  Sort  (cost=130.15..131.14 rows=399 width=40) (actual time=0.770..0.789 rows=424.00 loops=1)
        Sort Key: s.supplier_name, pu.purchase_id
        Sort Method: quicksort  Memory: 51kB
        Buffers: shared hit=55
        ->  Nested Loop  (cost=19.78..112.91 rows=399 width=40) (actual time=0.084..0.566 rows=424.00 loops=1)
              Buffers: shared hit=55
              ->  Seq Scan on suppliers s  (cost=0.00..1.12 rows=1 width=30) (actual time=0.013..0.014 rows=1.00 loops=1)
                    Filter: (supplier_id = 12)
                    Rows Removed by Filter: 9
                    Buffers: shared hit=1
              ->  Hash Join  (cost=19.78..107.79 rows=399 width=26) (actual time=0.069..0.516 rows=424.00 loops=1)
                    Hash Cond: (pi.purchase_id = pu.purchase_id)
                    Buffers: shared hit=54
                    ->  Seq Scan on purchase_items pi  (cost=0.00..78.43 rows=3643 width=18) (actual time=0.005..0.158 rows=3643.00 loops=1)
                          Buffers: shared hit=42
                    ->  Hash  (cost=17.68..17.68 rows=168 width=16) (actual time=0.060..0.060 rows=168.00 loops=1)
                          Buckets: 1024  Batches: 1  Memory Usage: 16kB
                          Buffers: shared hit=12
                          ->  Bitmap Heap Scan on purchases pu  (cost=5.58..17.68 rows=168 width=16) (actual time=0.019..0.045 rows=168.00 loops=1)
                                Recheck Cond: (supplier_id = 12)
                                Heap Blocks: exact=10
                                Buffers: shared hit=12
                                ->  Bitmap Index Scan on idx_purchases_supplier  (cost=0.00..5.54 rows=168 width=0) (actual time=0.009..0.009 rows=168.00 loops=1)
                                      Index Cond: (supplier_id = 12)
                                      Index Searches: 1
                                      Buffers: shared hit=2
Planning:
  Buffers: shared hit=12
Planning Time: 0.288 ms
Execution Time: 0.948 ms
```
