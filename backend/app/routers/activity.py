from typing import Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.tables import MLModel, Prediction
from app.routers.models import predict_with_model
from app.schemas.schemas import ActivityPredictRequest, ModelPredictRequest, PredictionOut

router = APIRouter(prefix="/api/activity", tags=["Activity Recognition"])


@router.get("/history", response_model=list[PredictionOut])
def get_activity_history(
    model_id: Optional[str] = Query(default=None),
    activity: Optional[str] = Query(default=None),
    only_unknown: bool = Query(default=False),
    only_anomalies: bool = Query(default=False),
    limit: int = Query(default=50, ge=1, le=200),
    db: Session = Depends(get_db),
):
    q = db.query(Prediction)
    if model_id:
        q = q.filter(Prediction.model_id == model_id)
    if activity:
        q = q.filter(Prediction.predicted_activity == activity)
    if only_unknown:
        q = q.filter(Prediction.is_unknown.is_(True))
    if only_anomalies:
        q = q.filter(Prediction.is_anomaly.is_(True))

    rows = q.order_by(Prediction.created_at.desc()).limit(limit).all()
    model_names = {m.id: m.name for m in db.query(MLModel.id, MLModel.name).all()}
    out = []
    for r in rows:
        item = PredictionOut.model_validate(r)
        item.model_name = model_names.get(r.model_id)
        out.append(item)
    return out


@router.post("/predict", response_model=PredictionOut)
def predict_activity(
    payload: ActivityPredictRequest,
    db: Session = Depends(get_db),
):
    req = ModelPredictRequest(
        dataset_id=payload.dataset_id,
        sample_index=payload.sample_index,
        csi_window=payload.csi_window,
        confidence_threshold=payload.confidence_threshold,
        anomaly_threshold=payload.anomaly_threshold,
        source_mode=payload.source_mode,
    )
    return predict_with_model(model_id=payload.model_id, payload=req, db=db)
