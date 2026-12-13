"""Train the College Bazaar resale-price model (Linear Regression).

    python training/train_model.py                       # synthetic dataset
    python training/train_model.py --data real_sales.csv # any CSV with the same 5 columns

Pipeline:
    ColumnTransformer
      - original_price      -> log1p -> StandardScaler
      - product_age_months  -> StandardScaler
      - condition, category -> OneHotEncoder(handle_unknown="ignore")
    TransformedTargetRegressor(LinearRegression, func=log1p, inverse_func=expm1)

The train/test split happens BEFORE anything is fitted, so the scaler, the
encoder and the regression never see the test rows (no leakage).
"""
import argparse
import datetime as dt
import json
import os
import sys

import joblib
import numpy as np
import sklearn
from sklearn.compose import ColumnTransformer, TransformedTargetRegressor
from sklearn.linear_model import LinearRegression
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import FunctionTransformer, OneHotEncoder, StandardScaler

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if ROOT not in sys.path:
    sys.path.insert(0, ROOT)

from training.preprocess import (  # noqa: E402
    CATEGORIES,
    CONDITIONS,
    FEATURES,
    load_and_preprocess,
)

MODEL_VERSION = "price-lr-1.0.0"
ALGORITHM = "LinearRegression (log-target, scikit-learn Pipeline)"
RANDOM_STATE = 42
TEST_SIZE = 0.2

DEFAULT_DATA = os.path.join(ROOT, "dataset", "product_prices.csv")
DEFAULT_MODEL = os.path.join(ROOT, "models", "price_prediction_model.pkl")
DEFAULT_DATASET_VERSION = "synthetic-v1"


def _encoder():
    return OneHotEncoder(handle_unknown="ignore", categories=[CONDITIONS, CATEGORIES])


def build_pipeline():
    """Main model: Linear Regression on log(price) with log(original_price)."""
    preprocess = ColumnTransformer(
        [
            (
                "log_original_price",
                Pipeline(
                    [
                        ("log", FunctionTransformer(np.log1p, feature_names_out="one-to-one")),
                        ("scale", StandardScaler()),
                    ]
                ),
                ["original_price"],
            ),
            ("age", StandardScaler(), ["product_age_months"]),
            ("categorical", _encoder(), ["condition", "category"]),
        ]
    )
    return Pipeline(
        [
            ("preprocess", preprocess),
            (
                "regressor",
                TransformedTargetRegressor(
                    regressor=LinearRegression(), func=np.log1p, inverse_func=np.expm1
                ),
            ),
        ]
    )


def build_baseline():
    """Honest comparison: plain Linear Regression on raw rupees."""
    preprocess = ColumnTransformer(
        [
            ("numeric", StandardScaler(), ["original_price", "product_age_months"]),
            ("categorical", _encoder(), ["condition", "category"]),
        ]
    )
    return Pipeline([("preprocess", preprocess), ("regressor", LinearRegression())])


def split(X, y):
    return train_test_split(X, y, test_size=TEST_SIZE, random_state=RANDOM_STATE)


def compute_metrics(y_true, y_pred):
    """All metrics on the original rupee scale."""
    mse = float(mean_squared_error(y_true, y_pred))
    return {
        "mae": round(float(mean_absolute_error(y_true, y_pred)), 2),
        "mse": round(mse, 2),
        "rmse": round(float(np.sqrt(mse)), 2),
        "r2": round(float(r2_score(y_true, y_pred)), 4),
    }


def train(data_path=DEFAULT_DATA, dataset_version=None):
    X, y, report = load_and_preprocess(data_path)
    if len(X) < 50:
        raise ValueError(f"Need at least 50 valid rows to train, got {len(X)}")
    X_train, X_test, y_train, y_test = split(X, y)  # split BEFORE fitting

    model = build_pipeline().fit(X_train, y_train)
    metrics = compute_metrics(y_test, model.predict(X_test))

    if dataset_version is None:
        is_default = os.path.abspath(data_path) == os.path.abspath(DEFAULT_DATA)
        dataset_version = DEFAULT_DATASET_VERSION if is_default else "custom"

    metadata = {
        "model_version": MODEL_VERSION,
        "algorithm": ALGORITHM,
        "trained_at": dt.datetime.now(dt.timezone.utc).replace(microsecond=0).isoformat(),
        "dataset_version": dataset_version,
        "dataset_type": "synthetic prototype" if dataset_version.startswith("synthetic") else "custom",
        "training_rows": int(len(X_train)),
        "test_rows": int(len(X_test)),
        "test_size": TEST_SIZE,
        "random_state": RANDOM_STATE,
        "preprocessing": report,
        "features": FEATURES,
        "target": "actual_resale_price",
        "target_transform": "log1p / expm1",
        "metrics": metrics,
        "metrics_note": "Held-out test set, original rupee scale, raw model output (before business clamping).",
        "conditions": CONDITIONS,
        "categories": CATEGORIES,
        "sklearn_version": sklearn.__version__,
    }
    return model, metadata


def save(model, metadata, model_path=DEFAULT_MODEL):
    os.makedirs(os.path.dirname(os.path.abspath(model_path)), exist_ok=True)
    joblib.dump(model, model_path, compress=3)
    meta_path = os.path.join(os.path.dirname(os.path.abspath(model_path)), "model_metadata.json")
    with open(meta_path, "w") as fh:
        json.dump(metadata, fh, indent=2)
    return meta_path


def main():
    parser = argparse.ArgumentParser(description="Train the resale price Linear Regression model")
    parser.add_argument("--data", default=os.environ.get("DATASET_PATH") or DEFAULT_DATA,
                        help="CSV with columns original_price, product_age_months, condition, category, actual_resale_price")
    parser.add_argument("--out", default=DEFAULT_MODEL, help="Where to write the .pkl")
    parser.add_argument("--dataset-version", default=None,
                        help="Label stored in metadata (default: synthetic-v1 for the bundled CSV, else 'custom')")
    args = parser.parse_args()

    model, meta = train(args.data, args.dataset_version)
    meta_path = save(model, meta, args.out)
    p = meta["preprocessing"]
    print(f"Dataset: {meta['dataset_version']} ({meta['dataset_type']})")
    print(f"Rows: {p['input_rows']} in -> {p['output_rows']} after cleaning "
          f"(missing {p['dropped_missing']}, duplicates {p['dropped_duplicates']}, invalid {p['dropped_invalid']})")
    print(f"Train rows: {meta['training_rows']}  Test rows: {meta['test_rows']}")
    m = meta["metrics"]
    print(f"Test metrics (INR): MAE={m['mae']:.2f}  MSE={m['mse']:.2f}  RMSE={m['rmse']:.2f}  R2={m['r2']:.4f}")
    print(f"Saved model    -> {os.path.relpath(args.out, ROOT)}")
    print(f"Saved metadata -> {os.path.relpath(meta_path, ROOT)}")


if __name__ == "__main__":
    main()
