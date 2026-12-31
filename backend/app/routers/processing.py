import io
from pathlib import Path
from typing import Optional

import numpy as np
import pandas as pd
from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.tables import Dataset, PreprocessingConfig, User
from app.schemas.schemas import FeatureExtractionRequest, PreprocessingConfigOut, PreprocessingRequest
from app.security import get_optional_user
from ml.data_loader import load_csi_dataset
from ml.feature_extraction import extract_window_features
from ml.preprocessing import (
    CSINormalizer,
    compute_signal_stats,
    preprocess_window,
    sanitize_phase,
    segment_signal,
)

router = APIRouter(prefix="/api/processing", tags=["Signal Processing"])


@router.get("", response_model=list[PreprocessingConfigOut])
def list_preprocessing_configs(db: Session = Depends(get_db)):
    items = db.query(PreprocessingConfig).order_by(PreprocessingConfig.created_at.desc()).limit(50).all()
    return [PreprocessingConfigOut.model_validate(i) for i in items]


@router.post("/run")
def run_signal_processing(
    payload: PreprocessingRequest,
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_optional_user),
):
    ds = db.query(Dataset).filter(Dataset.id == payload.dataset_id).first()
    if not ds:
        raise HTTPException(status_code=404, detail="Dataset not found.")
    path = Path(ds.file_path)
    if not path.exists():
        raise HTTPException(status_code=404, detail="Dataset file missing on storage.")

    csi = load_csi_dataset(path, adapter_type=ds.adapter_type)
    sample_idx = min(payload.sample_index, csi.sample_count - 1)
    sub_idx = min(payload.subcarrier_index, csi.num_subcarriers - 1)

    raw_win = np.nan_to_num(csi.amplitude[sample_idx], nan=0.0)
    processed_win = preprocess_window(
        raw_win,
        filter_type=payload.filter_type,
        filter_params=payload.filter_params,
        outlier_method=payload.outlier_method,
        outlier_threshold=payload.outlier_threshold,
    )

    if payload.normalization != "none":
        norm = CSINormalizer(method=payload.normalization)
        processed_win = norm.fit_transform(processed_win)

    segments = segment_signal(
        processed_win,
        window_size=payload.window_size,
        overlap_percent=payload.overlap_percent,
    )

    raw_trace = raw_win[:, sub_idx]
    proc_trace = processed_win[:, sub_idx]
    raw_stats = compute_signal_stats(raw_trace).to_dict()
    proc_stats = compute_signal_stats(proc_trace).to_dict()

    phase_signal = None
    if payload.extract_phase and csi.phase is not None:
        raw_phase = np.nan_to_num(csi.phase[sample_idx], nan=0.0)
        proc_phase = sanitize_phase(raw_phase)
        phase_signal = [
            {
                "t": int(t),
                "raw": round(float(raw_phase[t, sub_idx]), 4),
                "processed": round(float(proc_phase[t, sub_idx]), 4),
            }
            for t in range(min(raw_phase.shape[0], 250))
        ]

    features = extract_window_features(processed_win)
    summary = {
        "raw_stats": raw_stats,
        "processed_stats": proc_stats,
        "segments_count": int(segments.shape[0]),
        "segment_shape": [int(d) for d in segments.shape],
        "sample_index": sample_idx,
        "subcarrier_index": sub_idx,
    }

    cfg_id = "ephemeral"
    if payload.save_config:
        cfg_row = PreprocessingConfig(
            name=payload.name,
            dataset_id=ds.id,
            filter_type=payload.filter_type,
            filter_params=payload.filter_params,
            outlier_method=payload.outlier_method,
            outlier_threshold=payload.outlier_threshold,
            normalization=payload.normalization,
            window_size=payload.window_size,
            overlap_percent=payload.overlap_percent,
            extract_phase=payload.extract_phase,
            last_summary=summary,
            created_by_id=current_user.id if current_user else None,
        )
        db.add(cfg_row)
        db.commit()
        db.refresh(cfg_row)
        cfg_id = cfg_row.id

    return {
        "config_id": cfg_id,
        "dataset_id": ds.id,
        "sample_index": sample_idx,
        "subcarrier_index": sub_idx,
        "config": payload.model_dump(),
        "raw_signal": [
            {"t": int(t), "value": round(float(raw_trace[t]), 5)}
            for t in range(min(len(raw_trace), 250))
        ],
        "processed_signal": [
            {"t": int(t), "value": round(float(proc_trace[t]), 5)}
            for t in range(min(len(proc_trace), 250))
        ],
        "phase_signal": phase_signal,
        "raw_stats": raw_stats,
        "processed_stats": proc_stats,
        "segments_count": int(segments.shape[0]),
        "segment_shape": [int(d) for d in segments.shape],
        "extracted_features": {k: round(float(v), 5) for k, v in features.items()},
    }


@router.post("/features")
def extract_features_endpoint(
    payload: FeatureExtractionRequest,
    db: Session = Depends(get_db),
):
    ds = db.query(Dataset).filter(Dataset.id == payload.dataset_id).first()
    if not ds:
        raise HTTPException(status_code=404, detail="Dataset not found.")
    csi = load_csi_dataset(Path(ds.file_path), adapter_type=ds.adapter_type)
    idx = min(payload.sample_index, csi.sample_count - 1)
    processed = preprocess_window(
        csi.amplitude[idx],
        filter_type=payload.filter_type,
        filter_params=payload.filter_params,
        outlier_method=payload.outlier_method,
        outlier_threshold=payload.outlier_threshold,
    )
    if payload.normalization != "none":
        processed = CSINormalizer(method=payload.normalization).fit_transform(processed)
    feats = extract_window_features(processed)
    return {
        "dataset_id": ds.id,
        "sample_index": idx,
        "label": str(csi.labels[idx]),
        "feature_count": len(feats),
        "features": {k: round(float(v), 6) for k, v in feats.items()},
    }


@router.get("/{config_id}", response_model=PreprocessingConfigOut)
def get_processing_config(config_id: str, db: Session = Depends(get_db)):
    cfg = db.query(PreprocessingConfig).filter(PreprocessingConfig.id == config_id).first()
    if not cfg:
        raise HTTPException(status_code=404, detail="Preprocessing configuration not found.")
    return PreprocessingConfigOut.model_validate(cfg)


@router.get("/{config_id}/export")
def export_processed_signal_csv(
    config_id: str,
    sample_index: int = 0,
    db: Session = Depends(get_db),
):
    cfg = db.query(PreprocessingConfig).filter(PreprocessingConfig.id == config_id).first()
    if not cfg or not cfg.dataset_id:
        raise HTTPException(status_code=404, detail="Preprocessing configuration or dataset not found.")
    ds = db.query(Dataset).filter(Dataset.id == cfg.dataset_id).first()
    if not ds or not Path(ds.file_path).exists():
        raise HTTPException(status_code=404, detail="Dataset file not found.")

    csi = load_csi_dataset(Path(ds.file_path), adapter_type=ds.adapter_type)
    idx = min(sample_index, csi.sample_count - 1)
    proc = preprocess_window(
        csi.amplitude[idx],
        filter_type=cfg.filter_type,
        filter_params=cfg.filter_params,
        outlier_method=cfg.outlier_method,
        outlier_threshold=cfg.outlier_threshold,
    )
    if cfg.normalization != "none":
        proc = CSINormalizer(method=cfg.normalization).fit_transform(proc)

    cols = [f"sub_{i}" for i in range(proc.shape[1])]
    df = pd.DataFrame(proc, columns=cols)
    df.insert(0, "t", np.arange(proc.shape[0]))
    buf = io.StringIO()
    df.to_csv(buf, index=False)
    buf.seek(0)
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="processed_{ds.id[:8]}_s{idx}.csv"'},
    )
