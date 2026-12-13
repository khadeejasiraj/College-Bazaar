import os
import sys

import pytest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if ROOT not in sys.path:
    sys.path.insert(0, ROOT)

from dataset.generate_dataset import generate  # noqa: E402
from training.train_model import save, train  # noqa: E402


@pytest.fixture(scope="session")
def dataset_info(tmp_path_factory):
    """Fresh synthetic dataset in a temp dir (independent of committed files)."""
    d = tmp_path_factory.mktemp("data")
    df, summary = generate(n_rows=3000, seed=42)
    path = str(d / "product_prices.csv")
    df.to_csv(path, index=False)
    return {"path": path, "summary": summary, "raw": df}


@pytest.fixture(scope="session")
def trained(dataset_info, tmp_path_factory):
    d = tmp_path_factory.mktemp("models")
    model, meta = train(dataset_info["path"], dataset_version="synthetic-v1")
    model_path = str(d / "price_prediction_model.pkl")
    save(model, meta, model_path)
    return {"model": model, "meta": meta, "model_path": model_path}


@pytest.fixture()
def client(trained):
    from app import create_app

    app = create_app(model_path=trained["model_path"], service_key="", testing=True)
    return app.test_client()
