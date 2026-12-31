from datetime import datetime
from typing import Any, Literal, Optional
from pydantic import BaseModel, ConfigDict, EmailStr, Field


# --- Auth & Users ---
class UserRegister(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    full_name: str = Field(min_length=2, max_length=160)


class UserLogin(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class UserUpdate(BaseModel):
    full_name: Optional[str] = Field(default=None, min_length=2, max_length=160)
    preferences: Optional[dict[str, Any]] = None


class PasswordChange(BaseModel):
    current_password: str = Field(min_length=1)
    new_password: str = Field(min_length=8, max_length=128)


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    email: str
    full_name: str
    role: str
    preferences: dict[str, Any]
    created_at: datetime


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


# --- Datasets ---
class DatasetOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    name: str
    description: Optional[str]
    adapter_type: str
    file_format: str
    file_size_bytes: int
    sample_count: int
    num_subcarriers: int
    window_length: int
    has_phase: bool
    has_subject_ids: bool
    is_demo_sample: bool
    activities: list[str]
    dimensions: list[int]
    status: str
    validation_report: dict[str, Any]
    created_at: datetime


# --- Preprocessing ---
class PreprocessingRequest(BaseModel):
    name: str = Field(default="Custom Signal Pipeline", min_length=1, max_length=160)
    dataset_id: str
    sample_index: int = Field(default=0, ge=0)
    subcarrier_index: int = Field(default=0, ge=0)
    filter_type: Literal["none", "moving_average", "median", "butterworth"] = "butterworth"
    filter_params: dict[str, Any] = Field(default_factory=lambda: {"cutoff_hz": 10.0, "sampling_rate_hz": 100.0, "order": 4, "window_size": 5, "kernel_size": 5})
    outlier_method: Literal["none", "zscore", "iqr"] = "iqr"
    outlier_threshold: float = Field(default=3.0, gt=0.1, le=20.0)
    normalization: Literal["none", "zscore", "minmax", "robust"] = "zscore"
    window_size: int = Field(default=64, ge=8, le=512)
    overlap_percent: float = Field(default=50.0, ge=0.0, le=90.0)
    extract_phase: bool = True
    save_config: bool = True


class FeatureExtractionRequest(BaseModel):
    dataset_id: str
    sample_index: int = Field(default=0, ge=0)
    filter_type: Literal["none", "moving_average", "median", "butterworth"] = "butterworth"
    filter_params: dict[str, Any] = Field(default_factory=dict)
    outlier_method: Literal["none", "zscore", "iqr"] = "iqr"
    outlier_threshold: float = Field(default=3.0, gt=0.1)
    normalization: Literal["none", "zscore", "minmax", "robust"] = "zscore"


class PreprocessingConfigOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    name: str
    dataset_id: Optional[str]
    filter_type: str
    filter_params: dict[str, Any]
    outlier_method: str
    outlier_threshold: float
    normalization: str
    window_size: int
    overlap_percent: float
    extract_phase: bool
    last_summary: dict[str, Any]
    created_at: datetime


# --- ML Models ---
ModelArchitecture = Literal["svm", "random_forest", "knn", "cnn_1d", "lstm", "cnn_lstm"]


class ModelTrainRequest(BaseModel):
    name: str = Field(min_length=2, max_length=180)
    version: str = Field(default="1.0.0", max_length=32)
    dataset_id: str
    architecture: ModelArchitecture
    hyperparameters: dict[str, Any] = Field(default_factory=dict)
    preprocessing_config: dict[str, Any] = Field(default_factory=dict)
    test_size: float = Field(default=0.2, ge=0.1, le=0.5)
    random_seed: int = Field(default=42, ge=0, le=1_000_000)


class ModelOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    name: str
    version: str
    architecture: str
    category: str
    dataset_id: str
    dataset_name: Optional[str] = None
    status: str
    progress: float
    hyperparameters: dict[str, Any]
    preprocessing_config: dict[str, Any]
    metrics: Optional[dict[str, Any]]
    training_history: Optional[list[dict[str, Any]]]
    training_logs: list[str]
    model_size_bytes: int
    split_strategy: str
    classes: list[str]
    error_message: Optional[str]
    created_at: datetime
    completed_at: Optional[datetime]


class ModelPredictRequest(BaseModel):
    dataset_id: Optional[str] = None
    sample_index: Optional[int] = Field(default=None, ge=0)
    csi_window: Optional[list[list[float]]] = None  # shape [T, S]
    confidence_threshold: float = Field(default=0.6, ge=0.0, le=1.0)
    anomaly_threshold: float = Field(default=0.0, ge=-1.0, le=1.0)
    source_mode: str = Field(default="manual_inference")


class ActivityPredictRequest(ModelPredictRequest):
    model_id: str


class PredictionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    model_id: str
    model_name: Optional[str] = None
    dataset_id: Optional[str]
    predicted_activity: str
    raw_top_activity: str
    confidence: float
    confidence_threshold: float
    is_unknown: bool
    anomaly_score: Optional[float]
    is_anomaly: bool
    anomaly_explanation: Optional[str]
    class_probabilities: dict[str, float]
    source_mode: str
    signal_preview: Optional[list[dict[str, Any]]]
    created_at: datetime


# --- Experiments ---
class ExperimentCreate(BaseModel):
    name: str = Field(min_length=2, max_length=180)
    description: Optional[str] = None
    dataset_id: str
    model_architecture: ModelArchitecture
    preprocessing_config_id: Optional[str] = None
    preprocessing_config: dict[str, Any] = Field(default_factory=dict)
    hyperparameters: dict[str, Any] = Field(default_factory=dict)
    random_seed: int = Field(default=42, ge=0, le=1_000_000)
    test_size: float = Field(default=0.2, ge=0.1, le=0.5)
    notes: Optional[str] = None
    run_immediately: bool = True


class ExperimentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    name: str
    description: Optional[str]
    dataset_id: str
    dataset_name: Optional[str] = None
    model_id: Optional[str]
    model_architecture: str
    preprocessing_config_id: Optional[str]
    preprocessing_config: dict[str, Any]
    hyperparameters: dict[str, Any]
    random_seed: int
    test_size: float
    status: str
    metrics: Optional[dict[str, Any]]
    notes: Optional[str]
    created_at: datetime
    completed_at: Optional[datetime]


# --- Events ---
class EventOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    event_type: str
    severity: str
    title: str
    description: str
    is_experimental: bool
    acknowledged: bool
    acknowledged_at: Optional[datetime]
    metadata_json: dict[str, Any]
    created_at: datetime


# --- Devices ---
class DeviceCreate(BaseModel):
    name: str = Field(min_length=2, max_length=160)
    device_identifier: str = Field(min_length=2, max_length=120)
    device_type: Literal["esp32_csi", "esp32_s3_csi", "intel_5300", "nexmon_csi"] = "esp32_csi"
    transport: Literal["usb_serial", "wifi_socket", "websocket_bridge"] = "usb_serial"
    config: dict[str, Any] = Field(default_factory=dict)


class DeviceOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    name: str
    device_identifier: str
    device_type: str
    transport: str
    status: str
    config: dict[str, Any]
    packet_count: int
    last_packet_at: Optional[datetime]
    created_at: datetime
