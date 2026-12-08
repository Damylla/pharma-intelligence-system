"""
Pharma Intelligence System
Chronological 24-month synthetic pharmacy operations simulator.

Generates reproducible, chronologically consistent purchases, periodic
selling-price updates, product deactivations, and exactly 50,000 sales
transactions from 2024-12-01 through 2026-11-30 (seed=42, Europe/Istanbul).

Key guarantees:
- Strict separation between database table columns and simulation features.
- Zero sales before inventory acquisition.
- Zero negative stock and zero expired-batch sales.
- Strict FEFO batch allocation mirroring PostgreSQL's register_sale().
- Historical selling price and acquisition cost preservation.
- Realistic expired, near-expiry, low-stock, out-of-stock, slow-moving,
  and inactive product cohorts as of REFERENCE_DATE (2026-11-30).
"""

from dataclasses import dataclass
from datetime import date, datetime, time, timedelta
import hashlib
import json
from pathlib import Path
from typing import Dict, List, Optional, Tuple
from zoneinfo import ZoneInfo

import numpy as np
import pandas as pd

from src.synthetic.config import (
    CATEGORIES,
    CURRENCY,
    END_DATE,
    MAX_BASKET_SIZE,
    MAX_ITEM_QUANTITY,
    MAX_SHELF_LIFE_DAYS,
    MIN_BASKET_SIZE,
    MIN_ITEM_QUANTITY,
    MIN_SHELF_LIFE_DAYS,
    N_MANUFACTURERS,
    N_PRODUCTS,
    N_SALES,
    N_SUPPLIERS,
    OUTPUT_DIR,
    RANDOM_SEED,
    REFERENCE_DATE,
    START_DATE,
    TIMEZONE,
    validate_config,
)
from src.synthetic.demand import (
    BASKET_SIZE_PROBS,
    CATEGORY_AFFINITIES,
    ITEM_QTY_PROBS,
    PRICE_REVISION_DATES,
    SUPPLIER_COST_FACTORS,
    generate_daily_sales_counts,
    get_category_seasonality,
)
from src.synthetic.master_data import (
    generate_master_data,
    save_master_data,
    validate_master_data,
)


TZ = ZoneInfo(TIMEZONE)

PRODUCT_DB_COLUMNS = [
    "product_id",
    "category_id",
    "manufacturer_id",
    "barcode",
    "product_name",
    "selling_price",
    "minimum_stock",
    "is_active",
]

PRODUCT_SIM_COLUMNS = [
    "product_id",
    "base_unit_cost",
    "target_margin",
    "popularity",
    "preferred_supplier_id",
]


@dataclass
class SimBatch:
    batch_seq: int
    purchase_id: int
    purchase_item_id: int
    product_id: int
    supplier_id: int
    lot_number: str
    expiry_date: date
    purchased_at: datetime
    unit_cost: float
    initial_quantity: int
    quantity_on_hand: int


def _iso_ts(dt: date, hour: int, minute: int, second: int) -> str:
    return datetime(dt.year, dt.month, dt.day, hour, minute, second, tzinfo=TZ).isoformat()


def _dt_ts(dt: date, hour: int, minute: int, second: int) -> datetime:
    return datetime(dt.year, dt.month, dt.day, hour, minute, second, tzinfo=TZ)


def _eligible_stock(batches: List[SimBatch], on_date: date, at_ts: datetime) -> int:
    return sum(
        b.quantity_on_hand
        for b in batches
        if b.quantity_on_hand > 0 and b.expiry_date >= on_date and b.purchased_at <= at_ts
    )


def _allocate_fefo(
    batches: List[SimBatch], requested: int, on_date: date, at_ts: datetime
) -> List[Tuple[SimBatch, int]]:
    eligible = [
        b
        for b in batches
        if b.quantity_on_hand > 0 and b.expiry_date >= on_date and b.purchased_at <= at_ts
    ]
    eligible.sort(key=lambda b: (b.expiry_date, b.batch_seq))
    allocations: List[Tuple[SimBatch, int]] = []
    remaining = requested
    for b in eligible:
        if remaining == 0:
            break
        take = min(remaining, b.quantity_on_hand)
        allocations.append((b, take))
        remaining -= take
    if remaining > 0:
        raise RuntimeError(f"FEFO allocation failed: missing {remaining} units")
    for b, take in allocations:
        b.quantity_on_hand -= take
    return allocations


def run_simulation(output_dir: Path = OUTPUT_DIR) -> Dict[str, object]:
    """Run the full 24-month chronological synthetic pharmacy simulation."""
    validate_config()
    rng = np.random.default_rng(RANDOM_SEED)

    # 1. Master data (strictly deterministic via existing master_data.py)
    master = generate_master_data()
    validate_master_data(master)

    categories_df = master["categories"].copy()
    manufacturers_df = master["manufacturers"].copy()
    suppliers_df = master["suppliers"].copy()
    products_full = master["products"].copy()

    cat_id_to_name = dict(
        zip(categories_df["category_id"], categories_df["category_name"])
    )

    # Separate DB columns from simulation-only columns
    products_db_initial = products_full[PRODUCT_DB_COLUMNS].copy()
    products_sim = products_full[PRODUCT_SIM_COLUMNS].copy()

    # Build lookup arrays (indexed by 0..N_PRODUCTS-1, product_id = idx + 1)
    product_ids = products_full["product_id"].to_numpy(dtype=np.int64)
    cat_ids = products_full["category_id"].to_numpy(dtype=np.int64)
    cat_names = [cat_id_to_name[int(cid)] for cid in cat_ids]
    min_stocks = products_full["minimum_stock"].to_numpy(dtype=np.int64)
    popularities = products_full["popularity"].to_numpy(dtype=np.float64)
    pref_suppliers = products_full["preferred_supplier_id"].to_numpy(dtype=np.int64)
    current_prices = products_full["selling_price"].to_numpy(dtype=np.float64).copy()
    current_base_costs = products_full["base_unit_cost"].to_numpy(dtype=np.float64).copy()
    is_active = np.ones(N_PRODUCTS, dtype=bool)

    # Assign 2 alternate suppliers per product so supplier cost comparison covers identical SKUs
    alt_suppliers: Dict[int, List[int]] = {}
    for pid in range(1, N_PRODUCTS + 1):
        pref = int(pref_suppliers[pid - 1])
        candidates = [s for s in range(1, N_SUPPLIERS + 1) if s != pref]
        chosen = rng.choice(candidates, size=2, replace=False).tolist()
        alt_suppliers[pid] = [int(c) for c in chosen]

    # Select deliberate cohorts (deterministic from RNG, low/moderate popularity)
    sorted_by_pop = np.argsort(popularities)  # lowest to highest popularity

    # ~12 dead-stock products (never sold, ensures FR-031 / TC-023 unsold product query has clear data)
    dead_stock_indices = set(int(i) for i in sorted_by_pop[:12])

    # ~25 products deactivated during 2026 (after having earlier sales history -> BR-006, BR-023)
    mid_low_pool = [int(i) for i in sorted_by_pop[40:340]]
    deactivate_indices = set(
        int(i) for i in rng.choice(mid_low_pool, size=25, replace=False)
    )
    deactivation_schedule: Dict[date, List[int]] = {}
    for idx in sorted(deactivate_indices):
        # Schedule deactivation between 2026-06-15 and 2026-10-25
        offset_days = int(rng.integers(0, 132))
        deact_date = date(2026, 6, 15) + timedelta(days=offset_days)
        deactivation_schedule.setdefault(deact_date, []).append(idx)

    # ~115 medium/high-velocity products whose replenishment pauses in mid-Oct 2026
    # to create realistic low-stock (~40-65) and out-of-stock (~12-25) alerts on 2026-11-30
    high_mid_pool = [
        int(i)
        for i in sorted_by_pop[320:]
        if i not in dead_stock_indices and i not in deactivate_indices
    ]
    late_pause_indices = set(
        int(i) for i in rng.choice(high_mid_pool, size=140, replace=False)
    )
    late_pause_cutoff = date(2026, 9, 5)

    # ~60 products with shorter shelf lives to ensure realistic expired (~90-170 batches)
    # and near-expiry (~45-90 batches) risk cohorts without excessive storewide waste
    short_shelf_pool = [
        int(i) for i in sorted_by_pop[15:260] if i not in deactivate_indices
    ]
    short_shelf_indices = set(
        int(i) for i in rng.choice(short_shelf_pool, size=60, replace=False)
    )

    # Precompute daily sales counts summing to EXACTLY N_SALES (50,000)
    sim_dates, daily_sales_counts = generate_daily_sales_counts(rng)

    # In-memory state containers
    batches_by_product: Dict[int, List[SimBatch]] = {pid: [] for pid in range(1, N_PRODUCTS + 1)}
    purchases_rows: List[dict] = []
    purchase_items_rows: List[dict] = []
    sales_rows: List[dict] = []
    sale_requests_rows: List[dict] = []
    expected_sale_items_rows: List[dict] = []
    product_events_rows: List[dict] = []

    next_purchase_id = 1
    next_purchase_item_id = 1
    next_batch_seq = 1
    next_sale_id = 1
    next_sale_item_id = 1
    next_event_id = 1

    # Cumulative cost drift factor per revision
    cost_multiplier = np.ones(N_PRODUCTS, dtype=np.float64)

    def create_purchase_order(
        supplier_id: int,
        purchased_at: datetime,
        items: List[Tuple[int, int, int]],  # (product_id, quantity, shelf_life_days)
    ):
        nonlocal next_purchase_id, next_purchase_item_id, next_batch_seq
        pid_header = next_purchase_id
        next_purchase_id += 1
        purchases_rows.append(
            {
                "purchase_id": pid_header,
                "supplier_id": supplier_id,
                "purchased_at": purchased_at.isoformat(),
            }
        )
        purch_date = purchased_at.date()
        # Sort by product_id to match register_purchase's deterministic ordering
        for product_id, qty, shelf_days in sorted(items, key=lambda x: x[0]):
            idx = product_id - 1
            supplier_factor = SUPPLIER_COST_FACTORS[supplier_id]
            micro_noise = float(rng.uniform(0.975, 1.025))
            raw_cost = current_base_costs[idx] * cost_multiplier[idx] * supplier_factor * micro_noise
            # Keep unit_cost strictly positive and below current selling price
            unit_cost = round(min(max(1.0, raw_cost), current_prices[idx] * 0.93), 2)
            expiry_dt = purch_date + timedelta(days=shelf_days)
            lot_no = f"LOT-{purch_date.strftime('%Y%m%d')}-{product_id:04d}-{next_batch_seq:05d}"

            pitem_id = next_purchase_item_id
            next_purchase_item_id += 1
            bseq = next_batch_seq
            next_batch_seq += 1

            purchase_items_rows.append(
                {
                    "purchase_item_id": pitem_id,
                    "purchase_id": pid_header,
                    "product_id": product_id,
                    "lot_number": lot_no,
                    "expiry_date": expiry_dt.isoformat(),
                    "quantity": int(qty),
                    "unit_cost": unit_cost,
                }
            )

            batches_by_product[product_id].append(
                SimBatch(
                    batch_seq=bseq,
                    purchase_id=pid_header,
                    purchase_item_id=pitem_id,
                    product_id=product_id,
                    supplier_id=supplier_id,
                    lot_number=lot_no,
                    expiry_date=expiry_dt,
                    purchased_at=purchased_at,
                    unit_cost=unit_cost,
                    initial_quantity=int(qty),
                    quantity_on_hand=int(qty),
                )
            )

    def choose_shelf_life(idx: int, on_date: date) -> int:
        # Short shelf-life cohort -> realistic expired & near-expiry risk cohorts
        if idx in short_shelf_indices:
            return int(rng.integers(MIN_SHELF_LIFE_DAYS, 260))
        cat = cat_names[idx]
        if cat in ("Medical Devices", "First Aid"):
            return int(rng.integers(680, MAX_SHELF_LIFE_DAYS + 1))
        if cat in ("Food Supplements", "Vitamins & Minerals", "Digestive Health", "Cold & Flu"):
            return int(rng.integers(520, 960))
        return int(rng.integers(580, MAX_SHELF_LIFE_DAYS + 1))

    # 2. Opening Stock Purchases on START_DATE (07:30..07:39+03:00, grouped by supplier)
    opening_by_supplier: Dict[int, List[Tuple[int, int, int]]] = {}
    for idx in range(N_PRODUCTS):
        pid = idx + 1
        sup_id = int(pref_suppliers[idx])
        pop = popularities[idx]
        init_qty = int(max(min_stocks[idx] * 2, min(140, round(12 + pop * 18))))
        if idx in dead_stock_indices:
            init_qty = int(rng.integers(6, 18))
        shelf_days = choose_shelf_life(idx, START_DATE)
        opening_by_supplier.setdefault(sup_id, []).append((pid, init_qty, shelf_days))

    for s_offset, sup_id in enumerate(sorted(opening_by_supplier)):
        create_purchase_order(
            supplier_id=sup_id,
            purchased_at=_dt_ts(START_DATE, 7, 30 + s_offset, 0),
            items=opening_by_supplier[sup_id],
        )

    # Precompute category -> product indices mapping for fast affinity lookup
    cat_to_indices: Dict[str, np.ndarray] = {}
    for cat in CATEGORIES:
        cat_to_indices[cat] = np.array(
            [i for i, cn in enumerate(cat_names) if cn == cat], dtype=np.int64
        )

    # Category seasonal multiplier matrix (12 months x 1000 products)
    month_prod_season = np.zeros((12, N_PRODUCTS), dtype=np.float64)
    for m in range(1, 13):
        sample_dt = date(2025, m, 15)
        for idx in range(N_PRODUCTS):
            month_prod_season[m - 1, idx] = get_category_seasonality(cat_names[idx], sample_dt)

    # Base popularity weights (zero out dead-stock cohort so they stay unsold)
    base_pop_weights = popularities.copy()
    for idx in dead_stock_indices:
        base_pop_weights[idx] = 0.0

    # 3. Chronological Day-by-Day Simulation (730 days)
    price_revision_set = set(PRICE_REVISION_DATES)

    for day_idx, current_date in enumerate(sim_dates):
        # 3a. Quarterly historical price & cost revision events at 08:00
        if current_date in price_revision_set:
            ev_ts = _iso_ts(current_date, 8, 0, 0)
            for idx in range(N_PRODUCTS):
                if not is_active[idx]:
                    continue
                # Modest periodic adjustment (+1.5% to +3.8% per quarter)
                price_bump = float(rng.uniform(1.015, 1.038))
                cost_bump = float(rng.uniform(1.012, 1.036))
                new_price = round(float(current_prices[idx] * price_bump), 2)
                current_prices[idx] = new_price
                cost_multiplier[idx] *= cost_bump
                product_events_rows.append(
                    {
                        "event_id": next_event_id,
                        "event_type": "PRICE_UPDATE",
                        "event_at": ev_ts,
                        "product_id": idx + 1,
                        "new_selling_price": new_price,
                        "new_is_active": "",
                    }
                )
                next_event_id += 1

        # 3b. Scheduled product deactivations at 08:05
        if current_date in deactivation_schedule:
            ev_ts = _iso_ts(current_date, 8, 5, 0)
            for idx in deactivation_schedule[current_date]:
                is_active[idx] = False
                product_events_rows.append(
                    {
                        "event_id": next_event_id,
                        "event_type": "DEACTIVATE",
                        "event_at": ev_ts,
                        "product_id": idx + 1,
                        "new_selling_price": "",
                        "new_is_active": False,
                    }
                )
                next_event_id += 1

        # 3c. Morning replenishment check (every 3 days, plus on final near-expiry window)
        morning_ts = _dt_ts(current_date, 8, 30, 0)
        if day_idx > 0 and (day_idx % 3 == 0 or current_date == date(2026, 9, 15)):
            replenish_by_supplier: Dict[int, List[Tuple[int, int, int]]] = {}
            for idx in range(N_PRODUCTS):
                if not is_active[idx] or idx in dead_stock_indices:
                    continue
                if idx in late_pause_indices and current_date >= late_pause_cutoff:
                    continue
                pid = idx + 1
                avail = _eligible_stock(batches_by_product[pid], current_date, morning_ts)
                reorder_point = int(max(min_stocks[idx] + 3, round(min_stocks[idx] * 1.65)))
                if avail <= reorder_point:
                    pop = popularities[idx]
                    order_qty = int(max(min_stocks[idx] * 2, min(160, round(10 + pop * 16))))
                    # 68% preferred supplier, 32% alternate supplier -> apples-to-apples comparison!
                    if rng.random() < 0.68:
                        sup_id = int(pref_suppliers[idx])
                    else:
                        sup_id = int(rng.choice(alt_suppliers[pid]))
                    shelf_days = choose_shelf_life(idx, current_date)
                    # Seed a clean realistic near-expiry cohort on 2026-09-15 (expiring Dec 2026)
                    if current_date == date(2026, 9, 15) and idx in short_shelf_indices:
                        shelf_days = int(rng.integers(78, 104))  # 2026-12-02 .. 2026-12-28
                    replenish_by_supplier.setdefault(sup_id, []).append(
                        (pid, order_qty, shelf_days)
                    )

            for s_offset, sup_id in enumerate(sorted(replenish_by_supplier)):
                create_purchase_order(
                    supplier_id=sup_id,
                    purchased_at=_dt_ts(current_date, 8, 30 + (s_offset % 25), (s_offset * 5) % 60),
                    items=replenish_by_supplier[sup_id],
                )

        # Ensure a few dedicated near-expiry batches exist on 2026-09-02 (90+ days valid at purchase,
        # expiring 2026-12-02 .. 2026-12-27 so 1..27 days from REFERENCE_DATE 2026-11-30)
        if current_date == date(2026, 9, 2):
            near_exp_by_sup: Dict[int, List[Tuple[int, int, int]]] = {}
            for idx in sorted(list(short_shelf_indices))[:24]:
                if not is_active[idx]:
                    continue
                pid = idx + 1
                sup_id = int(pref_suppliers[idx])
                shelf_days = int(rng.integers(91, 117))  # >=90d valid at purchase; expires Dec 2..28, 2026
                near_exp_by_sup.setdefault(sup_id, []).append((pid, int(rng.integers(6, 16)), shelf_days))
            for s_offset, sup_id in enumerate(sorted(near_exp_by_sup)):
                create_purchase_order(
                    supplier_id=sup_id,
                    purchased_at=_dt_ts(current_date, 8, 55, s_offset),
                    items=near_exp_by_sup[sup_id],
                )

        # 3d. Generate today's sales transactions in chronological order (09:00..20:59)
        n_today = int(daily_sales_counts[day_idx])
        # Generate strictly sorted timestamps within opening hours (12 hours = 43,200 seconds)
        sale_seconds = np.sort(rng.integers(0, 43200, size=n_today))

        # Precompute current day's available stock per product & base weights
        day_open_ts = _dt_ts(current_date, 9, 0, 0)
        avail_arr = np.array(
            [
                _eligible_stock(batches_by_product[pid], current_date, day_open_ts)
                if is_active[pid - 1]
                else 0
                for pid in range(1, N_PRODUCTS + 1)
            ],
            dtype=np.int64,
        )
        day_weights = base_pop_weights * month_prod_season[current_date.month - 1]

        # Emergency replenishment safeguard if total eligible items < n_today * 5
        if int(np.count_nonzero(avail_arr > 0)) < 25:
            emerg_items: Dict[int, List[Tuple[int, int, int]]] = {}
            for idx in range(N_PRODUCTS):
                if is_active[idx] and idx not in dead_stock_indices and avail_arr[idx] < 10:
                    sup_id = int(pref_suppliers[idx])
                    emerg_items.setdefault(sup_id, []).append((idx + 1, 30, 365))
                    avail_arr[idx] += 30
            for s_offset, sup_id in enumerate(sorted(emerg_items)):
                create_purchase_order(
                    supplier_id=sup_id,
                    purchased_at=_dt_ts(current_date, 8, 58, s_offset),
                    items=emerg_items[sup_id],
                )

        for sec_offset in sale_seconds:
            sec_int = int(sec_offset)
            h = 9 + (sec_int // 3600)
            m = (sec_int % 3600) // 60
            s = sec_int % 60
            sold_at = _dt_ts(current_date, h, m, s)

            eligible_mask = (avail_arr > 0) & is_active & (day_weights > 0)
            eligible_indices = np.where(eligible_mask)[0]
            if len(eligible_indices) == 0:
                raise RuntimeError(f"No eligible stocked products left on {current_date}")

            target_basket = int(
                rng.choice(
                    np.arange(MIN_BASKET_SIZE, MAX_BASKET_SIZE + 1),
                    p=BASKET_SIZE_PROBS,
                )
            )
            basket_size = min(target_basket, len(eligible_indices))

            # Sample anchor product
            w_elig = day_weights[eligible_indices]
            p_elig = w_elig / w_elig.sum()
            anchor_idx = int(rng.choice(eligible_indices, p=p_elig))
            chosen_indices = [anchor_idx]

            # Sample remaining basket products with co-purchase category affinity boost
            if basket_size > 1:
                anchor_cat = cat_names[anchor_idx]
                affinity_cats = set(CATEGORY_AFFINITIES.get(anchor_cat, []))
                rem_mask = eligible_mask.copy()
                rem_mask[anchor_idx] = False
                rem_indices = np.where(rem_mask)[0]
                rem_weights = day_weights[rem_indices].copy()
                for pos, ridx in enumerate(rem_indices):
                    if cat_names[ridx] in affinity_cats:
                        rem_weights[pos] *= 2.4
                rem_probs = rem_weights / rem_weights.sum()
                extra = rng.choice(
                    rem_indices,
                    size=basket_size - 1,
                    replace=False,
                    p=rem_probs,
                )
                chosen_indices.extend(int(e) for e in extra)

            # Sort chosen products by product_id to match register_sale deterministic order
            chosen_indices.sort()

            sale_id = next_sale_id
            next_sale_id += 1
            sales_rows.append(
                {
                    "sale_id": sale_id,
                    "sold_at": sold_at.isoformat(),
                }
            )

            for idx in chosen_indices:
                pid = idx + 1
                desired_qty = int(
                    rng.choice(
                        np.arange(MIN_ITEM_QUANTITY, MAX_ITEM_QUANTITY + 1),
                        p=ITEM_QTY_PROBS,
                    )
                )
                qty = min(desired_qty, int(avail_arr[idx]))
                avail_arr[idx] -= qty

                sale_requests_rows.append(
                    {
                        "sale_id": sale_id,
                        "product_id": pid,
                        "quantity": qty,
                    }
                )

                allocs = _allocate_fefo(
                    batches_by_product[pid], qty, current_date, sold_at
                )
                unit_price = round(float(current_prices[idx]), 2)
                for batch_obj, alloc_qty in allocs:
                    expected_sale_items_rows.append(
                        {
                            "sale_item_id": next_sale_item_id,
                            "sale_id": sale_id,
                            "batch_seq": batch_obj.batch_seq,
                            "product_id": pid,
                            "quantity": alloc_qty,
                            "unit_price": unit_price,
                            "unit_cost": batch_obj.unit_cost,
                        }
                    )
                    next_sale_item_id += 1

    # 4. Build DataFrames & Save Artifacts
    output_dir.mkdir(parents=True, exist_ok=True)
    save_master_data(master)

    purchases_df = pd.DataFrame(purchases_rows)
    purchase_items_df = pd.DataFrame(purchase_items_rows)
    sales_df = pd.DataFrame(sales_rows)
    sale_requests_df = pd.DataFrame(sale_requests_rows)
    expected_sale_items_df = pd.DataFrame(expected_sale_items_rows)
    product_events_df = pd.DataFrame(product_events_rows)

    artifacts = {
        "products_db": products_db_initial,
        "products_simulation_features": products_sim,
        "purchases": purchases_df,
        "purchase_items": purchase_items_df,
        "sales": sales_df,
        "sale_requests": sale_requests_df,
        "expected_sale_items": expected_sale_items_df,
        "product_events": product_events_df,
    }

    checksums: Dict[str, str] = {}
    for name, frame in artifacts.items():
        path = output_dir / f"{name}.csv"
        frame.to_csv(path, index=False, encoding="utf-8")
        checksums[f"{name}.csv"] = hashlib.sha256(path.read_bytes()).hexdigest()

    for name in ["categories", "manufacturers", "suppliers", "products"]:
        path = output_dir / f"{name}.csv"
        checksums[f"{name}.csv"] = hashlib.sha256(path.read_bytes()).hexdigest()

    # Compute snapshot risk summary as of REFERENCE_DATE (2026-11-30)
    ref_ts = _dt_ts(REFERENCE_DATE, 23, 59, 59)
    expired_batches = 0
    expired_units = 0
    near_expiry_batches = 0
    near_expiry_units = 0
    low_stock_products = 0
    out_of_stock_products = 0
    inactive_count = int(np.sum(~is_active))

    for pid in range(1, N_PRODUCTS + 1):
        idx = pid - 1
        avail_ref = 0
        for b in batches_by_product[pid]:
            if b.quantity_on_hand <= 0:
                continue
            if b.expiry_date < REFERENCE_DATE:
                expired_batches += 1
                expired_units += b.quantity_on_hand
            else:
                if is_active[idx]:
                    avail_ref += b.quantity_on_hand
                if b.expiry_date <= REFERENCE_DATE + timedelta(days=30):
                    near_expiry_batches += 1
                    near_expiry_units += b.quantity_on_hand
        if is_active[idx]:
            if avail_ref == 0:
                out_of_stock_products += 1
            elif avail_ref < int(min_stocks[idx]):
                low_stock_products += 1

    total_revenue = round(
        float((expected_sale_items_df["quantity"] * expected_sale_items_df["unit_price"]).sum()),
        2,
    )
    total_cogs = round(
        float((expected_sale_items_df["quantity"] * expected_sale_items_df["unit_cost"]).sum()),
        2,
    )
    total_profit = round(total_revenue - total_cogs, 2)

    metadata = {
        "random_seed": RANDOM_SEED,
        "timezone": TIMEZONE,
        "currency": CURRENCY,
        "start_date": START_DATE.isoformat(),
        "end_date": END_DATE.isoformat(),
        "reference_date": REFERENCE_DATE.isoformat(),
        "disclaimer": (
            "All product prices, margins, demand curves, seasonal patterns, and transaction "
            "records are purely synthetic modeling assumptions generated for academic and "
            "portfolio demonstration. They do not represent real pharmacy or patient data."
        ),
        "counts": {
            "categories": len(categories_df),
            "manufacturers": len(manufacturers_df),
            "suppliers": len(suppliers_df),
            "products": len(products_db_initial),
            "purchases": len(purchases_df),
            "purchase_items": len(purchase_items_df),
            "sales": len(sales_df),
            "sale_requests": len(sale_requests_df),
            "expected_sale_items": len(expected_sale_items_df),
            "product_events": len(product_events_df),
            "price_updates": int((product_events_df["event_type"] == "PRICE_UPDATE").sum()),
            "product_deactivations": int((product_events_df["event_type"] == "DEACTIVATE").sum()),
        },
        "expected_financials_try": {
            "total_revenue": total_revenue,
            "total_cogs": total_cogs,
            "total_gross_profit": total_profit,
            "gross_margin_pct": round((total_profit / total_revenue) * 100.0, 2) if total_revenue else 0.0,
        },
        "reference_date_snapshot": {
            "reference_date": REFERENCE_DATE.isoformat(),
            "expired_batches": expired_batches,
            "expired_units": expired_units,
            "near_expiry_30d_batches": near_expiry_batches,
            "near_expiry_30d_units": near_expiry_units,
            "low_stock_active_products": low_stock_products,
            "out_of_stock_active_products": out_of_stock_products,
            "inactive_products": inactive_count,
            "never_sold_products": len(dead_stock_indices),
        },
        "sha256_checksums": checksums,
    }

    meta_path = output_dir / "simulation_metadata.json"
    meta_path.write_text(json.dumps(metadata, indent=2), encoding="utf-8")
    return metadata


if __name__ == "__main__":
    summary = run_simulation()
    print("=" * 62)
    print("PHARMA INTELLIGENCE SYSTEM - SYNTHETIC SIMULATION COMPLETE")
    print("=" * 62)
    for k, v in summary["counts"].items():
        print(f"  {k:24s}: {v:,}")
    print("\nEXPECTED 24-MONTH FINANCIALS (TRY)")
    for k, v in summary["expected_financials_try"].items():
        print(f"  {k:24s}: {v:,.2f}")
    print("\nSNAPSHOT AS OF REFERENCE DATE (2026-11-30)")
    for k, v in summary["reference_date_snapshot"].items():
        print(f"  {k:30s}: {v}")
    print("\nSUCCESS: Synthetic operational dataset generated.")
