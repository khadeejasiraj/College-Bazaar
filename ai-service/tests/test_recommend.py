import json


def post(client, payload):
    return client.post("/recommendations", data=json.dumps(payload), content_type="application/json")


CANDIDATES = [
    {"id": "chair", "title": "Wooden study chair", "description": "Sturdy chair for hostel room",
     "category": "Furniture", "condition": "GOOD", "listing_type": "FOR_SALE"},
    {"id": "calc", "title": "Casio scientific calculator fx-991EX", "description": "Calculator for engineering exams",
     "category": "Electronics", "condition": "LIKE_NEW", "listing_type": "FOR_SALE"},
    {"id": "book", "title": "Engineering Mathematics textbook", "description": "B.S. Grewal higher engineering maths",
     "category": "Textbooks and Notes", "condition": "GOOD", "listing_type": "FOR_SALE"},
    {"id": "headphones", "title": "Bluetooth headphones", "description": "Wireless over-ear",
     "category": "electronics", "condition": "USED", "listing_type": "FOR_RENT"},
]


def test_empty_history_not_personalized(client):
    data = post(client, {"candidates": CANDIDATES, "history": [], "search_terms": []}).get_json()
    assert data["success"] is True
    assert data["personalized"] is False
    assert data["recommendations"] == []
    assert data["algorithm"] == "tfidf-cosine-content-v1"


def test_calculator_history_ranks_calculator_above_chair(client):
    body = {"candidates": CANDIDATES,
            "history": [{"title": "Scientific calculator Casio fx-82", "description": "calculator for exams",
                         "category": "Electronics", "condition": "GOOD", "listing_type": "FOR_SALE", "weight": 3.0}],
            "limit": 10}
    data = post(client, body).get_json()
    assert data["personalized"] is True
    ids = [r["id"] for r in data["recommendations"]]
    assert ids[0] == "calc"
    if "chair" in ids:
        assert ids.index("calc") < ids.index("chair")
    top = data["recommendations"][0]
    assert "Similar to items you viewed" in top["reasons"]
    assert "Matches your interest in Electronics" in top["reasons"]
    assert top["score"] == round(top["score"], 4)


def test_search_terms_only(client):
    data = post(client, {"candidates": CANDIDATES, "search_terms": ["scientific calculator"]}).get_json()
    assert data["personalized"] is True
    assert data["recommendations"][0]["id"] == "calc"
    assert "Matches your search for “scientific calculator”" in data["recommendations"][0]["reasons"]
    # chair has no textual match and no history affinity -> score 0 -> excluded
    assert "chair" not in [r["id"] for r in data["recommendations"]]


def test_category_affinity(client):
    cands = [
        {"id": "a", "title": "Item alpha", "category": "Furniture"},
        {"id": "b", "title": "Item beta", "category": "Electronics"},
    ]
    history = [{"title": "zzz", "category": "furniture", "weight": 2.0}]
    data = post(client, {"candidates": cands, "history": history}).get_json()
    ids = [r["id"] for r in data["recommendations"]]
    assert ids == ["a"]
    assert "Matches your interest in Furniture" in data["recommendations"][0]["reasons"]


def test_ids_deduped(client):
    cands = CANDIDATES + [dict(CANDIDATES[1])]
    data = post(client, {"candidates": cands, "search_terms": ["calculator"]}).get_json()
    ids = [r["id"] for r in data["recommendations"]]
    assert len(ids) == len(set(ids))


def test_limit(client):
    data = post(client, {"candidates": CANDIDATES, "history": [
        {"title": "engineering calculator book chair headphones", "listing_type": "FOR_SALE"}], "limit": 2}).get_json()
    assert len(data["recommendations"]) <= 2


def test_bad_input_400(client):
    bad_bodies = [
        {},  # candidates missing
        {"candidates": "nope"},
        {"candidates": [{"title": "no id"}], "search_terms": ["x"]},
        {"candidates": [{"id": "1", "title": "x"}], "history": [{"title": "y", "weight": -1}]},
        {"candidates": [{"id": "1", "title": "x"}], "history": [{"title": "y", "weight": True}]},
        {"candidates": [{"id": "1", "title": "x"}], "search_terms": [5]},
        {"candidates": [{"id": "1", "title": "x"}], "limit": 0},
        {"candidates": [{"id": "1", "title": "x"}], "limit": "5"},
        {"candidates": [{"id": str(i), "title": "x"} for i in range(1001)]},
        {"candidates": [], "search_terms": ["t"] * 51},
        [1, 2],
    ]
    for body in bad_bodies:
        res = post(client, body)
        assert res.status_code == 400, body
        assert res.get_json()["error"]["code"] == "VALIDATION_ERROR"


def test_long_strings_truncated(client):
    cands = [{"id": "1", "title": "calculator " * 500, "description": "d" * 50000}]
    res = post(client, {"candidates": cands, "search_terms": ["calculator"]})
    assert res.status_code == 200
    assert res.get_json()["recommendations"][0]["id"] == "1"


def test_stopword_only_input_does_not_crash(client):
    res = post(client, {"candidates": [{"id": "1", "title": "the"}], "search_terms": ["and"]})
    assert res.status_code == 200
    assert res.get_json()["recommendations"] == []


def test_listing_type_alone_is_not_relevance(client):
    cands = [{"id": "chair", "title": "Study chair", "category": "Furniture", "condition": "GOOD",
              "listing_type": "FOR_SALE"}]
    history = [{"title": "calculator", "category": "Electronics", "condition": "GOOD", "listing_type": "FOR_SALE"}]
    data = post(client, {"candidates": cands, "history": history}).get_json()
    assert data["recommendations"] == []
