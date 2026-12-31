"""WiSense FastAPI Application Entrypoint."""

from contextlib import asynccontextmanager
import sys
from pathlib import Path

# Ensure repository root (containing sibling 'ml' package) is importable
REPO_ROOT = Path(__file__).resolve().parents[2]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from app.config import settings
from app.database import Base, SessionLocal, engine
from app.models.tables import User
from app.routers import (
    activity,
    auth,
    datasets,
    devices,
    events,
    experiments,
    models,
    processing,
    system,
    ws_live,
)
from app.security import hash_password


def _bootstrap_initial_user() -> None:
    if not settings.bootstrap_admin_email or not settings.bootstrap_admin_password:
        return
    db = SessionLocal()
    try:
        email = settings.bootstrap_admin_email.lower().strip()
        existing = db.query(User).filter(User.email == email).first()
        if not existing:
            db.add(
                User(
                    email=email,
                    full_name=settings.bootstrap_admin_name,
                    password_hash=hash_password(settings.bootstrap_admin_password),
                    role="admin",
                    preferences={
                        "theme": "dark",
                        "notify_anomalies": True,
                        "notify_training": True,
                        "data_retention_days": 90,
                    },
                )
            )
            db.commit()
    finally:
        db.close()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    settings.storage_path  # ensure storage directories exist
    Base.metadata.create_all(bind=engine)
    _bootstrap_initial_user()
    yield


app = FastAPI(
    title="WiSense API",
    description=(
        "Intelligent Wi-Fi-Based Human Activity Recognition (CSI) and Wireless Sensing Research Platform API."
    ),
    version=settings.app_version,
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(system.router)
app.include_router(datasets.router)
app.include_router(processing.router)
app.include_router(models.router)
app.include_router(experiments.router)
app.include_router(activity.router)
app.include_router(events.router)
app.include_router(devices.router)
app.include_router(ws_live.router)

# Serve built React frontend when present (unified cloud container deployment)
_FRONTEND_DIST = REPO_ROOT / "frontend" / "dist"
if _FRONTEND_DIST.is_dir() and (_FRONTEND_DIST / "index.html").is_file():
    _assets_dir = _FRONTEND_DIST / "assets"
    if _assets_dir.is_dir():
        app.mount("/assets", StaticFiles(directory=str(_assets_dir)), name="frontend-assets")

    @app.get("/{full_path:path}", include_in_schema=False)
    def serve_spa(full_path: str):
        if full_path.startswith("api/") or full_path.startswith("ws/"):
            raise HTTPException(status_code=404, detail="Not found")
        candidate = (_FRONTEND_DIST / full_path).resolve()
        if (
            full_path
            and candidate.is_file()
            and str(candidate).startswith(str(_FRONTEND_DIST.resolve()))
        ):
            return FileResponse(candidate)
        return FileResponse(_FRONTEND_DIST / "index.html")
