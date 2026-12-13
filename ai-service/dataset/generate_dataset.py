"""Generate the SYNTHETIC PROTOTYPE resale-price dataset for College Bazaar.

IMPORTANT: this data is synthetic. It is produced by a hand-written pricing
simulation (category-specific depreciation x condition multiplier x random
noise). It is NOT real market data and NOT real College Bazaar transactions.
It exists only so the ML pipeline can be built, trained and tested before
real completed-transaction data is available.

Usage:
    python dataset/generate_dataset.py                # default 4000 clean rows
    python dataset/generate_dataset.py --rows 5000 --out other.csv

Columns (exact): original_price, product_age_months, condition, category,
actual_resale_price.
"""
import argparse
import os

import numpy as np
import pandas as pd

DATASET_VERSION = "synthetic-v1"
SEED = 42
DEFAULT_ROWS = 4000

HERE = os.path.dirname(os.path.abspath(__file__))
DEFAULT_OUT = os.path.join(HERE, "product_prices.csv")

COLUMNS = [
    "original_price",
    "product_age_months",
    "condition",
    "category",
    "actual_resale_price",
]

CONDITIONS = ["NEW", "LIKE_NEW", "GOOD", "USED"]

# Probability of each condition being listed on a student marketplace.
CONDITION_PROBS = [0.12, 0.28, 0.38, 0.22]

# Condition multiplier applied on top of age depreciation (centre value, +/- jitter).
CONDITION_MULTIPLIER = {
    "NEW": (0.88, 0.02),       # ~0.86-0.90
    "LIKE_NEW": (0.75, 0.03),
    "GOOD": (0.60, 0.03),
    "USED": (0.45, 0.03),
}

# category: (min INR, max INR, annual depreciation rate, relative frequency)
CATEGORIES = {
    "Textbooks and Notes": (150, 1500, 0.15, 0.22),
    "Electronics": (500, 60000, 0.25, 0.18),
    "Stationery": (30, 800, 0.20, 0.10),
    "Lab Equipment": (150, 3000, 0.12, 0.08),
    "Engineering Tools": (200, 5000, 0.10, 0.09),
    "Furniture": (500, 8000, 0.07, 0.08),
    "Clothing": (200, 3000, 0.22, 0.10),
    "Sports Equipment": (200, 6000, 0.15, 0.08),
    "Other": (100, 5000, 0.15, 0.07),
}

# Value never decays below this fraction of the original price (salvage value).
SALVAGE_FLOOR = 0.08
NOISE_SIGMA = 0.12  # multiplicative lognormal noise, ~12%
MAX_AGE = 60


def _round_price(value):
    """Round like a student would: nearest 5 below 500, nearest 10 above."""
    value = np.asarray(value, dtype=float)
    small = np.floor(value / 5 + 0.5) * 5
    large = np.floor(value / 10 + 0.5) * 10
    return np.where(value < 500, small, large)


def _sample_age(rng, condition, n):
    """Age in months depends on condition: NEW items are rarely old."""
    if condition == "NEW":
        age = rng.exponential(4.0, n)
    elif condition == "LIKE_NEW":
        age = rng.exponential(10.0, n)
    elif condition == "GOOD":
        age = rng.gamma(2.0, 10.0, n)
    else:  # USED
        age = 6 + rng.gamma(2.0, 12.0, n)
    return np.clip(np.round(age), 0, MAX_AGE).astype(int)


def generate_clean(n_rows=DEFAULT_ROWS, seed=SEED):
    rng = np.random.default_rng(seed)
    names = list(CATEGORIES)
    freqs = np.array([CATEGORIES[c][3] for c in names])
    freqs = freqs / freqs.sum()

    category = rng.choice(names, size=n_rows, p=freqs)
    condition = rng.choice(CONDITIONS, size=n_rows, p=CONDITION_PROBS)

    original = np.empty(n_rows)
    age = np.empty(n_rows, dtype=int)
    resale = np.empty(n_rows)

    for cat in names:
        idx = np.where(category == cat)[0]
        lo, hi, _, _ = CATEGORIES[cat]
        # log-uniform: cheap items are more common than expensive ones
        original[idx] = np.exp(rng.uniform(np.log(lo), np.log(hi), idx.size))

    for cond in CONDITIONS:
        idx = np.where(condition == cond)[0]
        age[idx] = _sample_age(rng, cond, idx.size)

    original = np.maximum(_round_price(original), 10)

    for i in range(n_rows):
        rate = CATEGORIES[category[i]][2]
        centre, jitter = CONDITION_MULTIPLIER[condition[i]]
        cond_mult = centre + rng.uniform(-jitter, jitter)
        age_factor = max((1 - rate) ** (age[i] / 12.0), SALVAGE_FLOOR)
        noise = rng.lognormal(mean=0.0, sigma=NOISE_SIGMA)
        resale[i] = original[i] * cond_mult * age_factor * noise

    resale = np.minimum(resale, original)  # never above original price
    resale = np.maximum(_round_price(resale), 5)
    resale = np.minimum(resale, original)

    df = pd.DataFrame(
        {
            "original_price": original.astype(int),
            "product_age_months": age,
            "condition": condition,
            "category": category,
            "actual_resale_price": resale.astype(int),
        }
    )
    return df[COLUMNS]


def inject_dirty_rows(df, seed=SEED):
    """Deliberately add a small number of bad rows so preprocessing has work to do.

    Returns (dirty_df, summary_dict). All injected rows are appended at the end
    and then the frame is shuffled with the same seed.
    """
    rng = np.random.default_rng(seed + 1)
    base = df.sample(n=40, random_state=seed).reset_index(drop=True)
    bad = []

    # 1) Missing values (8 rows) - one missing field each, cycling through columns
    missing = base.iloc[0:8].copy().astype(object)
    for j, col in enumerate(COLUMNS * 2):
        if j >= len(missing):
            break
        missing.iloc[j, missing.columns.get_loc(col)] = np.nan
    bad.append(missing)

    # 2) Exact duplicates of existing rows (15 rows)
    dups = df.sample(n=15, random_state=seed + 2)
    bad.append(dups)

    # 3) Negative / zero prices (6 rows)
    neg = base.iloc[8:14].copy()
    neg.loc[neg.index[0:2], "actual_resale_price"] *= -1
    neg.loc[neg.index[2:4], "original_price"] *= -1
    neg.loc[neg.index[4:5], "actual_resale_price"] = 0
    neg.loc[neg.index[5:6], "original_price"] = 0
    bad.append(neg)

    # 4) Resale price far above original price (4 rows) - data-entry errors
    above = base.iloc[14:18].copy()
    above["actual_resale_price"] = (above["original_price"] * 1.6).round()
    bad.append(above)

    # 5) Absurd values (4 rows): price > 10 lakh, impossible age
    absurd = base.iloc[18:22].copy()
    absurd.loc[absurd.index[0:2], "original_price"] = 99999999
    absurd.loc[absurd.index[2:4], "product_age_months"] = 9999
    bad.append(absurd)

    # 6) Invalid category / condition labels (3 rows)
    labels = base.iloc[22:25].copy()
    labels.loc[labels.index[0], "condition"] = "BROKEN"
    labels.loc[labels.index[1], "category"] = "Spaceships"
    labels.loc[labels.index[2], "condition"] = ""
    bad.append(labels)

    dirty = pd.concat([df] + bad, ignore_index=True)
    dirty = dirty.sample(frac=1.0, random_state=int(rng.integers(0, 10_000))).reset_index(drop=True)
    summary = {
        "missing_value_rows": len(missing),
        "duplicate_rows": len(dups),
        "non_positive_price_rows": len(neg),
        "resale_above_original_rows": len(above),
        "absurd_value_rows": len(absurd),
        "invalid_label_rows": len(labels),
    }
    summary["total_dirty_rows"] = sum(summary.values())
    return dirty, summary


def generate(n_rows=DEFAULT_ROWS, seed=SEED):
    clean = generate_clean(n_rows, seed)
    return inject_dirty_rows(clean, seed)


def main():
    parser = argparse.ArgumentParser(description="Generate SYNTHETIC prototype resale dataset")
    parser.add_argument("--rows", type=int, default=DEFAULT_ROWS)
    parser.add_argument("--seed", type=int, default=SEED)
    parser.add_argument("--out", default=DEFAULT_OUT)
    args = parser.parse_args()

    df, summary = generate(args.rows, args.seed)
    df.to_csv(args.out, index=False)
    print(f"[{DATASET_VERSION}] SYNTHETIC prototype dataset written: {len(df)} rows "
          f"({args.rows} clean + {summary['total_dirty_rows']} deliberately dirty)")
    for k, v in summary.items():
        print(f"  {k}: {v}")
    print(f"  -> {os.path.relpath(args.out)}")


if __name__ == "__main__":
    main()
