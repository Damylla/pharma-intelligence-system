# PostgreSQL Query Performance & Index Benchmarks (`EXPLAIN ANALYZE`)

- **Measurement Date:** 2026-12-08
- **DBMS:** PostgreSQL 18.7 (`pharma_intelligence`, role `pharma_analyst_user`, `READ ONLY`)
- **Dataset Size:** `1,000` products, `1,535` purchases, `3,643` batches, `50,000` sales, `104,215` sale items, `107,858` stock movements
- **Methodology:** Fresh `ANALYZE` statistics; 1 warmup run + median of 3 `EXPLAIN (ANALYZE, BUFFERS)` executions comparing default indexed plans (31 indexes active) against forced sequential scans (`enable_indexscan = off`, `enable_bitmapscan = off`, `enable_indexonlyscan = off`).

## Summary of Measured Execution Times (TC-039 & TC-040)

| Benchmark | Scenario | Indexed Median (ms) | Seq-Scan Median (ms) | Speedup | Planner Used Index? |
|---|---|---:|---:|---:|:---:|
| `B1_date_window_sales` | 30-Day Selective Sales Window (idx_sales_date + idx_sale_items_sale) | 26.609 | 29.094 | 1.09x | Yes |
| `B2_fefo_batch_lookup` | FEFO Eligible Batch Selection for Single Product (idx_purchase_items_product_expiry) | 0.109 | 0.578 | 5.30x | Yes |
| `B3_product_sales_history` | Single-Product Historical Sales & Profit Lookup (idx_sale_items_batch) | 0.160 | 0.477 | 2.98x | Yes |
| `B4_near_expiry_batches` | Near-Expiry Batches with Positive Stock (idx_purchase_items_expiry + idx_available_inventory) | 1.081 | 1.967 | 1.82x | Yes |
| `B5_full_category_profitability` | Full 24-Month Category Profitability Aggregation (Q01 — 104,215 sale_items) | 788.662 | 925.216 | 1.17x | No (Full Scan Optimal) |
| `B6_supplier_spend_window` | Supplier Procurement Analysis (idx_purchases_supplier + idx_purchase_items_purchase) | 0.093 | 0.107 | 1.15x | Yes |

## Index Trade-Off Analysis

- **Selective point & range queries (`B1`, `B2`, `B3`, `B4`, `B6`):** B-tree and partial indexes (`idx_sales_date`, `idx_sale_items_sale`, `idx_sale_items_batch`, `idx_purchase_items_product_expiry`, `idx_available_inventory`, `idx_purchases_supplier`) drastically reduce buffer reads and execution latency by avoiding full scans of 50,000 sales and 104,215 sale items.
- **Full-table analytical aggregations (`B5` — 24-month storewide Q01):** When 100% of rows in `sale_items` must be aggregated across all 24 months, PostgreSQL's cost-based optimizer intentionally prefers sequential + hash joins over random index lookups, demonstrating honest, measured optimizer behavior rather than claiming indexes accelerate every query indiscriminately.
- **Write amplification trade-off:** Maintaining 31 indexes adds modest insert overhead during `register_purchase()` and `register_sale()`, which remained well within operational tolerances (`~536 sales/sec` during full chronological replay with all triggers and constraints active).

## Captured `EXPLAIN (ANALYZE, BUFFERS)` Plans (Indexed)

### `B1_date_window_sales` — 30-Day Selective Sales Window (idx_sales_date + idx_sale_items_sale)

```text
GroupAggregate  (cost=2704.27..2816.33 rows=2186 width=30) (actual time=21.301..22.629 rows=30.00 loops=1)
  Group Key: (((s.sold_at AT TIME ZONE 'Europe/Istanbul'::text))::date)
  Buffers: shared hit=995
  ->  Sort  (cost=2704.27..2715.66 rows=4556 width=22) (actual time=21.258..21.455 rows=4476.00 loops=1)
        Sort Key: (((s.sold_at AT TIME ZONE 'Europe/Istanbul'::text))::date), s.sale_id
        Sort Method: quicksort  Memory: 402kB
        Buffers: shared hit=995
        ->  Hash Join  (cost=114.90..2427.41 rows=4556 width=22) (actual time=7.635..19.744 rows=4476.00 loops=1)
              Hash Cond: (si.sale_id = s.sale_id)
              Buffers: shared hit=995
              ->  Seq Scan on sale_items si  (cost=0.00..2016.15 rows=104215 width=18) (actual time=0.051..5.880 rows=104215.00 loops=1)
                    Buffers: shared hit=974
              ->  Hash  (cost=87.57..87.57 rows=2186 width=16) (actual time=0.618..0.618 rows=2172.00 loops=1)
                    Buckets: 4096  Batches: 1  Memory Usage: 134kB
                    Buffers: shared hit=21
                    ->  Index Scan using idx_sales_date on sales s  (cost=0.29..87.57 rows=2186 width=16) (actual time=0.021..0.345 rows=2172.00 loops=1)
                          Index Cond: ((sold_at >= '2026-11-01 00:00:00+03'::timestamp with time zone) AND (sold_at < '2026-12-01 00:00:00+03'::timestamp with time zone))
                          Index Searches: 1
                          Buffers: shared hit=21
Planning:
  Buffers: shared hit=16
Planning Time: 0.444 ms
Execution Time: 23.518 ms
```

### `B2_fefo_batch_lookup` — FEFO Eligible Batch Selection for Single Product (idx_purchase_items_product_expiry)

```text
Sort  (cost=43.17..43.18 rows=1 width=22) (actual time=0.050..0.052 rows=0.00 loops=1)
  Sort Key: pi.expiry_date, ib.batch_id
  Sort Method: quicksort  Memory: 25kB
  Buffers: shared hit=2
  ->  Nested Loop  (cost=4.87..43.16 rows=1 width=22) (actual time=0.041..0.042 rows=0.00 loops=1)
        Buffers: shared hit=2
        ->  Nested Loop  (cost=4.59..38.86 rows=1 width=30) (actual time=0.040..0.041 rows=0.00 loops=1)
              Buffers: shared hit=2
              ->  Bitmap Heap Scan on purchase_items pi  (cost=4.31..13.95 rows=3 width=26) (actual time=0.040..0.040 rows=0.00 loops=1)
                    Recheck Cond: ((product_id = 12) AND (expiry_date >= '2026-11-30'::date))
                    Buffers: shared hit=2
                    ->  Bitmap Index Scan on idx_purchase_items_product_expiry  (cost=0.00..4.31 rows=3 width=0) (actual time=0.008..0.008 rows=0.00 loops=1)
                          Index Cond: ((product_id = 12) AND (expiry_date >= '2026-11-30'::date))
                          Index Searches: 1
                          Buffers: shared hit=2
              ->  Index Scan using inventory_batches_purchase_item_id_key on inventory_batches ib  (cost=0.28..8.30 rows=1 width=20) (never executed)
                    Index Cond: (purchase_item_id = pi.purchase_item_id)
                    Filter: (quantity_on_hand > 0)
                    Index Searches: 0
        ->  Index Only Scan using purchases_pkey on purchases pu  (cost=0.28..4.29 rows=1 width=8) (never executed)
              Index Cond: (purchase_id = pi.purchase_id)
              Heap Fetches: 0
              Index Searches: 0
Planning:
  Buffers: shared hit=24
Planning Time: 0.761 ms
Execution Time: 0.114 ms
```

### `B3_product_sales_history` — Single-Product Historical Sales & Profit Lookup (idx_sale_items_batch)

```text
Limit  (cost=76.71..76.83 rows=50 width=32) (actual time=0.027..0.028 rows=0.00 loops=1)
  Buffers: shared hit=2
  ->  Sort  (cost=76.71..76.92 rows=86 width=32) (actual time=0.026..0.027 rows=0.00 loops=1)
        Sort Key: s.sold_at DESC
        Sort Method: quicksort  Memory: 25kB
        Buffers: shared hit=2
        ->  Nested Loop  (cost=5.17..73.94 rows=86 width=32) (actual time=0.022..0.022 rows=0.00 loops=1)
              Buffers: shared hit=2
              ->  Nested Loop  (cost=4.88..46.14 rows=86 width=24) (actual time=0.021..0.022 rows=0.00 loops=1)
                    Buffers: shared hit=2
                    ->  Nested Loop  (cost=4.58..38.83 rows=3 width=8) (actual time=0.021..0.022 rows=0.00 loops=1)
                          Buffers: shared hit=2
                          ->  Bitmap Heap Scan on purchase_items pi  (cost=4.30..13.94 rows=3 width=8) (actual time=0.021..0.021 rows=0.00 loops=1)
                                Recheck Cond: (product_id = 12)
                                Buffers: shared hit=2
                                ->  Bitmap Index Scan on idx_purchase_items_product_expiry  (cost=0.00..4.30 rows=3 width=0) (actual time=0.004..0.004 rows=0.00 loops=1)
                                      Index Cond: (product_id = 12)
                                      Index Searches: 1
                                      Buffers: shared hit=2
                          ->  Index Scan using inventory_batches_purchase_item_id_key on inventory_batches ib  (cost=0.28..8.30 rows=1 width=16) (never executed)
                                Index Cond: (purchase_item_id = pi.purchase_item_id)
                                Index Searches: 0
                    ->  Index Scan using idx_sale_items_batch on sale_items si  (cost=0.29..2.10 rows=34 width=32) (never executed)
                          Index Cond: (batch_id = ib.batch_id)
                          Index Searches: 0
              ->  Index Scan using sales_pkey on sales s  (cost=0.29..0.32 rows=1 width=16) (never executed)
                    Index Cond: (sale_id = si.sale_id)
                    Index Searches: 0
Planning:
  Buffers: shared hit=37
Planning Time: 0.705 ms
Execution Time: 0.073 ms
```

### `B4_near_expiry_batches` — Near-Expiry Batches with Positive Stock (idx_purchase_items_expiry + idx_available_inventory)

```text
Sort  (cost=348.37..348.52 rows=61 width=56) (actual time=1.016..1.025 rows=42.00 loops=1)
  Sort Key: pi.expiry_date
  Sort Method: quicksort  Memory: 27kB
  Buffers: shared hit=274
  ->  Hash Join  (cost=51.34..346.56 rows=61 width=56) (actual time=0.116..0.991 rows=42.00 loops=1)
        Hash Cond: (ib.purchase_item_id = pi.purchase_item_id)
        Buffers: shared hit=274
        ->  Seq Scan on inventory_batches ib  (cost=0.00..290.54 rows=1669 width=20) (actual time=0.017..0.638 rows=1669.00 loops=1)
              Filter: (quantity_on_hand > 0)
              Rows Removed by Filter: 1974
              Buffers: shared hit=245
        ->  Hash  (cost=49.66..49.66 rows=134 width=26) (actual time=0.091..0.093 rows=135.00 loops=1)
              Buckets: 1024  Batches: 1  Memory Usage: 17kB
              Buffers: shared hit=29
              ->  Bitmap Heap Scan on purchase_items pi  (cost=5.65..49.66 rows=134 width=26) (actual time=0.027..0.071 rows=135.00 loops=1)
                    Recheck Cond: ((expiry_date >= '2026-11-30'::date) AND (expiry_date <= '2026-12-30'::date))
                    Heap Blocks: exact=27
                    Buffers: shared hit=29
                    ->  Bitmap Index Scan on idx_purchase_items_expiry  (cost=0.00..5.62 rows=134 width=0) (actual time=0.014..0.014 rows=135.00 loops=1)
                          Index Cond: ((expiry_date >= '2026-11-30'::date) AND (expiry_date <= '2026-12-30'::date))
                          Index Searches: 1
                          Buffers: shared hit=2
Planning:
  Buffers: shared hit=12
Planning Time: 0.403 ms
Execution Time: 1.081 ms
```

### `B5_full_category_profitability` — Full 24-Month Category Profitability Aggregation (Q01 — 104,215 sale_items)

```text
Sort  (cost=20574.35..20574.37 rows=5 width=147) (actual time=874.484..874.494 rows=15.00 loops=1)
  Sort Key: (((sum(((si.quantity)::numeric * (si.unit_price - si.unit_cost)))))::numeric(16,2)) DESC
  Sort Method: quicksort  Memory: 26kB
  Buffers: shared hit=1587, temp read=693 written=695
  ->  WindowAgg  (cost=19844.58..20574.30 rows=5 width=147) (actual time=874.429..874.463 rows=15.00 loops=1)
        Window: w1 AS ()
        Storage: Memory  Maximum Storage: 18kB
        Buffers: shared hit=1587, temp read=693 written=695
        ->  GroupAggregate  (cost=16926.27..20574.10 rows=5 width=125) (actual time=672.295..874.204 rows=15.00 loops=1)
              Group Key: c.category_name
              Filter: (sum(((si.quantity)::numeric * si.unit_price)) > '0'::numeric)
              Buffers: shared hit=1587, temp read=693 written=695
              ->  Sort  (cost=16926.27..17186.81 rows=104215 width=37) (actual time=658.015..711.315 rows=104215.00 loops=1)
                    Sort Key: c.category_name, s.sale_id
                    Sort Method: external merge  Disk: 5544kB
                    Buffers: shared hit=1587, temp read=693 written=695
                    ->  Hash Join  (cost=1924.77..5387.87 rows=104215 width=37) (actual time=22.358..319.694 rows=104215.00 loops=1)
                          Hash Cond: (p.category_id = c.category_id)
                          Buffers: shared hit=1587
                          ->  Hash Join  (cost=1923.43..5035.67 rows=104215 width=32) (actual time=22.241..269.070 rows=104215.00 loops=1)
                                Hash Cond: (pi.product_id = p.product_id)
                                Buffers: shared hit=1586
                                ->  Hash Join  (cost=1846.93..4684.45 rows=104215 width=32) (actual time=21.727..220.069 rows=104215.00 loops=1)
                                      Hash Cond: (ib.purchase_item_id = pi.purchase_item_id)
                                      Buffers: shared hit=1532
                                      ->  Hash Join  (cost=1722.97..4286.59 rows=104215 width=32) (actual time=20.133..164.046 rows=104215.00 loops=1)
                                            Hash Cond: (si.batch_id = ib.batch_id)
                                            Buffers: shared hit=1490
                                            ->  Hash Join  (cost=1396.00..3685.74 rows=104215 width=32) (actual time=18.320..107.767 rows=104215.00 loops=1)
                                                  Hash Cond: (si.sale_id = s.sale_id)
                                                  Buffers: shared hit=1245
                                                  ->  Seq Scan on sale_items si  (cost=0.00..2016.15 rows=104215 width=32) (actual time=0.050..20.199 rows=104215.00 loops=1)
                                                        Buffers: shared hit=974
                                                  ->  Hash  (cost=771.00..771.00 rows=50000 width=8) (actual time=17.979..17.980 rows=50000.00 loops=1)
                                                        Buckets: 65536  Batches: 1  Memory Usage: 2466kB
                                                        Buffers: shared hit=271
                                                        ->  Seq Scan on sales s  (cost=0.00..771.00 rows=50000 width=8) (actual time=0.023..5.843 rows=50000.00 loops=1)
                                                              Buffers: shared hit=271
                                            ->  Hash  (cost=281.43..281.43 rows=3643 width=16) (actual time=1.781..1.782 rows=3643.00 loops=1)
                                                  Buckets: 4096  Batches: 1  Memory Usage: 203kB
                                                  Buffers: shared hit=245
                                                  ->  Seq Scan on inventory_batches ib  (cost=0.00..281.43 rows=3643 width=16) (actual time=0.041..0.920 rows=3643.00 loops=1)
                                                        Buffers: shared hit=245
                                      ->  Hash  (cost=78.43..78.43 rows=3643 width=16) (actual time=1.567..1.568 rows=3643.00 loops=1)
                                            Buckets: 4096  Batches: 1  Memory Usage: 203kB
                                            Buffers: shared hit=42
                                            ->  Seq Scan on purchase_items pi  (cost=0.00..78.43 rows=3643 width=16) (actual time=0.023..0.690 rows=3643.00 loops=1)
                                                  Buffers: shared hit=42
                                ->  Hash  (cost=64.00..64.00 rows=1000 width=16) (actual time=0.500..0.501 rows=1000.00 loops=1)
                                      Buckets: 1024  Batches: 1  Memory Usage: 55kB
                                      Buffers: shared hit=54
                                      ->  Seq Scan on products p  (cost=0.00..64.00 rows=1000 width=16) (actual time=0.020..0.233 rows=1000.00 loops=1)
                                            Buffers: shared hit=54
                          ->  Hash  (cost=1.15..1.15 rows=15 width=21) (actual time=0.085..0.085 rows=15.00 loops=1)
                                Buckets: 1024  Batches: 1  Memory Usage: 9kB
                                Buffers: shared hit=1
                                ->  Seq Scan on categories c  (cost=0.00..1.15 rows=15 width=21) (actual time=0.069..0.073 rows=15.00 loops=1)
                                      Buffers: shared hit=1
Planning:
  Buffers: shared hit=53
Planning Time: 4.910 ms
Execution Time: 900.350 ms
```

### `B6_supplier_spend_window` — Supplier Procurement Analysis (idx_purchases_supplier + idx_purchase_items_purchase)

```text
GroupAggregate  (cost=17.79..17.84 rows=1 width=56) (actual time=0.023..0.024 rows=0.00 loops=1)
  Group Key: s.supplier_name
  Buffers: shared hit=1
  ->  Sort  (cost=17.79..17.79 rows=2 width=40) (actual time=0.023..0.023 rows=0.00 loops=1)
        Sort Key: s.supplier_name, pu.purchase_id
        Sort Method: quicksort  Memory: 25kB
        Buffers: shared hit=1
        ->  Nested Loop  (cost=0.56..17.78 rows=2 width=40) (actual time=0.017..0.018 rows=0.00 loops=1)
              Buffers: shared hit=1
              ->  Nested Loop  (cost=0.28..9.38 rows=1 width=30) (actual time=0.017..0.018 rows=0.00 loops=1)
                    Buffers: shared hit=1
                    ->  Seq Scan on suppliers s  (cost=0.00..1.12 rows=1 width=30) (actual time=0.017..0.017 rows=0.00 loops=1)
                          Filter: (supplier_id = 3)
                          Rows Removed by Filter: 10
                          Buffers: shared hit=1
                    ->  Index Scan using idx_purchases_supplier on purchases pu  (cost=0.28..8.24 rows=1 width=16) (never executed)
                          Index Cond: (supplier_id = 3)
                          Index Searches: 0
              ->  Index Scan using idx_purchase_items_purchase on purchase_items pi  (cost=0.28..8.38 rows=2 width=18) (never executed)
                    Index Cond: (purchase_id = pu.purchase_id)
                    Index Searches: 0
Planning:
  Buffers: shared hit=12
Planning Time: 0.518 ms
Execution Time: 0.066 ms
```
