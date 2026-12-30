"""PACE Flask REST API (research simulation; controls no real infrastructure)."""
import os

import joblib
from flask import Flask, jsonify, request
from flask_cors import CORS
import model as m

app = Flask(__name__)
allowed_origins = [
    origin.strip()
    for origin in os.getenv("CORS_ORIGINS", "*").split(",")
    if origin.strip()
]
CORS(app, resources={r"/api/*": {"origins": allowed_origins}})
MODEL = joblib.load("pace_model.joblib") if os.path.exists("pace_model.joblib") else m.train()

@app.get("/api/health")
def health():
    return {"status": "ok", "simulation": True}

@app.post("/api/predict")
def predict():
    b = request.get_json(force=True)
    return jsonify(m.predict(MODEL, float(b["vehicles_per_km"]), float(b["avg_speed_kmh"]), float(b["density"]),
                             int(b["hour"]), float(b["historical"]), b.get("weather", "clear")))

@app.post("/api/performance")
def performance():
    b = request.get_json(force=True); normal, corridor = float(b["normal_sec"]), float(b["corridor_sec"])
    saved = normal - corridor
    return {"time_saved_sec": saved, "percent_reduction": saved / normal * 100 if normal else 0}

@app.post("/api/signal/request")
def signal_request():
    """Simulated green request: corridor GREEN after yellow + all-red, conflicting movements RED."""
    b = request.get_json(force=True)
    return {"junction": b["junction_id"], "eta_sec": b["eta_sec"], "corridor": "GREEN", "conflicting": "RED",
            "transition": ["YELLOW 4s", "ALL-RED 2s", "GREEN"], "simulated": True}

if __name__ == "__main__":
    app.run(
        host="0.0.0.0",
        port=int(os.getenv("PORT", "5000")),
        debug=os.getenv("FLASK_DEBUG", "0") == "1",
    )
