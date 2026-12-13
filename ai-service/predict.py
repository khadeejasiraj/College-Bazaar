"""Model loading (once, cached), input validation and price prediction."""
import json
import math
import os
import threading

import joblib
import pandas as pd

from training.preprocess import CATEGORIES, CONDITIONS, FEATURES

ROOT = os.path.dirname(os.path.abspath(__file__))
DEFAULT_MODEL_PATH = os.path.join(ROOT, "models", "price_prediction_model.pkl")

MAX_ORIGINAL_PRICE = 1_000_000
MAX_AGE_MONTHS = 600

CATEGORY_SLUGS = {
    "textbooks-notes": "Textbooks and Notes",
    "electronics": "Electronics",
    "stationery": "Stationery",
    "lab-equipment": "Lab Equipment",
    "engineering-tools": "Engineering Tools",
    "furniture": "Furniture",
    "clothing": "Clothing",
    "sports-equipment": "Sports Equipment",
    "other": "Other",
}
_CATEGORY_LOOKUP = {name.lower(): name for name in CATEGORIES}
_CATEGORY_LOOKUP.update(CATEGORY_SLUGS)


def normalize_category(value):
    """Exact category name (any case) or slug -> canonical name; else None."""
    if not isinstance(value, str):
        return None
    return _CATEGORY_LOOKUP.get(value.strip().lower())


def resolve_path(path):
    if not path:
        return DEFAULT_MODEL_PATH
    return path if os.path.isabs(path) else os.path.join(ROOT, path)


class ModelService:
    """Loads the joblib pipeline + metadata once and keeps them in memory.

    Only load .pkl files you produced yourself: joblib uses pickle.
    """

    def __init__(self, model_path=None):
        self.model_path = resolve_path(model_path)
        self._model = None
        self._metadata = {}
        self._lock = threading.Lock()
        self._attempted = False

    def load(self):
        with self._lock:
            if self._attempted:
                return self._model is not None
            self._attempted = True
            try:
                self._model = joblib.load(self.model_path)
                meta_path = os.path.join(os.path.dirname(self.model_path), "model_metadata.json")
                if os.path.exists(meta_path):
                    with open(meta_path) as fh:
                        self._metadata = json.load(fh)
            except Exception:  # missing / corrupt file -> service reports model_loaded=false
                self._model = None
                self._metadata = {}
            return self._model is not None

    @property
    def loaded(self):
        if not self._attempted:
            self.load()
        return self._model is not None

    @property
    def model(self):
        return self._model if self.loaded else None

    @property
    def metadata(self):
        self.loaded  # noqa: B018 - trigger lazy load
        return self._metadata

    @property
    def version(self):
        return self.metadata.get("model_version") if self.loaded else None

    def raw_predict(self, features):
        frame = pd.DataFrame([features], columns=FEATURES)
        return float(self.model.predict(frame)[0])


def _is_number(value):
    return isinstance(value, (int, float)) and not isinstance(value, bool)


def validate_prediction_input(body):
    """Return (clean_features, errors). Never coerces invalid input."""
    if not isinstance(body, dict):
        return None, [{"field": "body", "message": "Request body must be a JSON object"}]

    errors = []
    for field in FEATURES:
        if field not in body or body[field] is None:
            errors.append({"field": field, "message": f"{field} is required"})

    clean = {}
    if "original_price" in body and body["original_price"] is not None:
        v = body["original_price"]
        if not _is_number(v) or not math.isfinite(v):
            errors.append({"field": "original_price", "message": "original_price must be a number"})
        elif v <= 0 or v > MAX_ORIGINAL_PRICE:
            errors.append({"field": "original_price",
                           "message": f"original_price must be > 0 and <= {MAX_ORIGINAL_PRICE}"})
        else:
            clean["original_price"] = float(v)

    if "product_age_months" in body and body["product_age_months"] is not None:
        v = body["product_age_months"]
        if not isinstance(v, int) or isinstance(v, bool):
            errors.append({"field": "product_age_months", "message": "product_age_months must be an integer"})
        elif v < 0 or v > MAX_AGE_MONTHS:
            errors.append({"field": "product_age_months",
                           "message": f"product_age_months must be between 0 and {MAX_AGE_MONTHS}"})
        else:
            clean["product_age_months"] = int(v)

    if "condition" in body and body["condition"] is not None:
        v = body["condition"]
        if not isinstance(v, str) or v not in CONDITIONS:
            errors.append({"field": "condition", "message": f"condition must be one of {', '.join(CONDITIONS)}"})
        else:
            clean["condition"] = v

    if "category" in body and body["category"] is not None:
        canonical = normalize_category(body["category"])
        if canonical is None:
            errors.append({"field": "category", "message": "category must be a known category name or slug"})
        else:
            clean["category"] = canonical

    return (None, errors) if errors else (clean, [])


def round_to_10(value):
    return int(math.floor(value / 10.0 + 0.5) * 10)


def apply_business_rules(raw, original_price):
    """Clamp the raw model output into a sensible listing price.

    1. never negative
    2. never above original_price
    3. rounded to the nearest Rs 10 (rounded down to a multiple of 10 if
       rounding up would exceed original_price)
    4. minimum Rs 10 when original_price >= 10 (items under Rs 10 are just
       rounded to whole rupees and capped at the original price)
    """
    value = min(max(raw, 0.0), float(original_price))
    if original_price < 10:
        return int(min(math.floor(value + 0.5), math.floor(original_price)))
    rounded = round_to_10(value)
    if rounded > original_price:
        rounded = int(math.floor(original_price / 10.0) * 10)
    return max(rounded, 10)
