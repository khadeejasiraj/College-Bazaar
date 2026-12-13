import json

import pandas as pd
import pytest

from predict import apply_business_rules

VALID = {"original_price": 800, "product_age_months": 24, "condition": "GOOD", "category": "Textbooks and Notes"}


def post(client, payload, path="/predict-price", headers=None):
    return client.post(path, data=json.dumps(payload), content_type="application/json", headers=headers or {})


def predict(client, **overrides):
    body = dict(VALID, **overrides)
    res = post(client, body)
    assert res.status_code == 200, res.get_json()
    return res.get_json()


def test_prediction_comes_from_model(client, trained):
    data = predict(client)
    frame = pd.DataFrame([dict(VALID, original_price=800.0)])
    raw = float(trained["model"].predict(frame)[0])
    assert data["success"] is True
    assert data["currency"] == "INR"
    assert data["model_version"] == "price-lr-1.0.0"
    assert data["raw_prediction"] == round(raw, 2)
    assert data["predicted_price"] == apply_business_rules(raw, 800)
    assert isinstance(data["predicted_price"], int)
    assert data["predicted_price"] % 10 == 0
    assert 10 <= data["predicted_price"] <= 800


def test_conditions_are_ordered(client):
    raws = [predict(client, condition=c)["raw_prediction"] for c in ["NEW", "LIKE_NEW", "GOOD", "USED"]]
    prices = [predict(client, condition=c)["predicted_price"] for c in ["NEW", "LIKE_NEW", "GOOD", "USED"]]
    assert raws == sorted(raws, reverse=True) and len(set(raws)) == 4
    assert prices[0] > prices[1] > prices[2] > prices[3]


def test_categories_differ(client):
    elec = predict(client, original_price=5000, category="Electronics")["raw_prediction"]
    furn = predict(client, original_price=5000, category="Furniture")["raw_prediction"]
    assert elec != furn
    assert elec < furn  # electronics depreciate faster in the synthetic data


def test_older_is_cheaper(client):
    new = predict(client, product_age_months=2)["raw_prediction"]
    old = predict(client, product_age_months=48)["raw_prediction"]
    assert old < new


def test_category_slug_and_case_insensitive(client):
    a = predict(client, category="textbooks-notes")
    b = predict(client, category="TEXTBOOKS AND NOTES")
    c = predict(client)
    assert a["raw_prediction"] == b["raw_prediction"] == c["raw_prediction"]


@pytest.mark.parametrize("override,field", [
    ({"original_price": "800"}, "original_price"),
    ({"original_price": True}, "original_price"),
    ({"original_price": -5}, "original_price"),
    ({"original_price": 0}, "original_price"),
    ({"original_price": 1_000_001}, "original_price"),
    ({"product_age_months": 2.5}, "product_age_months"),
    ({"product_age_months": False}, "product_age_months"),
    ({"product_age_months": -1}, "product_age_months"),
    ({"product_age_months": 601}, "product_age_months"),
    ({"product_age_months": "24"}, "product_age_months"),
    ({"condition": "good"}, "condition"),
    ({"condition": "BROKEN"}, "condition"),
    ({"category": "Spaceships"}, "category"),
    ({"category": 5}, "category"),
])
def test_invalid_inputs_rejected(client, override, field):
    res = post(client, dict(VALID, **override))
    assert res.status_code == 400
    err = res.get_json()["error"]
    assert err["code"] == "VALIDATION_ERROR"
    assert field in [d["field"] for d in err["details"]]


@pytest.mark.parametrize("field", list(VALID))
def test_missing_field_rejected(client, field):
    body = {k: v for k, v in VALID.items() if k != field}
    res = post(client, body)
    assert res.status_code == 400
    assert field in [d["field"] for d in res.get_json()["error"]["details"]]


def test_non_finite_price_rejected(client):
    res = client.post("/predict-price", data='{"original_price": NaN, "product_age_months": 1, '
                      '"condition": "NEW", "category": "Other"}', content_type="application/json")
    assert res.status_code == 400


def test_non_json_rejected(client):
    res = client.post("/predict-price", data="original_price=800", content_type="text/plain")
    assert res.status_code == 400
    assert res.get_json()["error"]["code"] == "VALIDATION_ERROR"
    res = client.post("/predict-price", data="{not json", content_type="application/json")
    assert res.status_code == 400
    res = post(client, [1, 2, 3])
    assert res.status_code == 400


def test_business_rules():
    assert apply_business_rules(-50.0, 800) == 10
    assert apply_business_rules(5000.0, 800) == 800
    assert apply_business_rules(804.0, 805) == 800
    assert apply_business_rules(344.9, 800) == 340
    assert apply_business_rules(345.0, 800) == 350
    assert apply_business_rules(3.0, 5) == 3


def _contains_path(obj):
    text = json.dumps(obj)
    return any(s in text for s in ["/Users", "/home", "/tmp", "/private", ".pkl", ".csv", "\\\\"])


def test_health_no_paths(client):
    res = client.get("/health")
    data = res.get_json()
    assert res.status_code == 200
    assert data == {"success": True, "status": "ok", "model_loaded": True, "model_version": "price-lr-1.0.0"}
    assert not _contains_path(data)


def test_model_info_no_paths(client):
    data = client.get("/model-info").get_json()
    m = data["model"]
    assert data["success"] is True
    assert m["dataset_type"] == "synthetic prototype"
    assert set(m["metrics"]) == {"mae", "mse", "rmse", "r2"}
    assert len(m["categories"]) == 9 and m["conditions"] == ["NEW", "LIKE_NEW", "GOOD", "USED"]
    assert not _contains_path(data)


def test_404_405_json(client):
    res = client.get("/nope")
    assert res.status_code == 404 and res.get_json()["error"]["code"] == "NOT_FOUND"
    res = client.get("/predict-price")
    assert res.status_code == 405 and res.get_json()["error"]["code"] == "METHOD_NOT_ALLOWED"


def test_payload_too_large(client):
    res = client.post("/predict-price", data="x" * (3 * 1024 * 1024), content_type="application/json")
    assert res.status_code == 413


def test_missing_model(tmp_path):
    from app import create_app

    c = create_app(model_path=str(tmp_path / "missing.pkl"), service_key="", testing=True).test_client()
    assert c.get("/health").get_json()["model_loaded"] is False
    res = post(c, VALID)
    assert res.status_code == 503
    assert res.get_json()["error"]["code"] == "MODEL_UNAVAILABLE"


def test_service_key_enforced(trained):
    from app import create_app

    c = create_app(model_path=trained["model_path"], service_key="s3cret", testing=True).test_client()
    assert c.get("/health").status_code == 200
    assert post(c, VALID).status_code == 401
    assert post(c, VALID, headers={"X-Internal-Key": "wrong"}).status_code == 401
    assert c.get("/model-info").status_code == 401
    assert post(c, VALID, headers={"X-Internal-Key": "s3cret"}).status_code == 200
    assert c.get("/model-info", headers={"X-Internal-Key": "s3cret"}).status_code == 200
    assert post(c, {"candidates": []}, "/recommendations").status_code == 401
