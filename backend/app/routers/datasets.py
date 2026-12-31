import re
import uuid
from pathlib import Path
from typing import Optional

import numpy as np
from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.config import settings
from app.database import get_db
from app.models.tables import Dataset, Event, User
from app.schemas.schemas import DatasetOut
from app.security import get_current_user, get_optional_user
from ml.data_loader import list_adapters, load_csi_dataset
from ml.data_loader.base import ALLOWED_EXTENSIONS
from ml.data_loader.sample_generator import generate_ut_har_demo_csv, generate_ut_har_demo_npz

router = APIRouter(prefix="/api/datasets", tags=["Datasets"])


def _safe_filename(name: str) -> str:
    base = Path(name).name
    cleaned = re.sub(r"[^A-Za-z0-9._-]", "_", base)
    return cleaned or "csi_dataset.npz"


@router.get("/adapters")
def get_dataset_adapters():
    return {"adapters": list_adapters()}


@router.get("/samples/{sample_type}")
def download_sample_file(sample_type: str):
    """Download a deterministic DEMO / SYNTHETIC UT-HAR-formatted sample file."""
    samples_dir = settings.storage_path / "samples"
    if sample_type == "ut_har_demo_npz":
        target = samples_dir / "ut_har_demo_sample.npz"
        if not target.exists():
            generate_ut_har_demo_npz(target)
        return FileResponse(
            path=target,
            filename="ut_har_demo_sample.npz",
            media_type="application/octet-stream",
        )
    if sample_type == "ut_har_demo_csv":
        target = samples_dir / "ut_har_demo_sample.csv"
        if not target.exists():
            generate_ut_har_demo_csv(target)
        return FileResponse(
            path=target,
            filename="ut_har_demo_sample.csv",
            media_type="text/csv",
        )
    raise HTTPException(status_code=404, detail="Unknown sample file identifier.")


@router.post("/load-demo", response_model=DatasetOut, status_code=status.HTTP_201_CREATED)
def load_bundled_demo_dataset(
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_optional_user),
):
    """Generate and register a clearly labelled DEMO / SYNTHETIC UT-HAR sample dataset."""
    file_id = str(uuid.uuid4())
    dest = settings.storage_path / "datasets" / f"{file_id}_ut_har_demo_sample.npz"
    generate_ut_har_demo_npz(dest, samples_per_class=30, window_length=64, num_subcarriers=30)
    csi = load_csi_dataset(dest, adapter_type="ut_har")
    report = dict(csi.validation_report)
    report["demo_notice"] = (
        "SYNTHETIC DEMO DATASET: Generated deterministically in UT-HAR format (7 classes, 5 subjects) "
        "for workflow testing and dataset replay. Not live Wi-Fi hardware data."
    )

    ds = Dataset(
        id=file_id,
        name="UT-HAR Sample (DEMO / Synthetic)",
        description=(
            "Explicitly labelled synthetic UT-HAR-compatible CSI recording (210 windows, 64 steps, "
            "30 subcarriers, amplitude + phase, 5 subjects) for benchmarking and replay."
        ),
        adapter_type="ut_har",
        file_format="npz",
        file_path=str(dest),
        file_size_bytes=dest.stat().st_size,
        sample_count=csi.sample_count,
        num_subcarriers=csi.num_subcarriers,
        window_length=csi.window_length,
        has_phase=csi.phase is not None,
        has_subject_ids=csi.subject_ids is not None,
        is_demo_sample=True,
        activities=csi.activities,
        dimensions=csi.dimensions,
        status="validated",
        validation_report=report,
        uploaded_by_id=current_user.id if current_user else None,
    )
    db.add(ds)
    db.commit()
    db.refresh(ds)
    return DatasetOut.model_validate(ds)


@router.post("/upload", response_model=DatasetOut, status_code=status.HTTP_201_CREATED)
async def upload_dataset(
    file: UploadFile = File(...),
    name: Optional[str] = Form(default=None),
    description: Optional[str] = Form(default=None),
    adapter_type: str = Form(default="ut_har"),
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_optional_user),
):
    if not file.filename:
        raise HTTPException(status_code=400, detail="Missing filename.")

    ext = Path(file.filename).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported file type '{ext}'. Allowed formats: {', '.join(sorted(ALLOWED_EXTENSIONS))}",
        )

    max_bytes = settings.max_upload_mb * 1024 * 1024
    content = await file.read()
    if len(content) == 0:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")
    if len(content) > max_bytes:
        raise HTTPException(
            status_code=413,
            detail=f"File exceeds maximum allowed size of {settings.max_upload_mb} MB.",
        )

    file_id = str(uuid.uuid4())
    safe_name = _safe_filename(file.filename)
    dest = settings.storage_path / "datasets" / f"{file_id}_{safe_name}"
    dest.write_bytes(content)

    try:
        csi = load_csi_dataset(dest, adapter_type=adapter_type)
    except NotImplementedError as exc:
        dest.unlink(missing_ok=True)
        raise HTTPException(status_code=422, detail=str(exc))
    except Exception as exc:
        dest.unlink(missing_ok=True)
        # Log data quality event
        ev = Event(
            event_type="data_quality_issue",
            severity="warning",
            title=f"Dataset validation failed: {safe_name}",
            description=str(exc),
            metadata_json={"filename": safe_name, "adapter_type": adapter_type},
        )
        db.add(ev)
        db.commit()
        raise HTTPException(status_code=422, detail=f"CSI dataset validation failed: {exc}")

    # Record data quality warning event if NaN/Inf detected
    if csi.validation_report.get("missing_values", 0) > 0:
        db.add(
            Event(
                event_type="data_quality_issue",
                severity="warning",
                title=f"Missing CSI values in {name or safe_name}",
                description=(
                    f"Detected {csi.validation_report['missing_values']} NaN values during upload validation."
                ),
                metadata_json={"dataset_id": file_id},
            )
        )

    ds = Dataset(
        id=file_id,
        name=(name or Path(safe_name).stem).strip(),
        description=description.strip() if description else None,
        adapter_type=adapter_type,
        file_format=ext.lstrip("."),
        file_path=str(dest),
        file_size_bytes=len(content),
        sample_count=csi.sample_count,
        num_subcarriers=csi.num_subcarriers,
        window_length=csi.window_length,
        has_phase=csi.phase is not None,
        has_subject_ids=csi.subject_ids is not None,
        is_demo_sample=False,
        activities=csi.activities,
        dimensions=csi.dimensions,
        status="validated",
        validation_report=csi.validation_report,
        uploaded_by_id=current_user.id if current_user else None,
    )
    db.add(ds)
    db.commit()
    db.refresh(ds)
    return DatasetOut.model_validate(ds)


@router.get("", response_model=list[DatasetOut])
def list_datasets(
    search: Optional[str] = Query(default=None),
    adapter_type: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
):
    q = db.query(Dataset)
    if adapter_type:
        q = q.filter(Dataset.adapter_type == adapter_type)
    if search:
        like = f"%{search.strip()}%"
        q = q.filter(Dataset.name.ilike(like))
    items = q.order_by(Dataset.created_at.desc()).all()
    return [DatasetOut.model_validate(d) for d in items]


@router.get("/{dataset_id}", response_model=DatasetOut)
def get_dataset(dataset_id: str, db: Session = Depends(get_db)):
    ds = db.query(Dataset).filter(Dataset.id == dataset_id).first()
    if not ds:
        raise HTTPException(status_code=404, detail="Dataset not found.")
    return DatasetOut.model_validate(ds)


@router.get("/{dataset_id}/preview")
def preview_dataset(
    dataset_id: str,
    sample_index: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
):
    ds = db.query(Dataset).filter(Dataset.id == dataset_id).first()
    if not ds:
        raise HTTPException(status_code=404, detail="Dataset not found.")
    file_path = Path(ds.file_path)
    if not file_path.exists():
        raise HTTPException(status_code=404, detail="Dataset file missing on storage.")

    csi = load_csi_dataset(file_path, adapter_type=ds.adapter_type)
    idx = min(sample_index, csi.sample_count - 1)
    win = np.nan_to_num(csi.amplitude[idx], nan=0.0)
    t_len, n_sub = win.shape
    s1 = min(1, n_sub - 1)
    s2 = min(2, n_sub - 1)

    amp_preview = [
        {
            "t": int(t),
            "sub0": round(float(win[t, 0]), 4),
            "sub1": round(float(win[t, s1]), 4),
            "sub2": round(float(win[t, s2]), 4),
            "mean": round(float(np.mean(win[t])), 4),
        }
        for t in range(min(t_len, 250))
    ]

    phase_preview = None
    if csi.phase is not None:
        pwin = np.nan_to_num(csi.phase[idx], nan=0.0)
        phase_preview = [
            {
                "t": int(t),
                "sub0": round(float(pwin[t, 0]), 4),
                "sub1": round(float(pwin[t, s1]), 4),
                "sub2": round(float(pwin[t, s2]), 4),
                "mean": round(float(np.mean(pwin[t])), 4),
            }
            for t in range(min(t_len, 250))
        ]

    unique_lbls, counts = np.unique(csi.labels, return_counts=True)
    activity_counts = {str(k): int(v) for k, v in zip(unique_lbls, counts)}

    sample_rows = []
    for i in range(min(csi.sample_count, 50)):
        w = np.nan_to_num(csi.amplitude[i], nan=0.0)
        sample_rows.append(
            {
                "index": i,
                "label": str(csi.labels[i]),
                "subject_id": str(csi.subject_ids[i]) if csi.subject_ids is not None else None,
                "mean_amp": round(float(np.mean(w)), 4),
                "std_amp": round(float(np.std(w)), 4),
                "min_amp": round(float(np.min(w)), 4),
                "max_amp": round(float(np.max(w)), 4),
            }
        )

    return {
        "dataset_id": ds.id,
        "adapter_type": ds.adapter_type,
        "sample_count": csi.sample_count,
        "activity_counts": activity_counts,
        "missing_values": int(csi.validation_report.get("missing_values", 0)),
        "has_phase": csi.phase is not None,
        "amplitude_preview": amp_preview,
        "phase_preview": phase_preview,
        "sample_rows": sample_rows,
    }


@router.delete("/{dataset_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_dataset(
    dataset_id: str,
    db: Session = Depends(get_db),
    _user: User = Depends(get_current_user),
):
    ds = db.query(Dataset).filter(Dataset.id == dataset_id).first()
    if not ds:
        raise HTTPException(status_code=404, detail="Dataset not found.")
    file_path = Path(ds.file_path)
    db.delete(ds)
    db.commit()
    file_path.unlink(missing_ok=True)
    return None
