# PACE Python backend (optional)

The web app runs fully in the browser. This folder is the modular Python side for the research write-up:

- `model.py` – trains a scikit-learn congestion model (sample data or your CSV).
- `app.py` – Flask REST API: `/api/predict`, `/api/performance`, `/api/signal/request` (simulated).
- `sumo_traci.py` – applies the same green-corridor logic to a SUMO network through TraCI.

```
pip install -r requirements.txt
python model.py && python app.py
```
All data is simulated; nothing here controls real signals or vehicles.

## Production

Deploy `backend/` separately with a Python web service. Set the service root to
`backend`, install `requirements.txt`, and use:

```sh
gunicorn app:app
```

Set `CORS_ORIGINS` to the deployed frontend origin (comma-separated for multiple
origins), for example `https://your-project.vercel.app`. The web app does not call
this optional API by default.
