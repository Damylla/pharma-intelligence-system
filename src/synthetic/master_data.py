"""
Pharma Intelligence System
Reproducible synthetic master data generator.
"""

import random

import pandas as pd

from src.synthetic.config import (
    RANDOM_SEED,
    N_PRODUCTS,
    N_SUPPLIERS,
    N_MANUFACTURERS,
    CATEGORIES,
    CATEGORY_PRICE_RANGES,
    CATEGORY_MARGIN_RANGES,
    OUTPUT_DIR,
    validate_config,
)


PRODUCT_TYPES = {
    "Vitamins & Minerals": [
        "Vitamin C", "Vitamin D3", "Magnesium",
        "Zinc", "B Complex", "Multivitamin"
    ],
    "Food Supplements": [
        "Omega 3", "Collagen", "Probiotic",
        "Coenzyme Q10", "Inositol"
    ],
    "Dermocosmetics": [
        "Barrier Cream", "Repair Balm",
        "Anti-Aging Serum", "Hydrating Serum"
    ],
    "Skin Care": [
        "Facial Cleanser", "Moisturizer",
        "Niacinamide Serum", "Face Toner"
    ],
    "Hair Care": [
        "Repair Shampoo", "Hair Serum",
        "Sensitive Scalp Shampoo", "Hair Mask"
    ],
    "Sun Care": [
        "SPF 50 Sunscreen", "SPF 30 Lotion",
        "After Sun Gel", "Sun Protection Stick"
    ],
    "Cold & Flu": [
        "Throat Lozenge", "Saline Nasal Spray",
        "Herbal Throat Spray", "Cold Care Product"
    ],
    "Pain Relief": [
        "Cooling Gel", "Heat Patch",
        "Muscle Care Gel", "Pain Care Product"
    ],
    "Digestive Health": [
        "Digestive Support", "Fiber Supplement",
        "Digestive Enzyme", "Electrolyte Powder"
    ],
    "Oral Care": [
        "Toothpaste", "Mouthwash",
        "Dental Floss", "Denture Care"
    ],
    "Baby & Mother Care": [
        "Baby Shampoo", "Diaper Cream",
        "Baby Lotion", "Nursing Care"
    ],
    "First Aid": [
        "Adhesive Bandage", "Sterile Gauze",
        "Wound Dressing", "Antiseptic Solution"
    ],
    "Medical Devices": [
        "Digital Thermometer", "Blood Pressure Monitor",
        "Pulse Oximeter", "Glucose Meter"
    ],
    "Personal Care": [
        "Hand Cream", "Body Lotion",
        "Deodorant", "Cleansing Gel"
    ],
    "Eye & Ear Care": [
        "Eye Lubricant", "Eyelid Wipes",
        "Ear Care Solution", "Eye Care Gel"
    ],
}


def generate_master_data():

    validate_config()

    rng = random.Random(RANDOM_SEED)

    categories = pd.DataFrame([
        {
            "category_id": i,
            "category_name": name,
        }
        for i, name in enumerate(CATEGORIES, start=1)
    ])

    manufacturers = pd.DataFrame([
        {
            "manufacturer_id": i,
            "manufacturer_name": f"Simulated Manufacturer {i:02d}",
        }
        for i in range(1, N_MANUFACTURERS + 1)
    ])

    suppliers = pd.DataFrame([
        {
            "supplier_id": i,
            "supplier_name": f"Simulated Supplier {i:02d}",
        }
        for i in range(1, N_SUPPLIERS + 1)
    ])

    products = []

    for product_id in range(1, N_PRODUCTS + 1):

        # Guarantee representation of every category

        if product_id <= len(CATEGORIES):
            category_id = product_id
        else:
            category_id = rng.randint(1, len(CATEGORIES))

        category = CATEGORIES[category_id - 1]

        manufacturer_id = rng.randint(
            1, N_MANUFACTURERS
        )

        product_type = rng.choice(
            PRODUCT_TYPES[category]
        )

        low_price, high_price = (
            CATEGORY_PRICE_RANGES[category]
        )

        selling_price = round(
            rng.uniform(low_price, high_price), 2
        )

        low_margin, high_margin = (
            CATEGORY_MARGIN_RANGES[category]
        )

        target_margin = round(
            rng.uniform(low_margin, high_margin), 4
        )

        base_unit_cost = round(
            selling_price * (1 - target_margin), 2
        )

        # Right-skewed demand distribution

        popularity = round(
            rng.lognormvariate(0, 1.1), 4
        )

        minimum_stock = max(
            2, min(30, round(4 + popularity * 3))
        )

        products.append({
            "product_id": product_id,
            "category_id": category_id,
            "manufacturer_id": manufacturer_id,
            "barcode": f"SYN{product_id:010d}",
            "product_name": (
                f"SIM-{manufacturer_id:02d} "
                f"{product_type} {product_id:04d}"
            ),
            "selling_price": selling_price,
            "minimum_stock": minimum_stock,
            "is_active": True,
            "base_unit_cost": base_unit_cost,
            "target_margin": target_margin,
            "popularity": popularity,
            "preferred_supplier_id": rng.randint(
                1, N_SUPPLIERS
            ),
        })

    products = pd.DataFrame(products)

    return {
        "categories": categories,
        "manufacturers": manufacturers,
        "suppliers": suppliers,
        "products": products,
    }


def validate_master_data(data):

    products = data["products"]

    assert len(products) == N_PRODUCTS
    assert len(data["categories"]) == len(CATEGORIES)
    assert len(data["manufacturers"]) == N_MANUFACTURERS
    assert len(data["suppliers"]) == N_SUPPLIERS

    for name, frame in data.items():
        assert not frame.isna().any().any(), name

    assert products["product_id"].is_unique
    assert products["barcode"].is_unique
    assert products["product_name"].is_unique

    assert products["category_id"].isin(
        data["categories"]["category_id"]
    ).all()

    assert products["manufacturer_id"].isin(
        data["manufacturers"]["manufacturer_id"]
    ).all()

    assert products["preferred_supplier_id"].isin(
        data["suppliers"]["supplier_id"]
    ).all()

    assert (products["selling_price"] > 0).all()
    assert (products["base_unit_cost"] > 0).all()

    assert (
        products["base_unit_cost"]
        < products["selling_price"]
    ).all()

    assert (products["minimum_stock"] >= 0).all()
    assert (products["popularity"] > 0).all()

    assert set(products["category_id"]) == set(
        data["categories"]["category_id"]
    )


def save_master_data(data):

    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

    for name, frame in data.items():

        path = OUTPUT_DIR / f"{name}.csv"

        frame.to_csv(
            path,
            index=False,
            encoding="utf-8",
        )


if __name__ == "__main__":

    data = generate_master_data()

    validate_master_data(data)

    save_master_data(data)

    print("=" * 55)
    print("SYNTHETIC MASTER DATA GENERATION")
    print("=" * 55)

    for name, frame in data.items():
        print(f"{name}: {len(frame):,} records")

    products = data["products"]

    print("\nPRODUCT STATISTICS")

    print(
        f"Average selling price: "
        f"{products['selling_price'].mean():.2f} TRY"
    )

    print(
        f"Average target margin: "
        f"{products['target_margin'].mean():.2%}"
    )

    print(
        f"Unique barcodes: "
        f"{products['barcode'].nunique()}"
    )

    print(
        f"Missing values: "
        f"{products.isna().sum().sum()}"
    )

    print("\nOUTPUT DIRECTORY")
    print(OUTPUT_DIR)

    print("\nSUCCESS: Master data generated and validated.")