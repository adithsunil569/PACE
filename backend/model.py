"""PACE traffic congestion model (mirrors src/lib/sim/ml.ts).

Train on the synthetic sample dataset, or pass a CSV of real observations with the
same columns to `train(csv_path)` to replace it.
"""
import numpy as np, pandas as pd, joblib
from sklearn.linear_model import LogisticRegression
from sklearn.ensemble import GradientBoostingRegressor
from sklearn.model_selection import train_test_split
from sklearn.metrics import mean_absolute_error

FEATURES = ["density", "vehicles_per_km", "avg_speed_kmh", "historical", "weather_severity", "hour_sin", "hour_cos"]
WEATHER = {"clear": 0, "cloudy": 0.15, "rain": 0.55, "heavy_rain": 1.0, "fog": 0.6}

def hour_profile(h):
    return min(1, 0.12 + 0.85 * max(np.exp(-((h - 9) ** 2) / 3), np.exp(-((h - 18.5) ** 2) / 4)))

def sample_dataset(n=2000, seed=7):
    rng = np.random.default_rng(seed); rows = []
    for _ in range(n):
        h = rng.integers(0, 24); w = rng.choice(list(WEATHER)); ws = WEATHER[w]
        heavy = rng.random() < 0.2; peak = hour_profile(h)
        d = np.clip(0.12 + 0.5 * peak + (rng.random() - 0.5) * 0.3 + 0.38 * heavy + ws * 0.1, 0.03, 0.98)
        v = d * 140 + rng.random() * 12
        s = np.clip(55 * (1 - 0.75 * d) - ws * 6 + (rng.random() - 0.5) * 6, 5, 60)
        hist = np.clip(peak * 0.8 + rng.random() * 0.2, 0, 1)
        z = -2 + 3 * d + v / 150 - 1.6 * s / 60 + 1.2 * hist + 0.9 * ws
        y = np.clip(1 / (1 + np.exp(-z)) + (rng.random() - 0.5) * 0.08, 0, 1)
        rows.append(dict(density=d, vehicles_per_km=v, avg_speed_kmh=s, historical=hist, weather_severity=ws,
                         hour_sin=np.sin(2 * np.pi * h / 24), hour_cos=np.cos(2 * np.pi * h / 24), congestion=y))
    return pd.DataFrame(rows)

def train(csv_path=None, out="pace_model.joblib"):
    df = pd.read_csv(csv_path) if csv_path else sample_dataset()
    X, y = df[FEATURES], df["congestion"]
    Xtr, Xte, ytr, yte = train_test_split(X, y, test_size=0.2, random_state=1)
    model = GradientBoostingRegressor().fit(Xtr, ytr)
    print("Test MAE:", round(mean_absolute_error(yte, model.predict(Xte)), 4))
    joblib.dump(model, out); return model

def level(score):
    return "low" if score < 0.35 else "moderate" if score < 0.65 else "heavy"

def predict(model, vehicles_per_km, avg_speed_kmh, density, hour, historical, weather="clear"):
    x = pd.DataFrame([dict(density=density, vehicles_per_km=vehicles_per_km, avg_speed_kmh=avg_speed_kmh,
                           historical=historical, weather_severity=WEATHER.get(weather, 0),
                           hour_sin=np.sin(2 * np.pi * hour / 24), hour_cos=np.cos(2 * np.pi * hour / 24))])
    s = float(np.clip(model.predict(x)[0], 0, 1))
    amb_kmh = max(10, 62 * (1 - 0.28 * s))
    return {"score": s, "level": level(s), "clearance_sec": round(20 + 160 * s ** 1.5),
            "traffic_speed_kmh": max(6, 55 * (1 - 0.75 * s)), "ambulance_sec_per_km": 3600 / amb_kmh}

if __name__ == "__main__":
    train()
