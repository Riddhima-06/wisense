from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Optional

import numpy as np
import psutil
from fastapi import APIRouter, Depends, Query
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.config import settings
from app.database import get_db
from app.models.tables import Dataset, Device, Event, Experiment, MLModel, Prediction
from app.schemas.schemas import ExperimentOut, PredictionOut
from ml.data_loader import load_csi_dataset

router = APIRouter(prefix="/api", tags=["System"])


@router.get("/health")
def health_check(db: Session = Depends(get_db)):
    db_ok = True
    try:
        db.execute(func.now())
    except Exception:
        try:
            db.query(Dataset).limit(1).all()
        except Exception:
            db_ok = False
    return {
        "status": "ok" if db_ok else "degraded",
        "service": settings.app_name,
        "version": settings.app_version,
        "database": "connected" if db_ok else "error",
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }


@router.get("/system/status")
def system_status(
    range: str = Query(default="all", pattern="^(all|7d|24h)$"),
    db: Session = Depends(get_db),
):
    cutoff: Optional[datetime] = None
    if range == "24h":
        cutoff = datetime.now(timezone.utc) - timedelta(hours=24)
    elif range == "7d":
        cutoff = datetime.now(timezone.utc) - timedelta(days=7)

    datasets_count = db.query(func.count(Dataset.id)).scalar() or 0
    experiments_q = db.query(Experiment)
    predictions_q = db.query(Prediction)
    events_q = db.query(Event)

    if cutoff is not None:
        experiments_q = experiments_q.filter(Experiment.created_at >= cutoff)
        predictions_q = predictions_q.filter(Prediction.created_at >= cutoff)
        events_q = events_q.filter(Event.created_at >= cutoff)

    experiments_count = experiments_q.count()
    models_count = db.query(func.count(MLModel.id)).scalar() or 0
    trained_models = (
        db.query(MLModel)
        .filter(MLModel.status == "completed")
        .order_by(MLModel.completed_at.desc())
        .all()
    )
    predictions_count = predictions_q.count()
    events_count = events_q.count()
    unack_events = events_q.filter(Event.acknowledged.is_(False)).count()
    devices_count = db.query(func.count(Device.id)).scalar() or 0
    connected_devices = db.query(Device).filter(Device.status == "connected").count()

    latest_model = trained_models[0] if trained_models else None
    active_model = None
    if latest_model:
        active_model = {
            "id": latest_model.id,
            "name": latest_model.name,
            "architecture": latest_model.architecture,
            "accuracy": (latest_model.metrics or {}).get("accuracy"),
        }

    latest_dataset = db.query(Dataset).order_by(Dataset.created_at.desc()).first()
    if connected_devices > 0:
        active_source = f"Live Hardware ({connected_devices} connected)"
        sig_quality = {
            "status": "Live Hardware Active",
            "source": "hardware",
            "note": "Receiving packets from registered CSI receiver.",
        }
    elif latest_dataset:
        tag = "DEMO / Synthetic Sample" if latest_dataset.is_demo_sample else "Uploaded Dataset"
        active_source = f"{tag}: {latest_dataset.name}"
        missing = int((latest_dataset.validation_report or {}).get("missing_values", 0))
        sig_quality = {
            "status": "Clean (Offline Dataset)" if missing == 0 else f"{missing} Missing Values",
            "source": "dataset",
            "note": "No live ESP32 hardware connected; operating on stored CSI recordings.",
        }
    else:
        active_source = "No Data Source Connected"
        sig_quality = {
            "status": "Idle / No Source",
            "source": "none",
            "note": "Upload a CSI dataset or configure an ESP32 receiver to begin.",
        }

    # Activity distribution from real stored predictions
    act_rows = (
        predictions_q.with_entities(Prediction.predicted_activity, func.count(Prediction.id))
        .group_by(Prediction.predicted_activity)
        .all()
    )
    activity_distribution = [
        {"activity": str(act), "count": int(cnt)} for act, cnt in act_rows
    ]

    model_perf = []
    for m in trained_models[:8]:
        met = m.metrics or {}
        if "accuracy" in met:
            model_perf.append(
                {
                    "id": m.id,
                    "name": m.name,
                    "architecture": m.architecture,
                    "accuracy": float(met.get("accuracy", 0.0)),
                    "f1_macro": float(met.get("f1_macro", 0.0)),
                    "latency_ms": float(met.get("inference_latency_ms", 0.0)),
                }
            )

    recent_preds = predictions_q.order_by(Prediction.created_at.desc()).limit(6).all()
    recent_exps = experiments_q.order_by(Experiment.created_at.desc()).limit(6).all()

    # CSI signal preview from latest dataset (if any)
    csi_preview = {"dataset_name": None, "is_demo": False, "points": []}
    if latest_dataset and Path(latest_dataset.file_path).exists():
        try:
            csi = load_csi_dataset(Path(latest_dataset.file_path), adapter_type=latest_dataset.adapter_type)
            win = np.nan_to_num(csi.amplitude[0], nan=0.0)
            s1 = min(1, win.shape[1] - 1)
            csi_preview = {
                "dataset_name": latest_dataset.name,
                "is_demo": bool(latest_dataset.is_demo_sample),
                "points": [
                    {
                        "t": int(t),
                        "sub0": round(float(win[t, 0]), 4),
                        "sub1": round(float(win[t, s1]), 4),
                        "mean": round(float(np.mean(win[t])), 4),
                    }
                    for t in range(min(win.shape[0], 100))
                ],
            }
        except Exception:
            pass

    # System resources via psutil
    try:
        cpu_pct = float(psutil.cpu_percent(interval=None))
        mem_pct = float(psutil.virtual_memory().percent)
        disk_pct = float(psutil.disk_usage(str(settings.storage_path)).percent)
    except Exception:
        cpu_pct, mem_pct, disk_pct = None, None, None

    db_backend = "PostgreSQL" if "postgresql" in settings.database_url else "SQLite (Local Dev)"

    return {
        "status": "operational",
        "version": settings.app_version,
        "database": db_backend,
        "active_data_source": active_source,
        "active_model": active_model,
        "counts": {
            "datasets": datasets_count,
            "experiments": experiments_count,
            "models": models_count,
            "trained_models": len(trained_models),
            "predictions": predictions_count,
            "events": events_count,
            "unacknowledged_events": unack_events,
            "devices": devices_count,
            "connected_devices": connected_devices,
        },
        "signal_quality": sig_quality,
        "resources": {
            "cpu_percent": cpu_pct,
            "memory_percent": mem_pct,
            "disk_percent": disk_pct,
        },
        "recent_predictions": [PredictionOut.model_validate(p).model_dump() for p in recent_preds],
        "recent_experiments": [ExperimentOut.model_validate(e).model_dump() for e in recent_exps],
        "activity_distribution": activity_distribution,
        "model_performance_summary": model_perf,
        "csi_preview": csi_preview,
    }
