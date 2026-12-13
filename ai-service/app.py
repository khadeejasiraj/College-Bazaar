"""College Bazaar AI service - internal Flask API (price prediction + recommendations).

Called server-to-server by the Node backend only. Never touches the database.
Run:  python app.py   (binds 127.0.0.1:${FLASK_PORT:-5055})
"""
import hmac
import logging
import os

from flask import Flask, jsonify, request
from werkzeug.exceptions import HTTPException

try:
    from dotenv import load_dotenv

    load_dotenv(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".env"))
except ImportError:  # python-dotenv is optional
    pass

from predict import ModelService, apply_business_rules, validate_prediction_input  # noqa: E402
from recommend import ALGORITHM, RecommendationInputError, recommend, validate_recommendation_input  # noqa: E402

DEFAULT_PORT = 5055
MAX_CONTENT_LENGTH = 2 * 1024 * 1024  # 2 MB: room for 1000 truncated candidate listings

log = logging.getLogger("ai-service")


def _error(status, code, message, details=None):
    err = {"code": code, "message": message}
    if details is not None:
        err["details"] = details
    return jsonify({"success": False, "error": err}), status


def create_app(model_path=None, service_key=None, testing=False):
    app = Flask(__name__)
    app.config["MAX_CONTENT_LENGTH"] = MAX_CONTENT_LENGTH
    app.config["TESTING"] = testing
    app.json.sort_keys = False
    app.json.ensure_ascii = False

    model_service = ModelService(model_path if model_path is not None else os.environ.get("MODEL_PATH"))
    model_service.load()
    app.extensions["model_service"] = model_service
    key = service_key if service_key is not None else os.environ.get("AI_SERVICE_KEY", "")

    @app.before_request
    def require_internal_key():
        if not key or request.path == "/health":
            return None
        supplied = request.headers.get("X-Internal-Key", "")
        if not hmac.compare_digest(supplied.encode(), key.encode()):
            return _error(401, "UNAUTHORIZED", "Missing or invalid internal service key")
        return None

    @app.get("/health")
    def health():
        return jsonify({
            "success": True,
            "status": "ok",
            "model_loaded": model_service.loaded,
            "model_version": model_service.version,
        })

    @app.get("/model-info")
    def model_info():
        if not model_service.loaded:
            return _error(503, "MODEL_UNAVAILABLE", "Price prediction model is not loaded")
        m = model_service.metadata
        return jsonify({
            "success": True,
            "model": {
                "model_version": m.get("model_version"),
                "algorithm": m.get("algorithm"),
                "trained_at": m.get("trained_at"),
                "dataset_version": m.get("dataset_version"),
                "dataset_type": m.get("dataset_type"),
                "training_rows": m.get("training_rows"),
                "test_rows": m.get("test_rows"),
                "features": m.get("features"),
                "metrics": m.get("metrics"),
                "conditions": m.get("conditions"),
                "categories": m.get("categories"),
            },
        })

    @app.post("/predict-price")
    def predict_price():
        body = request.get_json(silent=True)
        if body is None:
            return _error(400, "VALIDATION_ERROR", "Request body must be valid JSON",
                          [{"field": "body", "message": "Send a JSON object with Content-Type: application/json"}])
        features, errors = validate_prediction_input(body)
        if errors:
            return _error(400, "VALIDATION_ERROR", "Invalid input", errors)
        if not model_service.loaded:
            return _error(503, "MODEL_UNAVAILABLE", "Price prediction model is not loaded")
        raw = model_service.raw_predict(features)
        return jsonify({
            "success": True,
            "predicted_price": apply_business_rules(raw, features["original_price"]),
            "currency": "INR",
            "model_version": model_service.version,
            "raw_prediction": round(raw, 2),
            "message": "Price prediction generated successfully",
        })

    @app.post("/recommendations")
    def recommendations():
        body = request.get_json(silent=True)
        if body is None:
            return _error(400, "VALIDATION_ERROR", "Request body must be valid JSON",
                          [{"field": "body", "message": "Send a JSON object with Content-Type: application/json"}])
        try:
            candidates, history, terms, limit = validate_recommendation_input(body)
        except RecommendationInputError as exc:
            return _error(400, "VALIDATION_ERROR", "Invalid input", exc.details)
        personalized, items = recommend(candidates, history, terms, limit)
        return jsonify({
            "success": True,
            "personalized": personalized,
            "recommendations": items,
            "algorithm": ALGORITHM,
        })

    @app.errorhandler(HTTPException)
    def http_error(exc):
        codes = {404: "NOT_FOUND", 405: "METHOD_NOT_ALLOWED", 413: "PAYLOAD_TOO_LARGE", 400: "BAD_REQUEST"}
        messages = {404: "Route not found", 405: "Method not allowed",
                    413: "Request body too large", 400: "Bad request"}
        status = exc.code or 500
        return _error(status, codes.get(status, "HTTP_ERROR"), messages.get(status, exc.name))

    @app.errorhandler(Exception)
    def unhandled(exc):
        log.exception("Unhandled error")
        return _error(500, "INTERNAL_ERROR", "Internal server error")

    return app


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    port = int(os.environ.get("FLASK_PORT", DEFAULT_PORT))
    if os.environ.get("FLASK_ENV") == "development":
        logging.getLogger().setLevel(logging.DEBUG)
    # debug=False always: the Werkzeug debugger must never be exposed.
    create_app().run(host=os.environ.get("FLASK_HOST", "127.0.0.1"), port=port, debug=False, use_reloader=False)
