from pathlib import Path
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.tables import Dataset, Experiment, MLModel, PreprocessingConfig, User
from app.schemas.schemas import ExperimentCreate, ExperimentOut
from app.security import get_current_user, get_optional_user
from app.services.report_generator import generate_experiment_pdf, generate_models_csv
from app.services.training_manager import submit_training_job
from ml.models import TRADITIONAL_ARCHITECTURES

router = APIRouter(prefix="/api/experiments", tags=["Experiments"])


def _to_exp_out(e: Experiment) -> ExperimentOut:
    out = ExperimentOut.model_validate(e)
    out.dataset_name = e.dataset.name if e.dataset else None
    return out


@router.get("", response_model=list[ExperimentOut])
def list_experiments(
    dataset_id: Optional[str] = Query(default=None),
    architecture: Optional[str] = Query(default=None),
    status_filter: Optional[str] = Query(default=None, alias="status"),
    db: Session = Depends(get_db),
):
    q = db.query(Experiment)
    if dataset_id:
        q = q.filter(Experiment.dataset_id == dataset_id)
    if architecture:
        q = q.filter(Experiment.model_architecture == architecture)
    if status_filter:
        q = q.filter(Experiment.status == status_filter)
    rows = q.order_by(Experiment.created_at.desc()).all()
    return [_to_exp_out(r) for r in rows]


@router.post("", response_model=ExperimentOut, status_code=status.HTTP_201_CREATED)
def create_experiment(
    payload: ExperimentCreate,
    sync: bool = Query(default=False),
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_optional_user),
):
    ds = db.query(Dataset).filter(Dataset.id == payload.dataset_id).first()
    if not ds:
        raise HTTPException(status_code=404, detail="Selected dataset not found.")
    if not Path(ds.file_path).exists():
        raise HTTPException(status_code=404, detail="Dataset file missing on storage.")

    prep_cfg = dict(payload.preprocessing_config or {})
    if payload.preprocessing_config_id:
        saved_cfg = (
            db.query(PreprocessingConfig)
            .filter(PreprocessingConfig.id == payload.preprocessing_config_id)
            .first()
        )
        if saved_cfg:
            prep_cfg = {
                "filter_type": saved_cfg.filter_type,
                "filter_params": saved_cfg.filter_params,
                "outlier_method": saved_cfg.outlier_method,
                "outlier_threshold": saved_cfg.outlier_threshold,
                "normalization": saved_cfg.normalization,
                "window_size": saved_cfg.window_size,
                "overlap_percent": saved_cfg.overlap_percent,
            }
    if not prep_cfg:
        prep_cfg = {
            "filter_type": "butterworth",
            "filter_params": {"cutoff_hz": 10.0, "sampling_rate_hz": 100.0, "order": 4},
            "outlier_method": "iqr",
            "outlier_threshold": 3.0,
            "normalization": "zscore",
        }

    category = (
        "traditional"
        if payload.model_architecture in TRADITIONAL_ARCHITECTURES
        else "deep_learning"
    )
    model_row = MLModel(
        name=f"{payload.name.strip()} ({payload.model_architecture.upper()})",
        version="exp-1.0",
        architecture=payload.model_architecture,
        category=category,
        dataset_id=ds.id,
        status="queued" if payload.run_immediately else "queued",
        progress=0.0,
        hyperparameters=payload.hyperparameters,
        preprocessing_config=prep_cfg,
        training_logs=[f"Initialized via Experiment '{payload.name.strip()}'."],
        classes=ds.activities,
        created_by_id=current_user.id if current_user else None,
    )
    db.add(model_row)
    db.flush()

    exp = Experiment(
        name=payload.name.strip(),
        description=payload.description,
        dataset_id=ds.id,
        model_id=model_row.id,
        model_architecture=payload.model_architecture,
        preprocessing_config_id=payload.preprocessing_config_id,
        preprocessing_config=prep_cfg,
        hyperparameters=payload.hyperparameters,
        random_seed=payload.random_seed,
        test_size=payload.test_size,
        status="queued" if payload.run_immediately else "created",
        notes=payload.notes,
        created_by_id=current_user.id if current_user else None,
    )
    db.add(exp)
    db.commit()
    db.refresh(exp)

    if payload.run_immediately:
        submit_training_job(
            model_id=model_row.id,
            dataset_id=ds.id,
            test_size=payload.test_size,
            random_seed=payload.random_seed,
            experiment_id=exp.id,
            sync=sync,
        )
        if sync:
            db.refresh(exp)

    return _to_exp_out(exp)


@router.post("/{experiment_id}/run", response_model=ExperimentOut)
def run_experiment(
    experiment_id: str,
    sync: bool = Query(default=False),
    db: Session = Depends(get_db),
):
    exp = db.query(Experiment).filter(Experiment.id == experiment_id).first()
    if not exp or not exp.model_id:
        raise HTTPException(status_code=404, detail="Experiment not found.")
    exp.status = "queued"
    db.commit()
    submit_training_job(
        model_id=exp.model_id,
        dataset_id=exp.dataset_id,
        test_size=exp.test_size,
        random_seed=exp.random_seed,
        experiment_id=exp.id,
        sync=sync,
    )
    if sync:
        db.refresh(exp)
    return _to_exp_out(exp)


@router.get("/export/csv")
def export_analytics_csv(db: Session = Depends(get_db)):
    models = db.query(MLModel).filter(MLModel.status == "completed").order_by(MLModel.completed_at.desc()).all()
    rows = []
    for m in models:
        rows.append(
            {
                "id": m.id,
                "name": m.name,
                "version": m.version,
                "architecture": m.architecture,
                "category": m.category,
                "dataset_name": m.dataset.name if m.dataset else "",
                "split_strategy": m.split_strategy,
                "metrics": m.metrics or {},
                "model_size_bytes": m.model_size_bytes,
                "completed_at": m.completed_at.isoformat() if m.completed_at else "",
            }
        )
    csv_text = generate_models_csv(rows)
    return Response(
        content=csv_text,
        media_type="text/csv",
        headers={"Content-Disposition": 'attachment; filename="wisense_model_metrics.csv"'},
    )


@router.get("/{experiment_id}", response_model=ExperimentOut)
def get_experiment(experiment_id: str, db: Session = Depends(get_db)):
    exp = db.query(Experiment).filter(Experiment.id == experiment_id).first()
    if not exp:
        raise HTTPException(status_code=404, detail="Experiment not found.")
    return _to_exp_out(exp)


@router.get("/{experiment_id}/report/pdf")
def export_experiment_pdf(experiment_id: str, db: Session = Depends(get_db)):
    exp = db.query(Experiment).filter(Experiment.id == experiment_id).first()
    if not exp:
        raise HTTPException(status_code=404, detail="Experiment not found.")
    ds_name = exp.dataset.name if exp.dataset else exp.dataset_id
    pdf_bytes = generate_experiment_pdf(
        title=exp.name,
        subtitle=f"Experiment ID: {exp.id}",
        metadata=[
            ("Experiment ID", exp.id),
            ("Dataset", ds_name),
            ("Model Architecture", exp.model_architecture.upper()),
            ("Status", exp.status),
            ("Random Seed", str(exp.random_seed)),
            ("Test Split Ratio", str(exp.test_size)),
            ("Preprocessing", str(exp.preprocessing_config)),
            ("Hyperparameters", str(exp.hyperparameters)),
        ],
        metrics=exp.metrics or {},
        notes=exp.notes or exp.description,
    )
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="wisense_experiment_{exp.id[:8]}.pdf"'
        },
    )


@router.delete("/{experiment_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_experiment(
    experiment_id: str,
    db: Session = Depends(get_db),
    _user: User = Depends(get_current_user),
):
    exp = db.query(Experiment).filter(Experiment.id == experiment_id).first()
    if not exp:
        raise HTTPException(status_code=404, detail="Experiment not found.")
    db.delete(exp)
    db.commit()
    return None
