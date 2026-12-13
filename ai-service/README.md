# College Bazaar AI service (Python / Flask)

Internal machine-learning microservice for College Bazaar. It does two things:

1. **Resale price suggestion** - a scikit-learn Linear Regression pipeline.
2. **Personalised recommendations** - content-based ranking (TF-IDF + cosine similarity).

The Node/Express backend stays the main API. Node calls this service
server-to-server; browsers never call it. **Flask has no database access**:
Node reads PostgreSQL via Prisma and sends the data it needs in each request.

> **Data disclaimer.** The price model is trained on a **synthetic prototype
> dataset** (`dataset/product_prices.csv`, version `synthetic-v1`) produced by
> a simulation script. These are **not real market prices**. The metrics below
> show the pipeline works on that simulated data; they do not prove accuracy on
> real second-hand prices. Retrain on real transactions when available.

## Setup (macOS, Python 3.9)

```bash
cd ~/college-bazaar/ai-service
/usr/bin/python3 -m venv .venv
.venv/bin/pip install --upgrade pip
.venv/bin/pip install -r requirements.txt
cp .env.example .env                       # optional

.venv/bin/python dataset/generate_dataset.py   # synthetic CSV (deterministic)
.venv/bin/python training/train_model.py       # trains, prints metrics, saves .pkl + metadata
.venv/bin/python training/evaluate_model.py    # metrics table + models/evaluation_report.md
.venv/bin/python -m pytest -q                  # tests
.venv/bin/python app.py                        # serves on http://127.0.0.1:5055
```

Pinned versions (all support Python 3.9): Flask 3.1.1, python-dotenv 1.0.1,
numpy 1.26.4, pandas 2.2.3, scikit-learn 1.6.1, scipy 1.13.1, joblib 1.4.2, pytest 8.3.5.

The CSV (~125 KB) and the model (`.pkl`, ~2 KB) are small and deterministic, so
they **are committed**; `.venv/`, `__pycache__/` and `.env` are git-ignored.
The `.pkl` must be loaded with the same scikit-learn version (1.6.1) - retrain after upgrading.

## Environment variables

| variable | default | purpose |
|---|---|---|
| `FLASK_ENV` | - | `development` only turns on debug-level logging (the Werkzeug debugger is never enabled) |
| `FLASK_PORT` | `5055` | port; the server always binds `127.0.0.1` (5000 is avoided: macOS AirPlay uses it) |
| `MODEL_PATH` | `models/price_prediction_model.pkl` | relative paths resolve from `ai-service/`; `model_metadata.json` is read from the same folder |
| `DATASET_PATH` | `dataset/product_prices.csv` | default `--data` for the training / evaluation scripts (Flask does not read it) |
| `AI_SERVICE_KEY` | empty | optional shared secret. If set, every route except `/health` needs header `X-Internal-Key: <key>` (compared with `hmac.compare_digest`), else 401 |

A `.env` file in `ai-service/` is loaded automatically (python-dotenv).

## API

All responses are JSON. Errors always look like
`{"success": false, "error": {"code": "...", "message": "...", "details": [...]?}}`.

| status | code |
|---|---|
| 400 | `VALIDATION_ERROR` (with `details: [{field, message}]`) |
| 401 | `UNAUTHORIZED` (key missing/wrong) |
| 404 | `NOT_FOUND` |
| 405 | `METHOD_NOT_ALLOWED` |
| 413 | `PAYLOAD_TOO_LARGE` (body > 2 MB) |
| 500 | `INTERNAL_ERROR` (generic message, never a traceback) |
| 503 | `MODEL_UNAVAILABLE` (model file missing / unreadable) |

### `GET /health` (never requires the key)

```json
{"success": true, "status": "ok", "model_loaded": true, "model_version": "price-lr-1.0.0"}
```
`model_loaded` is `false` and `model_version` is `null` if the `.pkl` is missing.

### `GET /model-info`

```json
{"success": true, "model": {
  "model_version": "price-lr-1.0.0",
  "algorithm": "LinearRegression (log-target, scikit-learn Pipeline)",
  "trained_at": "2026-12-11T18:25:26+00:00",
  "dataset_version": "synthetic-v1", "dataset_type": "synthetic prototype",
  "training_rows": 3192, "test_rows": 799,
  "features": ["original_price", "product_age_months", "condition", "category"],
  "metrics": {"mae": 233.51, "mse": 900635.13, "rmse": 949.02, "r2": 0.9573},
  "conditions": ["NEW", "LIKE_NEW", "GOOD", "USED"],
  "categories": ["Textbooks and Notes", "Electronics", "Stationery", "Lab Equipment",
                 "Engineering Tools", "Furniture", "Clothing", "Sports Equipment", "Other"]}}
```
503 `MODEL_UNAVAILABLE` if no model is loaded.

### `POST /predict-price`

Request:
```json
{"original_price": 800, "product_age_months": 24, "condition": "GOOD", "category": "Textbooks and Notes"}
```
Response (real output from the committed model):
```json
{"success": true, "predicted_price": 340, "currency": "INR", "model_version": "price-lr-1.0.0",
 "raw_prediction": 343.61, "message": "Price prediction generated successfully"}
```

Validation (nothing is coerced; any failure -> 400 listing every bad field):
- body must be a JSON object (`Content-Type: application/json`); all four fields required;
- `original_price`: JSON number (not bool, not string, not NaN/Infinity), `> 0` and `<= 1,000,000`;
- `product_age_months`: JSON integer (not bool, not `2.5`, not `"24"`), `0..600`;
- `condition`: exactly `NEW`, `LIKE_NEW`, `GOOD` or `USED` (upper case);
- `category`: a category name in any case (`"electronics"`, `"Textbooks and Notes"`) or a slug:
  `textbooks-notes, electronics, stationery, lab-equipment, engineering-tools, furniture, clothing, sports-equipment, other`.

**Business constraints applied after the model** (`predict.apply_business_rules`):
`raw_prediction` is the unclamped model output (2 dp). `predicted_price` is
that value clamped to `[0, original_price]`, rounded to the nearest Rs 10 (rounded
down to a multiple of 10 if rounding up would exceed the original), with a
minimum of Rs 10 when `original_price >= 10`. For originals under Rs 10 it is
rounded to whole rupees and capped at the original.

More real outputs: `{45000, 18, LIKE_NEW, "electronics"}` -> 21890 (raw 21894.5);
`{3500, 30, USED, "furniture"}` -> 1160 (raw 1157.67).

### `POST /recommendations`

Stateless: Node sends the candidate listings (already filtered: active, not the
student's own, not already interacted with), the student's interaction history
and recent search terms.

Request:
```json
{
  "candidates": [{"id": "uuid", "title": "...", "description": "...", "category": "Electronics",
                  "condition": "GOOD", "listing_type": "FOR_SALE"}],
  "history":    [{"title": "...", "description": "...", "category": "...", "condition": "...",
                  "listing_type": "...", "weight": 3.0}],
  "search_terms": ["scientific calculator"],
  "limit": 12
}
```
- `candidates` required array, <= 1000; each needs non-empty string `id` and `title`;
  `description`, `category`, `condition`, `listing_type` optional strings (or null). Duplicate ids: first one kept.
- `history` optional array, <= 200; each needs at least one of title/description/category;
  `weight` optional number, `0 < weight <= 100`, default 1 (suggestion: viewed 1, requested 2, completed 3).
- `search_terms` optional array of strings, <= 50.
- `limit` optional integer 1-100, default 12.
- Strings are truncated: id 100, title 200, description 1000, labels 50, search term 100 chars.
- Category accepts names (any case) or slugs, like `/predict-price`.

Response (real output):
```json
{"success": true, "personalized": true,
 "recommendations": [
   {"id": "c1", "score": 0.5784, "reasons": ["Similar to items you viewed", "Matches your interest in Electronics"]},
   {"id": "c3", "score": 0.0944, "reasons": ["Matches your search for “drafter”"]}],
 "algorithm": "tfidf-cosine-content-v1"}
```
If `history` and `search_terms` are both empty: `{"success": true, "personalized": false, "recommendations": [], "algorithm": "tfidf-cosine-content-v1"}`
(Node should then fall back to e.g. latest listings).

Possible reasons: `"Similar to items you viewed"`, `"Matches your interest in <Category>"`,
`"Matches your search for “<term>”"`, fallback `"Related to your recent activity"`.

## How Node calls it

```js
// backend: e.g. src/services/aiService.js (Node 18+ global fetch)
const AI_URL = process.env.AI_SERVICE_URL || 'http://127.0.0.1:5055';
async function predictPrice(body) {
  const res = await fetch(`${AI_URL}/predict-price`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Internal-Key': process.env.AI_SERVICE_KEY || '' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(3000),
  });
  return { status: res.status, data: await res.json() };
}
```
Treat the AI service as optional: on timeout / 5xx, Node should degrade gracefully
(no suggested price; non-personalised listing order).

## Price model

### Preprocessing (`training/preprocess.py`, Pandas)
1. Load CSV, check the 5 required columns.
2. Strip labels, upper-case `condition`; `pd.to_numeric(errors="coerce")` on numeric columns.
3. Drop rows with missing values (no imputation: imputing before the split would leak test statistics).
4. Drop exact duplicates.
5. Drop invalid rows: unknown condition/category, price <= 0, original > 1,000,000,
   resale > original x 1.05, age outside 0-600 or not whole.
6. Cast dtypes; split into `X` (4 features) and `y` (`actual_resale_price`); the target is never in `X`.

On the committed CSV: 4,040 rows -> 3,991 (9 missing, 24 duplicates, 16 invalid removed).

### Model (`training/train_model.py`)
- `train_test_split(test_size=0.2, random_state=42)` **before** fitting anything, so
  scaler/encoder/regression only ever see training rows.
- `Pipeline(ColumnTransformer -> TransformedTargetRegressor(LinearRegression, log1p/expm1))`:
  - `original_price` -> `log1p` (FunctionTransformer) -> StandardScaler
  - `product_age_months` -> StandardScaler
  - `condition`, `category` -> OneHotEncoder(handle_unknown="ignore")
- Saved as one joblib file `models/price_prediction_model.pkl` + `models/model_metadata.json`
  (version `price-lr-1.0.0`, ISO `trained_at`, dataset version, row counts, metrics, features, labels).

**Why a log target?** Depreciation is multiplicative: a used item keeps roughly a
*percentage* of its price (condition x age x category), not a fixed rupee amount.
Taking logs turns `resale = original x a x b x c` into a sum
`log(resale) = log(original) + log a + log b + log c`, which is exactly what a
linear model fits. It is still ordinary least-squares Linear Regression; only the
inputs/target are transformed. Predictions are transformed back with `expm1`
and all metrics are computed in rupees. A plain untransformed Linear Regression
is reported as a baseline.

### Metrics (real run, held-out test set of 799 rows, rupee scale)

Output of `python training/evaluate_model.py`:

| Model                                          |  MAE (INR) |            MSE | RMSE (INR) |      R2 |
|------------------------------------------------|------------|----------------|------------|---------|
| Linear Regression, log target (deployed)       |     233.51 |      900635.13 |     949.02 |  0.9573 |
| Same model after API clamping/rounding         |     233.55 |      900466.49 |     948.93 |  0.9573 |
| Baseline: plain Linear Regression (raw INR)    |     676.08 |     3267928.73 |    1807.74 |  0.8450 |

These are on **synthetic** data whose generating rules are close to the model's
own structure, so they are optimistic; expect worse numbers on real data.

What they mean:
- **MAE** (Mean Absolute Error): on average the suggestion is off by about Rs 234.
- **MSE** (Mean Squared Error): average of squared errors (units: rupees squared). Big mistakes count much more; hard to read directly.
- **RMSE**: square root of MSE, back in rupees (Rs 949). Much larger than MAE because a few expensive electronics with large absolute errors dominate it.
- **R2**: fraction of the variation in resale prices the model explains; 1 = perfect, 0 = no better than always guessing the average. 0.957 means ~96% on this synthetic set.

### Limitations
- Synthetic training data; not validated against any real transactions.
- No interaction terms: every category gets the same age-depreciation slope
  (category only shifts the price level), so fast/slow depreciation per category is only approximated.
- Ignores brand, model, title/description text, demand, season, location.
- Absolute errors are largest on expensive electronics.
- `predicted_price` is a suggestion, the seller decides.

### Retraining on real College Bazaar data
1. From Node/Prisma, export completed transactions to a CSV with exactly these columns:
   `original_price, product_age_months, condition, category, actual_resale_price`
   (categories as the 9 names above, conditions as the 4 enum values).
2. `.venv/bin/python training/train_model.py --data path/to/real.csv --dataset-version real-v1`
   (`--out` to write elsewhere). The same cleaning, split and metrics are applied; at least 50 valid rows are required.
3. `.venv/bin/python training/evaluate_model.py --data path/to/real.csv`
4. Restart the Flask service (the model is loaded once at start-up). Bump `MODEL_VERSION` in `training/train_model.py` for a new model version.

## Recommendation algorithm (`recommend.py`, `tfidf-cosine-content-v1`)
1. Each candidate/history item becomes a text: title + description + category name repeated twice (emphasis).
2. One `TfidfVectorizer(stop_words="english", sublinear_tf=True, ngram_range=(1,2), min_df=1)`
   is fitted per request on candidates + history + search terms.
3. **User profile** = weighted average of history vectors (their `weight`) and search-term vectors
   (each search term weight **1.5**).
4. **content** = cosine similarity(profile, candidate).
5. **Structured affinity** from history: share of total history weight in the candidate's
   category, listing type and condition (each 0..1).
6. `score = 0.60*content + 0.25*category + 0.10*listing_type + 0.05*condition`, rounded to 4 dp.
7. A candidate needs content > 0 or category affinity > 0; listing-type/condition affinity
   only re-ranks relevant items (otherwise every FOR_SALE item would surface). Score 0 -> not returned.
8. Sorted by score (ties: input order), cut to `limit`.

Reasons: "Similar to items you viewed" if cosine to the history-only profile >= 0.10;
"Matches your interest in X" if category share >= 0.20; "Matches your search for “t”"
for the best-matching search term if its cosine >= 0.10.

## Files

```
app.py                      Flask app (create_app factory)
predict.py                  model loading (cached), validation, business rules
recommend.py                TF-IDF recommendation
dataset/generate_dataset.py synthetic data generator (+ dataset/README.md)
dataset/product_prices.csv  generated synthetic dataset
training/preprocess.py      Pandas cleaning
training/train_model.py     training + metadata
training/evaluate_model.py  metrics table + baseline -> models/evaluation_report.md
models/                     price_prediction_model.pkl, model_metadata.json, evaluation_report.md
tests/                      pytest suite (trains its own model in a temp dir)
```
