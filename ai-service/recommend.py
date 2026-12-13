"""Stateless content-based recommendations (TF-IDF + cosine similarity).

Node sends the candidate listings, the student's interaction history and
recent search terms; nothing is read from a database here.

Scoring for every candidate c:
    content   = cosine(profile, c)            profile = weighted mean of the TF-IDF
                                              vectors of history items (their weight)
                                              and search terms (SEARCH_TERM_WEIGHT each)
    category  = share of total history weight in c's category        (0..1)
    listing   = share of total history weight with c's listing_type  (0..1)
    condition = share of total history weight with c's condition     (0..1)

    score = 0.60*content + 0.25*category + 0.10*listing + 0.05*condition

Listing-type and condition affinity only re-rank items that are already
relevant: a candidate with content == 0 AND category == 0 is not returned
(otherwise e.g. every FOR_SALE item would surface just for being FOR_SALE).
Candidates with score 0 are not returned.
"""
import math

import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

from predict import normalize_category

ALGORITHM = "tfidf-cosine-content-v1"

WEIGHTS = {"content": 0.60, "category": 0.25, "listing_type": 0.10, "condition": 0.05}
SEARCH_TERM_WEIGHT = 1.5      # one search term counts like a history item of weight 1.5
CATEGORY_TEXT_REPEAT = 2      # category name repeated in the text for emphasis
REASON_SIMILARITY_MIN = 0.10  # min cosine for "similar to"/"matches search" reasons
REASON_CATEGORY_MIN = 0.20    # min category share for "matches your interest" reason

MAX_CANDIDATES = 1000
MAX_HISTORY = 200
MAX_SEARCH_TERMS = 50
MAX_LIMIT = 100
DEFAULT_LIMIT = 12
MAX_WEIGHT = 100.0

MAX_ID_LEN = 100
MAX_TITLE_LEN = 200
MAX_DESCRIPTION_LEN = 1000
MAX_LABEL_LEN = 50
MAX_TERM_LEN = 100


class RecommendationInputError(ValueError):
    def __init__(self, details):
        super().__init__("invalid recommendation input")
        self.details = details


def _text(value, max_len, field, errors, required=False):
    if value is None:
        if required:
            errors.append({"field": field, "message": f"{field} is required"})
        return ""
    if not isinstance(value, str):
        errors.append({"field": field, "message": f"{field} must be a string"})
        return ""
    value = value.strip()
    if required and not value:
        errors.append({"field": field, "message": f"{field} must not be empty"})
    return value[:max_len]


def _item(raw, prefix, errors, is_candidate):
    if not isinstance(raw, dict):
        errors.append({"field": prefix, "message": "must be an object"})
        return None
    item = {}
    if is_candidate:
        item["id"] = _text(raw.get("id"), MAX_ID_LEN, f"{prefix}.id", errors, required=True)
    item["title"] = _text(raw.get("title"), MAX_TITLE_LEN, f"{prefix}.title", errors, required=is_candidate)
    item["description"] = _text(raw.get("description"), MAX_DESCRIPTION_LEN, f"{prefix}.description", errors)
    category = _text(raw.get("category"), MAX_LABEL_LEN, f"{prefix}.category", errors)
    item["category"] = normalize_category(category) or category
    item["category_key"] = item["category"].lower()
    item["condition"] = _text(raw.get("condition"), MAX_LABEL_LEN, f"{prefix}.condition", errors).upper()
    item["listing_type"] = _text(raw.get("listing_type"), MAX_LABEL_LEN, f"{prefix}.listing_type", errors).upper()
    if not is_candidate:
        if not (item["title"] or item["description"] or item["category"]):
            errors.append({"field": prefix, "message": "history item needs a title, description or category"})
        w = raw.get("weight", 1.0)
        if isinstance(w, bool) or not isinstance(w, (int, float)) or not math.isfinite(w) or w <= 0 or w > MAX_WEIGHT:
            errors.append({"field": f"{prefix}.weight", "message": f"weight must be a number > 0 and <= {MAX_WEIGHT:g}"})
            w = 1.0
        item["weight"] = float(w)
    return item


def _list(body, key, max_len, errors):
    value = body.get(key, [])
    if value is None:
        return []
    if not isinstance(value, list):
        errors.append({"field": key, "message": f"{key} must be an array"})
        return []
    if len(value) > max_len:
        errors.append({"field": key, "message": f"{key} may contain at most {max_len} items"})
        return []
    return value


def validate_recommendation_input(body):
    if not isinstance(body, dict):
        raise RecommendationInputError([{"field": "body", "message": "Request body must be a JSON object"}])
    errors = []
    if "candidates" not in body:
        errors.append({"field": "candidates", "message": "candidates is required"})
    raw_candidates = _list(body, "candidates", MAX_CANDIDATES, errors)
    raw_history = _list(body, "history", MAX_HISTORY, errors)
    raw_terms = _list(body, "search_terms", MAX_SEARCH_TERMS, errors)

    limit = body.get("limit", DEFAULT_LIMIT)
    if limit is None:
        limit = DEFAULT_LIMIT
    if isinstance(limit, bool) or not isinstance(limit, int) or not 1 <= limit <= MAX_LIMIT:
        errors.append({"field": "limit", "message": f"limit must be an integer between 1 and {MAX_LIMIT}"})

    candidates, seen = [], set()
    for i, raw in enumerate(raw_candidates):
        item = _item(raw, f"candidates[{i}]", errors, is_candidate=True)
        if item and item["id"] and item["id"] not in seen:
            seen.add(item["id"])
            candidates.append(item)
    history = [h for h in (_item(raw, f"history[{i}]", errors, False) for i, raw in enumerate(raw_history)) if h]
    terms = []
    for i, raw in enumerate(raw_terms):
        term = _text(raw, MAX_TERM_LEN, f"search_terms[{i}]", errors)
        if term:
            terms.append(term)

    if errors:
        raise RecommendationInputError(errors[:50])
    return candidates, history, terms, limit


def _doc(item):
    parts = [item["title"], item["description"]] + [item["category"]] * CATEGORY_TEXT_REPEAT
    return " ".join(p for p in parts if p)


def _share(history, key):
    total = sum(h["weight"] for h in history)
    shares = {}
    for h in history:
        if h[key]:
            shares[h[key]] = shares.get(h[key], 0.0) + h["weight"] / total
    return shares


def _weighted_mean(matrix, weights):
    weights = np.asarray(weights, dtype=float)
    vec = np.asarray(matrix.T @ weights).ravel() / weights.sum()
    return vec.reshape(1, -1)


def recommend(candidates, history, search_terms, limit=DEFAULT_LIMIT):
    """Return (personalized, [ {id, score, reasons} ])."""
    if not history and not search_terms:
        return False, []
    if not candidates:
        return True, []

    cand_docs = [_doc(c) for c in candidates]
    hist_docs = [_doc(h) for h in history]
    n_c, n_h = len(cand_docs), len(hist_docs)

    content = np.zeros(n_c)
    hist_sim = np.zeros(n_c)
    term_sims = np.zeros((len(search_terms), n_c))
    try:
        vectorizer = TfidfVectorizer(stop_words="english", sublinear_tf=True, ngram_range=(1, 2), min_df=1)
        matrix = vectorizer.fit_transform(cand_docs + hist_docs + list(search_terms))
    except ValueError:  # empty vocabulary (e.g. only stop words) -> content score stays 0
        matrix = None

    if matrix is not None:
        cand_m = matrix[:n_c]
        hist_m = matrix[n_c:n_c + n_h]
        term_m = matrix[n_c + n_h:]
        weights = [h["weight"] for h in history] + [SEARCH_TERM_WEIGHT] * len(search_terms)
        profile_rows = matrix[n_c:]
        profile = _weighted_mean(profile_rows, weights)
        if np.linalg.norm(profile) > 0:
            content = cosine_similarity(profile, cand_m).ravel()
        if n_h:
            hp = _weighted_mean(hist_m, [h["weight"] for h in history])
            if np.linalg.norm(hp) > 0:
                hist_sim = cosine_similarity(hp, cand_m).ravel()
        if len(search_terms):
            term_sims = cosine_similarity(term_m, cand_m)

    cat_share = _share(history, "category_key") if history else {}
    cond_share = _share(history, "condition") if history else {}
    type_share = _share(history, "listing_type") if history else {}

    results = []
    for i, c in enumerate(candidates):
        cat_aff = cat_share.get(c["category_key"], 0.0) if c["category_key"] else 0.0
        cond_aff = cond_share.get(c["condition"], 0.0) if c["condition"] else 0.0
        type_aff = type_share.get(c["listing_type"], 0.0) if c["listing_type"] else 0.0
        if content[i] <= 0 and cat_aff <= 0:
            continue  # listing-type/condition affinity alone is not relevance
        score = (WEIGHTS["content"] * content[i] + WEIGHTS["category"] * cat_aff
                 + WEIGHTS["listing_type"] * type_aff + WEIGHTS["condition"] * cond_aff)
        score = round(float(score), 4)
        if score <= 0:
            continue

        reasons = []
        if hist_sim[i] >= REASON_SIMILARITY_MIN:
            reasons.append("Similar to items you viewed")
        if cat_aff >= REASON_CATEGORY_MIN and c["category"]:
            reasons.append(f"Matches your interest in {c['category']}")
        if len(search_terms):
            best = int(np.argmax(term_sims[:, i]))
            if term_sims[best, i] >= REASON_SIMILARITY_MIN:
                reasons.append(f"Matches your search for “{search_terms[best]}”")
        if not reasons:
            reasons.append("Related to your recent activity")
        results.append({"id": c["id"], "score": score, "reasons": reasons, "_order": i})

    results.sort(key=lambda r: (-r["score"], r["_order"]))
    for r in results:
        del r["_order"]
    return True, results[:limit]
