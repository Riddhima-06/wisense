from pathlib import Path
from typing import Optional

import numpy as np
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.tables import Dataset, Event, MLModel, Prediction, User
from app.schemas.schemas import ModelOut, ModelPredictRequest, ModelTrainRequest, PredictionOut
from app.security import get_current_user, get_optional_user
from app.services.training_manager import submit_training_job
from ml.data_loader import load_csi_dataset
from ml.inference import clear_model_cache, load_trained_model
from ml.models import TRADITIONAL_ARCHITECTURES

router = APIRouter(prefix="/api/models", tags=["AI Models"])


def _to_model_out(m: MLModel) -> ModelOut:
    out = ModelOut.model_validate(m)
    out.dataset_name = m.dataset.name if m.dataset else None
    return out


def _record_prediction_events(db: Session, pred: Prediction, model_name: str) -> None:
    if pred.is_unknown:
        db.add(
            Event(
                event_type="unknown_activity",
                severity="warning",
                title=f"Unknown activity pattern ({model_name})",
                description=(
                    f"Top softmax class '{pred.raw_top_activity}' confidence ({pred.confidence:.2%}) "
                    f"was below threshold ({pred.confidence_threshold:.2%}). Flagged as Unknown Activity."
                ),
                is_experimental=False,
                metadata_json={"prediction_id": pred.id, "model_id": pred.model_id},
            )
        )
    if pred.is_anomaly:
        db.add(
            Event(
                event_type="unusual_signal",
                severity="warning",
                title=f"Unusual CSI signal detected ({model_name})",
                description=pred.anomaly_explanation or "CSI signal fell outside training feature manifold.",
                is_experimental=False,
                metadata_json={"prediction_id": pred.id, "anomaly_score": pred.anomaly_score},
            )
        )
    if pred.predicted_activity.lower() == "fall" and not pred.is_unknown:
        db.add(
            Event(
                event_type="potential_fall",
                severity="critical",
                title=f"[EXPERIMENTAL] Potential fall pattern classified ({model_name})",
                description=(
                    f"EXPERIMENTAL RESEARCH ALERT ONLY — NOT MEDICAL-GRADE. "
                    f"Model '{model_name}' classified a CSI window as 'fall' with {pred.confidence:.2%} confidence. "
                    "Do not rely on this alert for clinical safety or emergency response."
                ),
                is_experimental=True,
                metadata_json={"prediction_id": pred.id, "confidence": pred.confidence},
            )
        )


@router.get("", response_model=list[ModelOut])
def list_models(
    dataset_id: Optional[str] = Query(default=None),
    architecture: Optional[str] = Query(default=None),
    status_filter: Optional[str] = Query(default=None, alias="status"),
    db: Session = Depends(get_db),
):
    q = db.query(MLModel)
    if dataset_id:
        q = q.filter(MLModel.dataset_id == dataset_id)
    if architecture:
        q = q.filter(MLModel.architecture == architecture)
    if status_filter:
        q = q.filter(MLModel.status == status_filter)
    rows = q.order_by(MLModel.created_at.desc()).all()
    return [_to_model_out(r) for r in rows]


@router.post("/train", response_model=ModelOut, status_code=status.HTTP_202_ACCEPTED)
def train_model(
    payload: ModelTrainRequest,
    sync: bool = Query(default=False, description="Run synchronously (useful for tests/CLI)"),
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_optional_user),
):
    ds = db.query(Dataset).filter(Dataset.id == payload.dataset_id).first()
    if not ds:
        raise HTTPException(status_code=404, detail="Selected dataset not found.")
    if not Path(ds.file_path).exists():
        raise HTTPException(status_code=404, detail="Dataset file is missing from storage.")

    category = "traditional" if payload.architecture in TRADITIONAL_ARCHITECTURES else "deep_learning"
    prep = payload.preprocessing_config or {
        "filter_type": "butterworth",
        "filter_params": {"cutoff_hz": 10.0, "sampling_rate_hz": 100.0, "order": 4},
        "outlier_method": "iqr",
        "outlier_threshold": 3.0,
        "normalization": "zscore",
    }

    m = MLModel(
        name=payload.name.strip(),
        version=payload.version.strip() or "1.0.0",
        architecture=payload.architecture,
        category=category,
        dataset_id=ds.id,
        status="queued",
        progress=0.0,
        hyperparameters=payload.hyperparameters,
        preprocessing_config=prep,
        training_logs=[f"Queued {payload.architecture.upper()} training on '{ds.name}'."],
        classes=ds.activities,
        created_by_id=current_user.id if current_user else None,
    )
    db.add(m)
    db.commit()
    db.refresh(m)

    submit_training_job(
        model_id=m.id,
        dataset_id=ds.id,
        test_size=payload.test_size,
        random_seed=payload.random_seed,
        sync=sync,
    )

    if sync:
        db.refresh(m)
    return _to_model_out(m)


@router.get("/{model_id}", response_model=ModelOut)
def get_model(model_id: str, db: Session = Depends(get_db)):
    m = db.query(MLModel).filter(MLModel.id == model_id).first()
    if not m:
        raise HTTPException(status_code=404, detail="Model not found.")
    return _to_model_out(m)


@router.get("/{model_id}/metrics")
def get_model_metrics(model_id: str, db: Session = Depends(get_db)):
    m = db.query(MLModel).filter(MLModel.id == model_id).first()
    if not m:
        raise HTTPException(status_code=404, detail="Model not found.")
    if m.status != "completed" or not m.metrics:
        raise HTTPException(
            status_code=400,
            detail=f"Model '{m.name}' has not completed training (current status: {m.status}).",
        )
    return {
        "model_id": m.id,
        "name": m.name,
        "architecture": m.architecture,
        "version": m.version,
        "model_size_bytes": m.model_size_bytes,
        "metrics": m.metrics,
        "training_history": m.training_history,
    }


@router.get("/{model_id}/explain")
def get_model_explainability(model_id: str, db: Session = Depends(get_db)):
    m = db.query(MLModel).filter(MLModel.id == model_id).first()
    if not m:
        raise HTTPException(status_code=404, detail="Model not found.")
    if m.status != "completed" or not m.model_file_path:
        raise HTTPException(status_code=400, detail="Model is not trained yet.")
    loaded = load_trained_model(Path(m.model_file_path))
    exp = dict(loaded.explainability)
    exp["model_id"] = m.id
    return exp


@router.post("/{model_id}/predict", response_model=PredictionOut)
def predict_with_model(
    model_id: str,
    payload: ModelPredictRequest,
    db: Session = Depends(get_db),
):
    m = db.query(MLModel).filter(MLModel.id == model_id).first()
    if not m:
        raise HTTPException(status_code=404, detail="Model not found.")
    if m.status != "completed" or not m.model_file_path:
        raise HTTPException(
            status_code=400,
            detail=f"Cannot run inference: model '{m.name}' is not trained (status={m.status}).",
        )

    window: Optional[np.ndarray] = None
    used_dataset_id = payload.dataset_id
    if payload.csi_window is not None:
        window = np.asarray(payload.csi_window, dtype=np.float32)
    else:
        ds_id = payload.dataset_id or m.dataset_id
        ds = db.query(Dataset).filter(Dataset.id == ds_id).first()
        if not ds or not Path(ds.file_path).exists():
            raise HTTPException(status_code=404, detail="Dataset required for sample prediction not found.")
        csi = load_csi_dataset(Path(ds.file_path), adapter_type=ds.adapter_type)
        idx = min(payload.sample_index or 0, csi.sample_count - 1)
        window = csi.amplitude[idx]
        used_dataset_id = ds.id

    loaded = load_trained_model(Path(m.model_file_path))
    res = loaded.predict_window(
        window,
        confidence_threshold=payload.confidence_threshold,
        anomaly_threshold=payload.anomaly_threshold,
    )

    mean_trace = np.mean(np.nan_to_num(window, nan=0.0), axis=1)
    preview = [{"t": int(t), "value": round(float(mean_trace[t]), 4)} for t in range(min(len(mean_trace), 100))]

    pred = Prediction(
        model_id=m.id,
        dataset_id=used_dataset_id,
        predicted_activity=res["predicted_activity"],
        raw_top_activity=res["raw_top_activity"],
        confidence=res["confidence"],
        confidence_threshold=res["confidence_threshold"],
        is_unknown=res["is_unknown"],
        anomaly_score=res["anomaly_score"],
        is_anomaly=res["is_anomaly"],
        anomaly_explanation=res["anomaly_explanation"],
        class_probabilities=res["class_probabilities"],
        source_mode=payload.source_mode,
        signal_preview=preview,
    )
    db.add(pred)
    db.flush()
    _record_prediction_events(db, pred, m.name)
    db.commit()
    db.refresh(pred)

    out = PredictionOut.model_validate(pred)
    out.model_name = m.name
    return out


@router.delete("/{model_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_model(
    model_id: str,
    db: Session = Depends(get_db),
    _user: User = Depends(get_current_user),
):
    m = db.query(MLModel).filter(MLModel.id == model_id).first()
    if not m:
        raise HTTPException(status_code=404, detail="Model not found.")
    file_path = Path(m.model_file_path) if m.model_file_path else None
    db.delete(m)
    db.commit()
    if file_path:
        clear_model_cache(file_path)
        file_path.unlink(missing_ok=True)
    return None
