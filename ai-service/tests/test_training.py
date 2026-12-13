import joblib
import numpy as np
import pandas as pd

from training.preprocess import (
    CATEGORIES,
    CONDITIONS,
    FEATURES,
    TARGET,
    clean_dataset,
    load_and_preprocess,
    load_dataset,
)
from training.train_model import build_baseline, compute_metrics, split


def test_dataset_loads_with_exact_columns(dataset_info):
    df = load_dataset(dataset_info["path"])
    assert list(df.columns) == FEATURES + [TARGET]
    assert len(df) == 3000 + dataset_info["summary"]["total_dirty_rows"]


def test_committed_dataset_loads():
    import os
    from training.train_model import DEFAULT_DATA

    if os.path.exists(DEFAULT_DATA):
        df = load_dataset(DEFAULT_DATA)
        assert 3000 <= len(df) <= 5100


def test_preprocessing_removes_dirty_rows(dataset_info):
    raw = load_dataset(dataset_info["path"])
    assert raw.isna().any(axis=1).sum() > 0
    assert raw.duplicated().sum() >= dataset_info["summary"]["duplicate_rows"]
    assert (pd.to_numeric(raw["actual_resale_price"], errors="coerce") <= 0).sum() > 0

    clean, report = clean_dataset(raw)
    assert report["total_dropped"] >= dataset_info["summary"]["total_dirty_rows"]
    assert not clean.isna().any().any()
    assert not clean.duplicated().any()
    assert (clean["original_price"] > 0).all()
    assert (clean["original_price"] <= 1_000_000).all()
    assert (clean[TARGET] > 0).all()
    assert (clean[TARGET] <= clean["original_price"] * 1.05).all()
    assert clean["product_age_months"].between(0, 600).all()
    assert set(clean["condition"]) <= set(CONDITIONS)
    assert set(clean["category"]) <= set(CATEGORIES)


def test_target_not_in_features(dataset_info):
    X, y, _ = load_and_preprocess(dataset_info["path"])
    assert TARGET not in X.columns
    assert list(X.columns) == FEATURES
    assert y.name == TARGET and len(X) == len(y)


def test_training_produces_pipeline_and_metrics(trained):
    from sklearn.pipeline import Pipeline

    assert isinstance(trained["model"], Pipeline)
    m = trained["meta"]["metrics"]
    assert set(m) == {"mae", "mse", "rmse", "r2"}
    assert m["mae"] > 0 and m["mse"] > 0
    assert abs(m["rmse"] - np.sqrt(m["mse"])) < 0.01
    assert 0 < m["r2"] <= 1
    assert trained["meta"]["dataset_type"] == "synthetic prototype"


def test_compute_metrics_known_values():
    m = compute_metrics(np.array([100.0, 200.0]), np.array([110.0, 190.0]))
    assert m["mae"] == 10.0 and m["mse"] == 100.0 and m["rmse"] == 10.0


def test_split_is_deterministic_and_disjoint(dataset_info):
    X, y, _ = load_and_preprocess(dataset_info["path"])
    a = split(X, y)
    b = split(X, y)
    assert a[1].index.equals(b[1].index)
    assert set(a[0].index).isdisjoint(set(a[1].index))


def test_model_saved_and_reloaded(trained, dataset_info):
    reloaded = joblib.load(trained["model_path"])
    X, _, _ = load_and_preprocess(dataset_info["path"])
    sample = X.head(20)
    np.testing.assert_allclose(reloaded.predict(sample), trained["model"].predict(sample))


def test_log_model_beats_baseline(dataset_info, trained):
    X, y, _ = load_and_preprocess(dataset_info["path"])
    X_train, X_test, y_train, y_test = split(X, y)
    base = compute_metrics(y_test, build_baseline().fit(X_train, y_train).predict(X_test))
    assert trained["meta"]["metrics"]["mae"] < base["mae"]
