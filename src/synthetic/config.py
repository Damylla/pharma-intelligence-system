"""
Pharma Intelligence System
Synthetic data generation configuration.
"""

from datetime import date
from pathlib import Path


PROJECT_ROOT = Path(__file__).resolve().parents[2]
OUTPUT_DIR = PROJECT_ROOT / "data" / "synthetic"

RANDOM_SEED = 42

N_PRODUCTS = 1000
N_SUPPLIERS = 10
N_MANUFACTURERS = 30
N_SALES = 50000

START_DATE = date(2024, 12, 1)
END_DATE = date(2026, 11, 30)
REFERENCE_DATE = END_DATE

TIMEZONE = "Europe/Istanbul"
CURRENCY = "TRY"

CATEGORIES = [
    "Vitamins & Minerals",
    "Food Supplements",
    "Dermocosmetics",
    "Skin Care",
    "Hair Care",
    "Sun Care",
    "Cold & Flu",
    "Pain Relief",
    "Digestive Health",
    "Oral Care",
    "Baby & Mother Care",
    "First Aid",
    "Medical Devices",
    "Personal Care",
    "Eye & Ear Care",
]

CATEGORY_PRICE_RANGES = {
    "Vitamins & Minerals": (150, 1200),
    "Food Supplements": (200, 1800),
    "Dermocosmetics": (300, 2500),
    "Skin Care": (120, 1600),
    "Hair Care": (100, 1400),
    "Sun Care": (250, 1800),
    "Cold & Flu": (60, 450),
    "Pain Relief": (50, 350),
    "Digestive Health": (100, 750),
    "Oral Care": (80, 650),
    "Baby & Mother Care": (100, 1500),
    "First Aid": (30, 450),
    "Medical Devices": (150, 3500),
    "Personal Care": (70, 900),
    "Eye & Ear Care": (80, 600),
}

CATEGORY_MARGIN_RANGES = {
    "Vitamins & Minerals": (0.25, 0.45),
    "Food Supplements": (0.28, 0.48),
    "Dermocosmetics": (0.30, 0.50),
    "Skin Care": (0.25, 0.45),
    "Hair Care": (0.22, 0.42),
    "Sun Care": (0.25, 0.45),
    "Cold & Flu": (0.12, 0.25),
    "Pain Relief": (0.10, 0.22),
    "Digestive Health": (0.18, 0.35),
    "Oral Care": (0.20, 0.40),
    "Baby & Mother Care": (0.20, 0.38),
    "First Aid": (0.18, 0.35),
    "Medical Devices": (0.18, 0.35),
    "Personal Care": (0.22, 0.40),
    "Eye & Ear Care": (0.15, 0.30),
}

MIN_BASKET_SIZE = 1
MAX_BASKET_SIZE = 5

MIN_ITEM_QUANTITY = 1
MAX_ITEM_QUANTITY = 3

MIN_SHELF_LIFE_DAYS = 90
MAX_SHELF_LIFE_DAYS = 1095


def validate_config():

    assert START_DATE <= END_DATE

    assert len(CATEGORIES) == 15
    assert len(set(CATEGORIES)) == 15

    assert N_PRODUCTS >= len(CATEGORIES)
    assert N_SUPPLIERS > 0
    assert N_MANUFACTURERS > 0
    assert N_SALES > 0

    assert set(CATEGORY_PRICE_RANGES) == set(CATEGORIES)
    assert set(CATEGORY_MARGIN_RANGES) == set(CATEGORIES)

    for low, high in CATEGORY_PRICE_RANGES.values():
        assert 0 < low <= high

    for low, high in CATEGORY_MARGIN_RANGES.values():
        assert 0 <= low <= high < 1

    assert 1 <= MIN_BASKET_SIZE <= MAX_BASKET_SIZE
    assert 1 <= MIN_ITEM_QUANTITY <= MAX_ITEM_QUANTITY

    assert (
        0 < MIN_SHELF_LIFE_DAYS
        <= MAX_SHELF_LIFE_DAYS
    )


if __name__ == "__main__":

    validate_config()

    print("=" * 55)
    print("SYNTHETIC DATA CONFIGURATION")
    print("=" * 55)

    print(f"Random seed: {RANDOM_SEED}")
    print(f"Products: {N_PRODUCTS:,}")
    print(f"Categories: {len(CATEGORIES)}")
    print(f"Suppliers: {N_SUPPLIERS}")
    print(f"Manufacturers: {N_MANUFACTURERS}")
    print(f"Sales transactions: {N_SALES:,}")
    print(f"Start date: {START_DATE}")
    print(f"End date: {END_DATE}")
    print(f"Simulation days: {(END_DATE - START_DATE).days + 1}")
    print(f"Currency: {CURRENCY}")
    print(f"Timezone: {TIMEZONE}")

    print("\nSUCCESS: Configuration validated.")