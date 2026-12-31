"""Background ML training job manager using ThreadPoolExecutor so FastAPI stays responsive."""

from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

from app.config import settings
from app.database import SessionLocal
from app.models.tables import Dataset, Event, Experiment, MLModel
from ml.training import train_and_evaluate

_EXECUTOR = ThreadPoolExecutor(max_workers=2, thread_name_prefix="wisense-trainer")


def _run_training_job(
    model_id: str,
    dataset_id: str,
    test_size: float,
    random_seed: int,
    experiment_id: Optional[str] = None,
) -> None:
    db = SessionLocal()
    try:
        model_row = db.query(MLModel).filter(MLModel.id == model_id).first()
        ds = db.query(Dataset).filter(Dataset.id == dataset_id).first()
        exp = db.query(Experiment).filter(Experiment.id == experiment_id).first() if experiment_id else None
        if not model_row or not ds:
            return

        model_row.status = "training"
        model_row.progress = 2.0
        logs = list(model_row.training_logs or [])
        logs.append(f"[{datetime.now(timezone.utc).strftime('%H:%M:%S')}] Starting training job for {model_row.name}")
        model_row.training_logs = logs
        if exp:
            exp.status = "running"
        db.commit()

        def on_progress(pct: float, msg: str):
            ts = datetime.now(timezone.utc).strftime("%H:%M:%S")
            m = db.query(MLModel).filter(MLModel.id == model_id).first()
            if not m:
                return
            m.progress = round(min(99.0, max(0.0, pct)), 1)
            cur_logs = list(m.training_logs or [])
            cur_logs.append(f"[{ts}] {msg}")
            m.training_logs = cur_logs[-80:]
            db.commit()

        out_file = settings.storage_path / "models" / f"{model_id}_{model_row.architecture}.joblib"
        outcome = train_and_evaluate(
            dataset_path=Path(ds.file_path),
            adapter_type=ds.adapter_type,
            architecture=model_row.architecture,
            output_path=out_file,
            hyperparameters=model_row.hyperparameters,
            preprocessing_config=model_row.preprocessing_config,
            test_size=test_size,
            random_seed=random_seed,
            progress_cb=on_progress,
        )

        # Reload fresh rows before finalizing
        model_row = db.query(MLModel).filter(MLModel.id == model_id).first()
        if model_row:
            model_row.status = "completed"
            model_row.progress = 100.0
            model_row.metrics = outcome.metrics
            model_row.training_history = outcome.training_history
            model_row.model_file_path = str(outcome.model_file_path)
            model_row.model_size_bytes = outcome.model_size_bytes
            model_row.classes = outcome.classes
            model_row.split_strategy = outcome.split_strategy
            model_row.completed_at = datetime.now(timezone.utc)
            final_logs = list(model_row.training_logs or [])
            final_logs.append(
                f"[{datetime.now(timezone.utc).strftime('%H:%M:%S')}] Saved artifact ({outcome.model_size_bytes} bytes)."
            )
            model_row.training_logs = final_logs[-80:]

        if experiment_id:
            exp = db.query(Experiment).filter(Experiment.id == experiment_id).first()
            if exp:
                exp.status = "completed"
                exp.metrics = outcome.metrics
                exp.completed_at = datetime.now(timezone.utc)

        db.commit()
    except Exception as exc:
        db.rollback()
        err_msg = str(exc)
        model_row = db.query(MLModel).filter(MLModel.id == model_id).first()
        if model_row:
            model_row.status = "failed"
            model_row.error_message = err_msg
            cur_logs = list(model_row.training_logs or [])
            cur_logs.append(f"[{datetime.now(timezone.utc).strftime('%H:%M:%S')}] ERROR: {err_msg}")
            model_row.training_logs = cur_logs[-80:]
        if experiment_id:
            exp = db.query(Experiment).filter(Experiment.id == experiment_id).first()
            if exp:
                exp.status = "failed"
        db.add(
            Event(
                event_type="processing_failure",
                severity="critical",
                title=f"Model training failed ({model_id[:8]})",
                description=err_msg,
                metadata_json={"model_id": model_id, "dataset_id": dataset_id},
            )
        )
        db.commit()
    finally:
        db.close()


def submit_training_job(
    model_id: str,
    dataset_id: str,
    test_size: float = 0.2,
    random_seed: int = 42,
    experiment_id: Optional[str] = None,
    sync: bool = False,
) -> None:
    if sync:
        _run_training_job(model_id, dataset_id, test_size, random_seed, experiment_id)
    else:
        _EXECUTOR.submit(_run_training_job, model_id, dataset_id, test_size, random_seed, experiment_id)
