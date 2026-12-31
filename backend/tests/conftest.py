import os
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

REPO_ROOT = Path(__file__).resolve().parents[2]
BACKEND_DIR = REPO_ROOT / "backend"
for p in (str(REPO_ROOT), str(BACKEND_DIR)):
    if p not in sys.path:
        sys.path.insert(0, p)


@pytest.fixture(scope="session")
def test_env(tmp_path_factory):
    base = tmp_path_factory.mktemp("wisense_test")
    db_file = base / "test_wisense.db"
    storage = base / "storage"
    storage.mkdir(parents=True, exist_ok=True)
    os.environ["DATABASE_URL"] = f"sqlite:///{db_file.as_posix()}"
    os.environ["STORAGE_DIR"] = str(storage)
    os.environ["SECRET_KEY"] = "test-secret-key-for-pytest-suite-only"
    return {"base": base, "db_file": db_file, "storage": storage}


@pytest.fixture(scope="session")
def client(test_env):
    from app.config import settings

    settings.database_url = os.environ["DATABASE_URL"]
    settings.storage_dir = os.environ["STORAGE_DIR"]
    settings.storage_path

    from app.database import Base, engine
    from app.main import app

    Base.metadata.create_all(bind=engine)
    with TestClient(app) as c:
        yield c


@pytest.fixture(scope="session")
def auth_headers(client):
    res = client.post(
        "/api/auth/login",
        json={
            "email": "researcher@wisense.dev",
            "password": "WiSenseResearch2026!",
        },
    )
    assert res.status_code == 200, res.text
    token = res.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}
