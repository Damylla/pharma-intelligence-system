"""
Pharma Intelligence System
Synthetic demand, seasonality, basket affinity, and price evolution model.

IMPORTANT ACADEMIC DISCLOSURE:
All seasonal indices, weekday multipliers, basket sizes, category affinities,
and historical price/cost trajectories defined in this module are explicitly
hypothetical synthetic modeling assumptions. They do NOT represent verified
real-world pharmacy statistics or clinical demand data.
"""

from datetime import date, timedelta
from typing import Dict, List, Tuple

import numpy as np

from src.synthetic.config import (
    CATEGORIES,
    END_DATE,
    N_SALES,
    START_DATE,
)


# Monthly seasonality multipliers by category (index 0 = January .. 11 = December)
CATEGORY_SEASONALITY: Dict[str, List[float]] = {
    "Vitamins & Minerals": [1.32, 1.28, 1.18, 1.00, 0.88, 0.78, 0.75, 0.80, 1.02, 1.18, 1.28, 1.35],
    "Food Supplements": [1.22, 1.18, 1.12, 1.05, 0.96, 0.88, 0.84, 0.86, 1.02, 1.12, 1.18, 1.24],
    "Dermocosmetics": [1.08, 1.05, 1.08, 1.06, 1.00, 0.92, 0.88, 0.90, 1.04, 1.10, 1.15, 1.22],
    "Skin Care": [1.14, 1.12, 1.06, 1.00, 0.94, 0.88, 0.86, 0.88, 1.00, 1.08, 1.14, 1.18],
    "Hair Care": [1.02, 1.00, 1.04, 1.06, 1.02, 0.96, 0.94, 0.96, 1.06, 1.08, 1.04, 1.02],
    "Sun Care": [0.35, 0.38, 0.55, 0.95, 1.65, 2.25, 2.45, 2.15, 1.20, 0.60, 0.40, 0.36],
    "Cold & Flu": [2.05, 1.92, 1.48, 0.90, 0.55, 0.42, 0.38, 0.44, 0.85, 1.35, 1.78, 2.10],
    "Pain Relief": [1.10, 1.08, 1.02, 0.98, 0.96, 0.94, 0.94, 0.95, 1.00, 1.04, 1.08, 1.12],
    "Digestive Health": [1.04, 1.00, 0.98, 0.98, 1.02, 1.08, 1.12, 1.10, 1.02, 0.98, 1.00, 1.08],
    "Oral Care": [1.00, 0.98, 1.00, 1.02, 1.02, 1.00, 0.98, 0.98, 1.02, 1.02, 1.00, 1.02],
    "Baby & Mother Care": [1.04, 1.02, 1.02, 1.04, 1.04, 1.00, 0.98, 0.98, 1.02, 1.04, 1.04, 1.06],
    "First Aid": [0.88, 0.86, 0.94, 1.05, 1.14, 1.22, 1.25, 1.20, 1.06, 0.96, 0.90, 0.88],
    "Medical Devices": [1.18, 1.14, 1.04, 0.96, 0.90, 0.86, 0.84, 0.86, 0.98, 1.08, 1.16, 1.22],
    "Personal Care": [1.00, 0.98, 1.00, 1.02, 1.04, 1.04, 1.02, 1.02, 1.02, 1.00, 1.02, 1.08],
    "Eye & Ear Care": [0.95, 0.94, 1.12, 1.32, 1.30, 1.08, 0.96, 0.94, 1.02, 0.98, 0.95, 0.94],
}

# Weekday traffic multipliers (0 = Monday .. 6 = Sunday)
WEEKDAY_MULTIPLIERS: List[float] = [1.05, 1.00, 1.02, 1.05, 1.16, 1.20, 0.56]

# Co-purchase category affinity boosts (anchor_category -> complementary categories)
CATEGORY_AFFINITIES: Dict[str, List[str]] = {
    "Cold & Flu": ["Vitamins & Minerals", "Pain Relief", "Medical Devices"],
    "Vitamins & Minerals": ["Food Supplements", "Cold & Flu"],
    "Food Supplements": ["Vitamins & Minerals", "Digestive Health"],
    "Sun Care": ["Skin Care", "Dermocosmetics"],
    "Dermocosmetics": ["Skin Care", "Sun Care", "Hair Care"],
    "Skin Care": ["Dermocosmetics", "Personal Care", "Sun Care"],
    "Hair Care": ["Personal Care", "Skin Care"],
    "Oral Care": ["Personal Care"],
    "Baby & Mother Care": ["Personal Care", "Skin Care"],
    "First Aid": ["Pain Relief", "Personal Care"],
    "Pain Relief": ["First Aid", "Cold & Flu"],
    "Digestive Health": ["Food Supplements", "Pain Relief"],
    "Medical Devices": ["First Aid", "Cold & Flu"],
    "Personal Care": ["Oral Care", "Hair Care", "Skin Care"],
    "Eye & Ear Care": ["Cold & Flu", "Personal Care"],
}

# Quarterly price/cost revision schedule across the 24-month simulation
PRICE_REVISION_DATES: List[date] = [
    date(2025, 3, 1),
    date(2025, 6, 1),
    date(2025, 9, 1),
    date(2025, 12, 1),
    date(2026, 3, 1),
    date(2026, 6, 1),
    date(2026, 9, 1),
]

# Supplier-specific synthetic cost positioning factors (for apples-to-apples comparisons)
SUPPLIER_COST_FACTORS: Dict[int, float] = {
    1: 0.955,
    2: 0.975,
    3: 1.025,
    4: 0.990,
    5: 1.015,
    6: 0.965,
    7: 1.040,
    8: 1.005,
    9: 0.985,
    10: 1.030,
}

# Basket size probability distribution for sizes 1..5
BASKET_SIZE_PROBS: List[float] = [0.41, 0.29, 0.16, 0.09, 0.05]

# Item quantity probability distribution for quantities 1..3
ITEM_QTY_PROBS: List[float] = [0.76, 0.18, 0.06]


def get_simulation_dates() -> List[date]:
    total_days = (END_DATE - START_DATE).days + 1
    return [START_DATE + timedelta(days=offset) for offset in range(total_days)]


def get_category_seasonality(category_name: str, dt: date) -> float:
    return CATEGORY_SEASONALITY[category_name][dt.month - 1]


def generate_daily_sales_counts(rng: np.random.Generator) -> Tuple[List[date], np.ndarray]:
    """
    Generate daily transaction counts summing to EXACTLY N_SALES (50,000)
    across START_DATE..END_DATE with weekday, overall seasonality, mild
    growth trend, and reproducible daily noise.
    """
    dates = get_simulation_dates()
    n_days = len(dates)

    # Compute overall daily demand intensity
    weights = np.zeros(n_days, dtype=np.float64)
    for idx, dt in enumerate(dates):
        weekday_mult = WEEKDAY_MULTIPLIERS[dt.weekday()]
        # Aggregate store seasonality across all 15 categories
        avg_season = float(
            np.mean([CATEGORY_SEASONALITY[cat][dt.month - 1] for cat in CATEGORIES])
        )
        # Mild linear growth from 0.96 to 1.12 over 24 months
        trend = 0.96 + 0.16 * (idx / max(1, n_days - 1))
        # Subtle day-to-day organic variation
        noise = float(rng.lognormal(mean=0.0, sigma=0.085))
        weights[idx] = weekday_mult * avg_season * trend * noise

    probs = weights / weights.sum()
    counts = rng.multinomial(N_SALES, probs)

    # Guarantee every simulated day has at least 1 sale while preserving exact sum
    zero_indices = np.where(counts == 0)[0]
    for z_idx in zero_indices:
        donor = int(np.argmax(counts))
        counts[donor] -= 1
        counts[z_idx] += 1

    assert int(counts.sum()) == N_SALES
    return dates, counts
