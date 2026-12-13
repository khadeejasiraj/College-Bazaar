"""Pandas preprocessing for the resale-price model.

Steps (in order):
  1. load CSV and check the required columns exist
  2. normalise text labels (strip; condition upper-case) and coerce numeric
     columns with pd.to_numeric(errors="coerce") so bad numbers become NaN
  3. drop rows with any missing value in the 5 required columns
  4. drop exact duplicate rows
  5. drop invalid rows: unknown condition/category, original or resale price
     <= 0, original price > 1,000,000, age outside 0-600 or not a whole
     number, resale price > original_price * 1.05
  6. cast to final dtypes and split into features X / target y

Rows are DROPPED rather than imputed: the dataset is large enough, and
imputing before the train/test split would leak test statistics into training.
"""
import pandas as pd

FEATURES = ["original_price", "product_age_months", "condition", "category"]
NUMERIC_FEATURES = ["original_price", "product_age_months"]
CATEGORICAL_FEATURES = ["condition", "category"]
TARGET = "actual_resale_price"
REQUIRED_COLUMNS = FEATURES + [TARGET]

CONDITIONS = ["NEW", "LIKE_NEW", "GOOD", "USED"]
CATEGORIES = [
    "Textbooks and Notes",
    "Electronics",
    "Stationery",
    "Lab Equipment",
    "Engineering Tools",
    "Furniture",
    "Clothing",
    "Sports Equipment",
    "Other",
]

MAX_ORIGINAL_PRICE = 1_000_000
MAX_AGE_MONTHS = 600
RESALE_TOLERANCE = 1.05


def load_dataset(path):
    df = pd.read_csv(path)
    missing = [c for c in REQUIRED_COLUMNS if c not in df.columns]
    if missing:
        raise ValueError(f"Dataset is missing required columns: {missing}")
    return df[REQUIRED_COLUMNS].copy()


def clean_dataset(df):
    """Return (clean_df, report) where report counts rows removed per step."""
    report = {"input_rows": int(len(df))}
    df = df.copy()

    df["condition"] = df["condition"].astype("string").str.strip().str.upper()
    df["category"] = df["category"].astype("string").str.strip()
    df.loc[df["condition"] == "", "condition"] = pd.NA
    df.loc[df["category"] == "", "category"] = pd.NA
    for col in NUMERIC_FEATURES + [TARGET]:
        df[col] = pd.to_numeric(df[col], errors="coerce")

    before = len(df)
    df = df.dropna(subset=REQUIRED_COLUMNS)
    report["dropped_missing"] = before - len(df)

    before = len(df)
    df = df.drop_duplicates()
    report["dropped_duplicates"] = before - len(df)

    valid = (
        df["condition"].isin(CONDITIONS)
        & df["category"].isin(CATEGORIES)
        & (df["original_price"] > 0)
        & (df["original_price"] <= MAX_ORIGINAL_PRICE)
        & (df[TARGET] > 0)
        & (df[TARGET] <= df["original_price"] * RESALE_TOLERANCE)
        & (df["product_age_months"] >= 0)
        & (df["product_age_months"] <= MAX_AGE_MONTHS)
        & (df["product_age_months"] % 1 == 0)
    )
    before = len(df)
    df = df[valid]
    report["dropped_invalid"] = before - len(df)

    df = df.astype(
        {
            "original_price": "float64",
            "product_age_months": "int64",
            "condition": "object",
            "category": "object",
            TARGET: "float64",
        }
    ).reset_index(drop=True)
    report["output_rows"] = int(len(df))
    report["total_dropped"] = report["input_rows"] - report["output_rows"]
    return df, report


def split_features_target(df):
    X = df[FEATURES].copy()
    y = df[TARGET].copy()
    return X, y


def load_and_preprocess(path):
    df, report = clean_dataset(load_dataset(path))
    X, y = split_features_target(df)
    return X, y, report
