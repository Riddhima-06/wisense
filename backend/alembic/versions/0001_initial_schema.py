"""Initial WiSense database schema (8 core tables)

Revision ID: 0001_initial
Revises:
Create Date: 2026-12-31 20:30:00
"""
from alembic import op
import sqlalchemy as sa

revision = "0001_initial"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "users",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("email", sa.String(255), nullable=False, unique=True),
        sa.Column("full_name", sa.String(160), nullable=False),
        sa.Column("password_hash", sa.String(255), nullable=False),
        sa.Column("role", sa.String(32), nullable=False, server_default="researcher"),
        sa.Column("preferences", sa.JSON(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_users_email", "users", ["email"], unique=True)

    op.create_table(
        "datasets",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("name", sa.String(180), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("adapter_type", sa.String(64), nullable=False, server_default="ut_har"),
        sa.Column("file_format", sa.String(16), nullable=False),
        sa.Column("file_path", sa.String(512), nullable=False),
        sa.Column("file_size_bytes", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("sample_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("num_subcarriers", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("window_length", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("has_phase", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("has_subject_ids", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("is_demo_sample", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("activities", sa.JSON(), nullable=False),
        sa.Column("dimensions", sa.JSON(), nullable=False),
        sa.Column("status", sa.String(32), nullable=False, server_default="validated"),
        sa.Column("validation_report", sa.JSON(), nullable=False),
        sa.Column("uploaded_by_id", sa.String(36), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_datasets_name", "datasets", ["name"])
    op.create_index("ix_datasets_created_at", "datasets", ["created_at"])

    op.create_table(
        "preprocessing_configs",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("name", sa.String(160), nullable=False),
        sa.Column("dataset_id", sa.String(36), sa.ForeignKey("datasets.id", ondelete="SET NULL"), nullable=True),
        sa.Column("filter_type", sa.String(32), nullable=False, server_default="butterworth"),
        sa.Column("filter_params", sa.JSON(), nullable=False),
        sa.Column("outlier_method", sa.String(32), nullable=False, server_default="iqr"),
        sa.Column("outlier_threshold", sa.Float(), nullable=False, server_default="3.0"),
        sa.Column("normalization", sa.String(32), nullable=False, server_default="zscore"),
        sa.Column("window_size", sa.Integer(), nullable=False, server_default="64"),
        sa.Column("overlap_percent", sa.Float(), nullable=False, server_default="50.0"),
        sa.Column("extract_phase", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("last_summary", sa.JSON(), nullable=False),
        sa.Column("created_by_id", sa.String(36), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )

    op.create_table(
        "models",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("name", sa.String(180), nullable=False),
        sa.Column("version", sa.String(32), nullable=False, server_default="1.0.0"),
        sa.Column("architecture", sa.String(32), nullable=False),
        sa.Column("category", sa.String(32), nullable=False),
        sa.Column("dataset_id", sa.String(36), sa.ForeignKey("datasets.id", ondelete="CASCADE"), nullable=False),
        sa.Column("status", sa.String(32), nullable=False, server_default="queued"),
        sa.Column("progress", sa.Float(), nullable=False, server_default="0.0"),
        sa.Column("hyperparameters", sa.JSON(), nullable=False),
        sa.Column("preprocessing_config", sa.JSON(), nullable=False),
        sa.Column("metrics", sa.JSON(), nullable=True),
        sa.Column("training_history", sa.JSON(), nullable=True),
        sa.Column("training_logs", sa.JSON(), nullable=False),
        sa.Column("model_file_path", sa.String(512), nullable=True),
        sa.Column("model_size_bytes", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("split_strategy", sa.String(64), nullable=False, server_default="pending"),
        sa.Column("classes", sa.JSON(), nullable=False),
        sa.Column("error_message", sa.Text(), nullable=True),
        sa.Column("created_by_id", sa.String(36), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.create_index("ix_models_dataset_id", "models", ["dataset_id"])
    op.create_index("ix_models_status", "models", ["status"])

    op.create_table(
        "experiments",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("name", sa.String(180), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("dataset_id", sa.String(36), sa.ForeignKey("datasets.id", ondelete="CASCADE"), nullable=False),
        sa.Column("model_id", sa.String(36), sa.ForeignKey("models.id", ondelete="SET NULL"), nullable=True),
        sa.Column("model_architecture", sa.String(32), nullable=False),
        sa.Column("preprocessing_config_id", sa.String(36), sa.ForeignKey("preprocessing_configs.id", ondelete="SET NULL"), nullable=True),
        sa.Column("preprocessing_config", sa.JSON(), nullable=False),
        sa.Column("hyperparameters", sa.JSON(), nullable=False),
        sa.Column("random_seed", sa.Integer(), nullable=False, server_default="42"),
        sa.Column("test_size", sa.Float(), nullable=False, server_default="0.2"),
        sa.Column("status", sa.String(32), nullable=False, server_default="created"),
        sa.Column("metrics", sa.JSON(), nullable=True),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("created_by_id", sa.String(36), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.create_index("ix_experiments_dataset_id", "experiments", ["dataset_id"])

    op.create_table(
        "predictions",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("model_id", sa.String(36), sa.ForeignKey("models.id", ondelete="CASCADE"), nullable=False),
        sa.Column("dataset_id", sa.String(36), sa.ForeignKey("datasets.id", ondelete="SET NULL"), nullable=True),
        sa.Column("predicted_activity", sa.String(80), nullable=False),
        sa.Column("raw_top_activity", sa.String(80), nullable=False),
        sa.Column("confidence", sa.Float(), nullable=False),
        sa.Column("confidence_threshold", sa.Float(), nullable=False, server_default="0.6"),
        sa.Column("is_unknown", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("anomaly_score", sa.Float(), nullable=True),
        sa.Column("is_anomaly", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("anomaly_explanation", sa.Text(), nullable=True),
        sa.Column("class_probabilities", sa.JSON(), nullable=False),
        sa.Column("source_mode", sa.String(32), nullable=False, server_default="manual_inference"),
        sa.Column("signal_preview", sa.JSON(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_predictions_created_activity", "predictions", ["created_at", "predicted_activity"])

    op.create_table(
        "events",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("event_type", sa.String(64), nullable=False),
        sa.Column("severity", sa.String(16), nullable=False, server_default="info"),
        sa.Column("title", sa.String(200), nullable=False),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("is_experimental", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("acknowledged", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("acknowledged_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("acknowledged_by_id", sa.String(36), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("metadata_json", sa.JSON(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_events_severity_ack", "events", ["severity", "acknowledged"])

    op.create_table(
        "devices",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("name", sa.String(160), nullable=False),
        sa.Column("device_identifier", sa.String(120), nullable=False, unique=True),
        sa.Column("device_type", sa.String(64), nullable=False, server_default="esp32_csi"),
        sa.Column("transport", sa.String(32), nullable=False, server_default="usb_serial"),
        sa.Column("status", sa.String(32), nullable=False, server_default="disconnected"),
        sa.Column("config", sa.JSON(), nullable=False),
        sa.Column("packet_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("last_packet_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )


def downgrade() -> None:
    op.drop_table("devices")
    op.drop_table("events")
    op.drop_table("predictions")
    op.drop_table("experiments")
    op.drop_table("models")
    op.drop_table("preprocessing_configs")
    op.drop_table("datasets")
    op.drop_table("users")
