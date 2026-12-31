from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict


ROOT_DIR = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    app_name: str = "WiSense"
    app_env: str = "development"
    app_version: str = "1.0.0"
    secret_key: str = "wisense-dev-secret-key-change-in-production-32bytes"
    access_token_expire_minutes: int = 1440

    database_url: str = f"sqlite:///{(ROOT_DIR / 'storage' / 'wisense_dev.db').as_posix()}"
    storage_dir: str = str(ROOT_DIR / "storage")
    max_upload_mb: int = 100

    cors_origins: str = "http://localhost:5173,http://localhost:3000,http://127.0.0.1:5173"

    bootstrap_admin_email: str = "researcher@wisense.dev"
    bootstrap_admin_password: str = "WiSenseResearch2026!"
    bootstrap_admin_name: str = "Dr. Alex Rivera"

    model_config = SettingsConfigDict(
        env_file=str(ROOT_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def resolved_database_url(self) -> str:
        url = self.database_url.strip()
        if url.startswith("postgres://"):
            return "postgresql+psycopg://" + url[len("postgres://") :]
        if url.startswith("postgresql://") and "+psycopg" not in url:
            return "postgresql+psycopg://" + url[len("postgresql://") :]
        if url.startswith("sqlite:///./"):
            rel = url[len("sqlite:///./") :]
            return f"sqlite:///{(ROOT_DIR / rel).as_posix()}"
        return url

    @property
    def storage_path(self) -> Path:
        p = Path(self.storage_dir)
        if not p.is_absolute():
            p = (ROOT_DIR / p).resolve()
        for sub in ("datasets", "models", "reports", "samples"):
            (p / sub).mkdir(parents=True, exist_ok=True)
        return p

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


settings = Settings()
