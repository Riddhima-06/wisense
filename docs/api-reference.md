# WiSense REST & WebSocket API Reference

Interactive OpenAPI/Swagger documentation is served automatically at `/docs` (and ReDoc at `/redoc`) when the FastAPI backend is running.

## Authentication (`/api/auth`)
- `POST /api/auth/register` — Register researcher account (PBKDF2-SHA256 hashed password)
- `POST /api/auth/login` — Authenticate and receive JWT Bearer token
- `GET /api/auth/me` — Fetch current user profile (Bearer required)
- `PATCH /api/auth/me` — Update display name and preferences
- `POST /api/auth/change-password` — Change account password

## Datasets (`/api/datasets`)
- `GET /api/datasets/adapters` — List registered CSI dataset adapters
- `GET /api/datasets/samples/{ut_har_demo_npz|ut_har_demo_csv}` — Download labelled DEMO UT-HAR sample
- `POST /api/datasets/load-demo` — Generate & register labelled DEMO UT-HAR sample in DB
- `POST /api/datasets/upload` — Multipart upload (`.csv`, `.npz`, `.npy`) with validation
- `GET /api/datasets` — List datasets (supports `search`, `adapter_type`)
- `GET /api/datasets/{id}` — Dataset metadata & validation report
- `GET /api/datasets/{id}/preview?sample_index=0` — Amplitude/phase traces & activity distribution
- `DELETE /api/datasets/{id}` — Delete dataset record and file (Bearer required)

## Signal Processing (`/api/processing`)
- `GET /api/processing` — List saved preprocessing configurations
- `POST /api/processing/run` — Run filtering, outlier handling, normalisation, phase sanitization, segmentation & stats
- `POST /api/processing/features` — Extract 34 CSI features for a sample window
- `GET /api/processing/{id}` — Retrieve saved preprocessing config
- `GET /api/processing/{id}/export?sample_index=0` — Export processed CSI window as CSV

## AI Models (`/api/models`)
- `GET /api/models` — List models (supports `dataset_id`, `architecture`, `status`)
- `POST /api/models/train` — Launch background training job (`?sync=true` optional)
- `GET /api/models/{id}` — Model metadata, training progress, logs & curves
- `GET /api/models/{id}/metrics` — Confusion matrix, macro/weighted F1, ROC-AUC, latency
- `GET /api/models/{id}/explain` — Feature importance / SHAP / saliency & limitations
- `POST /api/models/{id}/predict` — Run inference with confidence threshold & anomaly detection
- `DELETE /api/models/{id}` — Delete model record and artifact (Bearer required)

## Research Experiments (`/api/experiments`)
- `POST /api/experiments` — Create (and optionally run) tracked experiment
- `GET /api/experiments` — List experiments
- `GET /api/experiments/{id}` — Experiment details
- `POST /api/experiments/{id}/run` — Re-run experiment
- `GET /api/experiments/{id}/report/pdf` — Download PDF research report
- `GET /api/experiments/export/csv` — Download CSV summary of all evaluated models
- `DELETE /api/experiments/{id}` — Delete experiment (Bearer required)

## Activity, Events, Devices & System
- `GET /api/activity/history` · `POST /api/activity/predict`
- `GET /api/events` · `PATCH /api/events/{id}/acknowledge`
- `GET /api/devices` · `POST /api/devices` · `GET /api/devices/{id}` · `POST /api/devices/{id}/probe` · `DELETE /api/devices/{id}`
- `GET /api/health` · `GET /api/system/status?range=all|7d|24h`

## WebSocket (`/ws/live`)
Client JSON messages:
- `{"action": "ping"}`
- `{"action": "start_replay", "dataset_id": "...", "model_id": "...", "interval_ms": 900}`
- `{"action": "connect_hardware", "device_id": "..."}`
- `{"action": "stop"}`
