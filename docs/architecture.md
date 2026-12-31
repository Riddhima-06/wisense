# WiSense System Architecture

## Architectural Style

WiSense follows a **modular monolith** architecture optimized for academic reproducibility, maintainability, and straightforward deployment without unnecessary microservice overhead.

## Layer Breakdown

### 1. Presentation Layer (`frontend/`)
- **Framework:** React 19 + TypeScript + Vite + Tailwind CSS.
- **State & Caching:** TanStack Query manages server state, background polling of training jobs, and cache invalidation on mutations.
- **Routing & Auth:** React Router v7 with a `ProtectedRoute` wrapper verifying JWT sessions via `/api/auth/me`.
- **Visualisation:** Recharts for CSI time-series waveforms, training curves, feature importance, and model comparison charts; custom SVG `SubcarrierHeatmap` and `ConfusionMatrix` components.

### 2. API & Control Plane (`backend/app/`)
- **FastAPI** exposes REST endpoints (`/api/*`) and a full-duplex WebSocket endpoint (`/ws/live`).
- **Security:** Per-user salted PBKDF2-SHA256 password hashing (260,000 iterations) and HS256 JWT bearer tokens.
- **Background Jobs:** `ThreadPoolExecutor` (`services/training_manager.py`) executes ML/PyTorch training asynchronously while streaming progress percentages and log lines to the database.
- **Reporting:** `services/report_generator.py` compiles CSV metric tables and ReportLab PDF research reports.

### 3. Persistence Layer (`PostgreSQL` + `Filesystem Storage`)
- **Database (8 Tables):** `users`, `datasets`, `preprocessing_configs`, `models`, `experiments`, `predictions`, `events`, `devices` managed via SQLAlchemy 2.0 and Alembic migrations.
- **Binary Storage (`storage/`):** Large CSI recordings (`.csv`/`.npz`/`.npy`) and serialized model bundles (`.joblib`) live on disk, while metadata, checksums, metrics, and file paths are indexed in PostgreSQL.

### 4. Machine Learning & DSP Engine (`ml/`)
Independent Python package importable by both the backend and standalone scripts:
- `ml/data_loader/`: Adapter pattern (`UTHARAdapter`, plus isolated stubs for `WiFiWildAdapter`, `Widar3Adapter`, `WiARAdapter`).
- `ml/preprocessing/`: Imputation, outlier clipping, moving average / median / Butterworth filters, phase sanitization, sliding-window segmentation, and leak-free `CSINormalizer`.
- `ml/feature_extraction/`: 34 deterministic time-, frequency-, and subcarrier-domain features.
- `ml/models/`: Traditional scikit-learn pipelines (`svm`, `random_forest`, `knn`) and PyTorch sequence modules (`cnn_1d`, `lstm`, `cnn_lstm`).
- `ml/anomaly_detection/`: Unsupervised `IsolationForest` fitted exclusively on training folds.
- `ml/evaluation/`: Metrics suite and SHAP/permutation/gradient-saliency explainability.
- `ml/inference/`: Cached bundle loader combining classifier probabilities, confidence gating, and anomaly scoring.
