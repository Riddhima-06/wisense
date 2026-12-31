import uuid
from datetime import datetime, timezone

from sqlalchemy import (
    Boolean,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    JSON,
    String,
    Text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def new_uuid() -> str:
    return str(uuid.uuid4())


class User(Base):
    __tablename__ = "users"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    email: Mapped[str] = mapped_column(String(255), unique=True, nullable=False, index=True)
    full_name: Mapped[str] = mapped_column(String(160), nullable=False)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    role: Mapped[str] = mapped_column(String(32), default="researcher", nullable=False)
    preferences: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)


class Dataset(Base):
    __tablename__ = "datasets"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    name: Mapped[str] = mapped_column(String(180), nullable=False, index=True)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    adapter_type: Mapped[str] = mapped_column(String(64), default="ut_har", nullable=False)
    file_format: Mapped[str] = mapped_column(String(16), nullable=False)
    file_path: Mapped[str] = mapped_column(String(512), nullable=False)
    file_size_bytes: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    sample_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    num_subcarriers: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    window_length: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    has_phase: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    has_subject_ids: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    is_demo_sample: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    activities: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    dimensions: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    status: Mapped[str] = mapped_column(String(32), default="validated", nullable=False)
    validation_report: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
    uploaded_by_id: Mapped[str | None] = mapped_column(String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False, index=True)

    models = relationship("MLModel", back_populates="dataset", cascade="all, delete-orphan")
    experiments = relationship("Experiment", back_populates="dataset", cascade="all, delete-orphan")


class PreprocessingConfig(Base):
    __tablename__ = "preprocessing_configs"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    dataset_id: Mapped[str | None] = mapped_column(String(36), ForeignKey("datasets.id", ondelete="SET NULL"), nullable=True, index=True)
    filter_type: Mapped[str] = mapped_column(String(32), default="butterworth", nullable=False)
    filter_params: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
    outlier_method: Mapped[str] = mapped_column(String(32), default="iqr", nullable=False)
    outlier_threshold: Mapped[float] = mapped_column(Float, default=3.0, nullable=False)
    normalization: Mapped[str] = mapped_column(String(32), default="zscore", nullable=False)
    window_size: Mapped[int] = mapped_column(Integer, default=64, nullable=False)
    overlap_percent: Mapped[float] = mapped_column(Float, default=50.0, nullable=False)
    extract_phase: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    last_summary: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
    created_by_id: Mapped[str | None] = mapped_column(String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)


class MLModel(Base):
    __tablename__ = "models"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    name: Mapped[str] = mapped_column(String(180), nullable=False, index=True)
    version: Mapped[str] = mapped_column(String(32), default="1.0.0", nullable=False)
    architecture: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    category: Mapped[str] = mapped_column(String(32), nullable=False)
    dataset_id: Mapped[str] = mapped_column(String(36), ForeignKey("datasets.id", ondelete="CASCADE"), nullable=False, index=True)
    status: Mapped[str] = mapped_column(String(32), default="queued", nullable=False, index=True)
    progress: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    hyperparameters: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
    preprocessing_config: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
    metrics: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    training_history: Mapped[list | None] = mapped_column(JSON, nullable=True)
    training_logs: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    model_file_path: Mapped[str | None] = mapped_column(String(512), nullable=True)
    model_size_bytes: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    split_strategy: Mapped[str] = mapped_column(String(64), default="pending", nullable=False)
    classes: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    error_message: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_by_id: Mapped[str | None] = mapped_column(String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False, index=True)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    dataset = relationship("Dataset", back_populates="models")
    predictions = relationship("Prediction", back_populates="model", cascade="all, delete-orphan")


class Experiment(Base):
    __tablename__ = "experiments"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    name: Mapped[str] = mapped_column(String(180), nullable=False, index=True)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    dataset_id: Mapped[str] = mapped_column(String(36), ForeignKey("datasets.id", ondelete="CASCADE"), nullable=False, index=True)
    model_id: Mapped[str | None] = mapped_column(String(36), ForeignKey("models.id", ondelete="SET NULL"), nullable=True, index=True)
    model_architecture: Mapped[str] = mapped_column(String(32), nullable=False)
    preprocessing_config_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("preprocessing_configs.id", ondelete="SET NULL"), nullable=True
    )
    preprocessing_config: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
    hyperparameters: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
    random_seed: Mapped[int] = mapped_column(Integer, default=42, nullable=False)
    test_size: Mapped[float] = mapped_column(Float, default=0.2, nullable=False)
    status: Mapped[str] = mapped_column(String(32), default="created", nullable=False, index=True)
    metrics: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_by_id: Mapped[str | None] = mapped_column(String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False, index=True)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    dataset = relationship("Dataset", back_populates="experiments")
    model = relationship("MLModel")


class Prediction(Base):
    __tablename__ = "predictions"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    model_id: Mapped[str] = mapped_column(String(36), ForeignKey("models.id", ondelete="CASCADE"), nullable=False, index=True)
    dataset_id: Mapped[str | None] = mapped_column(String(36), ForeignKey("datasets.id", ondelete="SET NULL"), nullable=True)
    predicted_activity: Mapped[str] = mapped_column(String(80), nullable=False, index=True)
    raw_top_activity: Mapped[str] = mapped_column(String(80), nullable=False)
    confidence: Mapped[float] = mapped_column(Float, nullable=False)
    confidence_threshold: Mapped[float] = mapped_column(Float, default=0.6, nullable=False)
    is_unknown: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    anomaly_score: Mapped[float | None] = mapped_column(Float, nullable=True)
    is_anomaly: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    anomaly_explanation: Mapped[str | None] = mapped_column(Text, nullable=True)
    class_probabilities: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
    source_mode: Mapped[str] = mapped_column(String(32), default="manual_inference", nullable=False)
    signal_preview: Mapped[list | None] = mapped_column(JSON, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False, index=True)

    model = relationship("MLModel", back_populates="predictions")


class Event(Base):
    __tablename__ = "events"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    event_type: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    severity: Mapped[str] = mapped_column(String(16), default="info", nullable=False, index=True)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    is_experimental: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    acknowledged: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False, index=True)
    acknowledged_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    acknowledged_by_id: Mapped[str | None] = mapped_column(String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    metadata_json: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False, index=True)


class Device(Base):
    __tablename__ = "devices"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    device_identifier: Mapped[str] = mapped_column(String(120), unique=True, nullable=False, index=True)
    device_type: Mapped[str] = mapped_column(String(64), default="esp32_csi", nullable=False)
    transport: Mapped[str] = mapped_column(String(32), default="usb_serial", nullable=False)
    status: Mapped[str] = mapped_column(String(32), default="disconnected", nullable=False)
    config: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
    packet_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    last_packet_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)


Index("ix_predictions_created_activity", Prediction.created_at, Prediction.predicted_activity)
Index("ix_events_severity_ack", Event.severity, Event.acknowledged)
