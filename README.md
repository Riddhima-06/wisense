# WiSense — Intelligence Beyond Vision

**WiSense** is an end-to-end, camera-free **Wi-Fi Channel State Information (CSI) Human Activity Recognition and Wireless Sensing Research Platform**. It provides a complete full-stack environment for CSI dataset ingestion, signal processing, leak-free machine learning experimentation, explainability, open-set unknown/anomaly detection, WebSocket dataset replay, and hardware CSI receiver integration.

---

## 1. Project Overview

Modern activity monitoring systems rely heavily on optical cameras (which raise severe privacy concerns and fail in low light or occlusions) or wearable sensors (which suffer from compliance and battery limitations). **WiSense** analyses fine-grained subcarrier amplitude and phase perturbations in ambient IEEE 802.11n/ac Wi-Fi signals (Channel State Information) to infer human motion and activity patterns without cameras.

## 2. Problem Statement

Academic Wi-Fi sensing codebases are frequently fragmented collections of Jupyter notebooks with hardcoded file paths, data-leaking preprocessing pipelines, random train/test splits that overstate cross-subject generalization, and no unified visualization or deployment layer.

## 3. Motivation

WiSense bridges wireless signal processing research and production-grade software engineering by combining:
- Strict train/test isolation (zero preprocessing leakage, subject-independent split support).
- Honest separation between **DEMO/REPLAY** datasets and **Live Hardware** CSI receivers.
- Reproducible experiment tracking, statistical metrics, SHAP/saliency explainability, and downloadable PDF/CSV research reports.

## 4. System Architecture

WiSense uses a **clean modular monolithic architecture**:

```
┌─────────────────────────────────────────────────────────────────────────┐
│                    React + TypeScript + Vite Frontend                   │
│  12 Pages · Tailwind CSS · Recharts · TanStack Query · WebSocket Client │
└───────────────────────────────┬────────────────────────┬────────────────┘
                                │ REST (/api/*)          │ WS (/ws/live)
┌───────────────────────────────▼────────────────────────▼────────────────┐
│                      FastAPI Backend (Python 3.11)                      │
│  Auth (JWT+PBKDF2) · Datasets · Processing · Models · Experiments ·     │
│  Activity · Events · Devices · Background Trainer · PDF/CSV Reports     │
└──────────────┬─────────────────────────────────┬────────────────────────┘
               │ SQLAlchemy 2.0 + Alembic        │ Direct Python Package
┌──────────────▼──────────────┐     ┌────────────▼────────────────────────┐
│   PostgreSQL (8 Tables)     │     │     ml/ Engine Package              │
│  users, datasets, models,   │     │  data_loader (UT-HAR + adapters)    │
│  experiments, predictions,  │     │  preprocessing · feature_extraction │
│  events, devices,           │     │  traditional (SVM/RF/KNN)           │
│  preprocessing_configs      │     │  deep_learning (1D-CNN/LSTM/Hybrid) │
└─────────────────────────────┘     │  anomaly_detection · SHAP/eval      │
                                    └─────────────────────────────────────┘
```

See [docs/architecture.md](docs/architecture.md) for detailed component and data-flow diagrams.

## 5. Technology Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS, Recharts, Lucide Icons, React Router, TanStack Query
- **Backend:** Python 3.11, FastAPI, Pydantic v2, SQLAlchemy 2.0, Alembic, PostgreSQL (`psycopg`), WebSockets, Uvicorn, ReportLab
- **Machine Learning & DSP:** NumPy, Pandas, SciPy, Scikit-learn, PyTorch, Joblib, SHAP, Matplotlib
- **Infrastructure & QA:** Docker, Docker Compose, Nginx, Pytest, Vitest, React Testing Library

## 6. Channel State Information (CSI) Explanation

Unlike coarse single-value RSSI, IEEE 802.11 OFDM receivers estimate the complex channel frequency response across multiple orthogonal subcarriers:

$$H(f_k, t) = |H(f_k, t)| e^{j \angle H(f_k, t)}$$

When a human walks, sits, picks up an object, or falls within the RF propagation environment, multipath reflection lengths and Doppler shifts alter both amplitude $|H|$ and phase $\angle H$ across subcarriers $k = 1 \dots S$ over time $t$.

## 7. Dataset Information

- **Active Adapter (`ut_har`):** Supports UT-HAR-formatted `.npz`, `.csv`, and `.npy` files (`allow_pickle=False` for upload safety). Supports all 7 canonical UT-HAR classes (`lie down`, `fall`, `walk`, `pickup`, `run`, `sit down`, `stand up`), optional `phase` tensors, and optional `subject_ids`.
- **Bundled Demo Sample:** A deterministic, explicitly labelled **DEMO / SYNTHETIC** UT-HAR-compatible generator is available via Dataset Lab (`Load UT-HAR Demo Sample`, `Sample NPZ`, `Sample CSV`) so users can verify the full workflow immediately without downloading multi-GB archives.
- **Future Research Adapters:** Separate isolated adapter interfaces are registered for `wifi_wild` (WiFi-Wild), `widar_3` (Widar 3.0), and `wiar` (WiAR).

See [docs/data-format.md](docs/data-format.md).

## 8. Machine Learning Methodology

- **Leak-Free Pipeline:** Train/test splitting happens **before** fitting `CSINormalizer`, `StandardScaler`, or `IsolationForest`.
- **Split Integrity:** Uses `GroupShuffleSplit` (`subject_independent`) whenever `subject_ids` are present; falls back to `StratifiedShuffleSplit` with an explicit UI warning that random splits do not prove cross-subject generalisation.
- **Supported Models:** SVM, Random Forest, KNN (34 engineered time/frequency/subcarrier features) and PyTorch 1D-CNN, LSTM, CNN-LSTM (raw denoised CSI sequences).
- **Unknown & Anomaly Separation:** Classifier confidence gating (`Unknown Activity`) is explicitly decoupled from unsupervised `IsolationForest` out-of-distribution anomaly scoring.

See [docs/ml-methodology.md](docs/ml-methodology.md).

## 9. Feature List (12 Application Pages)

1. `/` — Public Landing Page with animated CSI sensing pipeline illustration
2. `/dashboard` — Central monitoring dashboard (live DB counts, charts, signal preview, host resources)
3. `/monitoring` — Real-time WebSocket CSI Monitoring (`DEMO/REPLAY` & honest `Live Hardware` probe)
4. `/datasets` & `/datasets/:id` — Dataset Lab (upload, validation, adapter registry, waveforms, delete)
5. `/signal-processing` — Signal Processing Studio (Moving Avg, Median, Butterworth, IQR/Z-score, normalization, phase sanitization, windowing, CSV export)
6. `/models` — AI Model Lab (background training, live progress/logs, DL loss/accuracy curves, comparison)
7. `/analytics` — Model Performance & Explainability (Confusion Matrix, Macro/Weighted F1, ROC-AUC, Latency, SHAP/Permutation/Saliency + limitations, CSV/PDF export)
8. `/activity` — Activity Recognition (confidence threshold slider, anomaly threshold slider, probability bars, history)
9. `/events` — Event Centre (anomaly, unknown, data quality, device, and explicitly experimental non-medical fall alerts with acknowledgement)
10. `/experiments` & `/experiments/:id` — Research Experiment Manager (unique IDs, seed tracking, peer comparisons, PDF reports)
11. `/devices` — Device Management (ESP32 USB Serial / Wi-Fi Socket / WebSocket bridge adapters)
12. `/settings` — User Profile, Theme, Notifications, API Config, Data Retention, Password Security

## 10. Installation

### Option A: Docker Compose (Recommended)

```bash
cp .env.example .env
docker compose up --build
```

- Frontend UI: `http://localhost:3000`
- FastAPI Backend & Swagger Docs: `http://localhost:8000/docs`
- PostgreSQL: `localhost:5432`

### Option B: Local Development (Without Docker)

#### 11. Environment Setup

```bash
cp .env.example .env
```

For local development without PostgreSQL installed, comment out the PostgreSQL `DATABASE_URL` and use SQLite (or omit `DATABASE_URL` to default to `./storage/wisense_dev.db`). For PostgreSQL, set:

```env
DATABASE_URL=postgresql+psycopg://wisense:wisense_pass@localhost:5432/wisense
```

#### 12. Database Setup (Alembic Migrations)

```bash
python -m venv .venv
# Windows PowerShell:
.\.venv\Scripts\Activate.ps1
# Linux/macOS:
# source .venv/bin/activate

pip install -r backend/requirements.txt
cd backend
alembic upgrade head
```

#### 13. Running the Backend

```bash
cd backend
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

#### 14. Running the Frontend

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`. Default local bootstrap researcher credentials (hashed via PBKDF2-SHA256 in the database):
- **Email:** `researcher@wisense.dev`
- **Password:** `WiSenseResearch2026!`

## 15. Running ML Experiments

1. Sign in and navigate to **Dataset Lab** (`/datasets`).
2. Upload your UT-HAR `.npz` / `.csv` dataset or click **Load UT-HAR Demo Sample**.
3. Explore filters and stats in **Signal Processing Studio** (`/signal-processing`).
4. Train models in **AI Model Lab** (`/models`) or create tracked runs in **Research Experiments** (`/experiments`).
5. Inspect confusion matrices, SHAP/feature importances, and export PDF/CSV reports in **Model Performance** (`/analytics`).

See [docs/experiment-guide.md](docs/experiment-guide.md).

## 16. Testing

```bash
# Backend, ML engine, API integration & WebSocket tests
pytest backend/tests -v

# Frontend navigation & form validation tests
cd frontend
npm test
```

## 17. Deployment

### One-Click Cloud Deployment (Render — Free PostgreSQL + Unified Full-Stack Docker)

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/Riddhima-06/wisense)

Clicking **Deploy to Render** reads [`render.yaml`](render.yaml), builds the unified full-stack [`Dockerfile`](Dockerfile) (React SPA + FastAPI + WebSockets + CPU-only PyTorch), provisions a managed PostgreSQL database (`wisense-db`), runs Alembic migrations automatically, and exposes your public `https://<your-service>.onrender.com` URL.

### Hugging Face Spaces (Free 16 GB RAM Docker Hosting — Best for Deep Learning)

1. Create a new **Docker** Space on https://huggingface.co/new-space.
2. Push this repository (root [`Dockerfile`](Dockerfile) builds both frontend & backend; set Space `app_port: 8000`).
3. Your full application (including PyTorch 1D-CNN / LSTM / CNN-LSTM training with 16 GB RAM) will be live at `https://<username>-<space-name>.hf.space`.

### Docker Compose (Self-Hosted)

`docker-compose.yml` provisions `db` (PostgreSQL 16 with healthcheck), `backend` (auto-runs `alembic upgrade head` on boot + Uvicorn), and `frontend` (multi-stage Vite build served by Nginx with `/api/` and `/ws/` reverse proxying). Change `SECRET_KEY` and PostgreSQL credentials via environment variables before deploying outside localhost.

## 18. Hardware Integration

WiSense provides an extensible `DeviceAdapter` layer for ESP32 / ESP32-S3 (`esp-csi`), Intel 5300, and Nexmon CSI receivers across USB Serial, Wi-Fi Socket, and WebSocket Bridge transports. See [docs/hardware-integration.md](docs/hardware-integration.md).

## 19. Limitations

- **Not Medical-Grade:** Any fall classification output is strictly experimental research output and must never be used for clinical monitoring or emergency alerting.
- **Domain Shift:** Wi-Fi CSI signatures are sensitive to room geometry, furniture placement, and TX/RX antenna positions; models trained in one environment may degrade in another.
- **Hardware Requirement:** Live Wi-Fi sensing requires a physical CSI-capable receiver (such as an ESP32/ESP32-S3 flashed with `esp-csi`); without attached hardware, Live Monitoring operates strictly in explicitly labelled `DEMO/REPLAY` mode.
- **CPU Deep Learning:** PyTorch training defaults to CPU for broad portability; large datasets benefit from GPU acceleration.

## 20. Future Improvements

- Full parsers for WiFi-Wild, Widar 3.0 BVP, and WiAR datasets.
- Cross-domain adaptation (adversarial domain generalization / few-shot fine-tuning).
- Multi-receiver MIMO fusion and live serial background ingestion daemon.
- Automated k-fold cross-subject validation sweeps.
