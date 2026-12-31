from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Optional

import numpy as np


ALLOWED_EXTENSIONS = {".csv", ".npz", ".npy"}


@dataclass
class CSIDatasetData:
    """Normalized internal representation of a CSI dataset.

    Attributes:
        amplitude: float32 array of shape (N, T, S) where N=samples/windows,
                   T=time steps per window, S=subcarriers.
        phase: Optional float32 array of shape (N, T, S).
        labels: 1D string array of length N with activity class names.
        subject_ids: Optional 1D string array of length N for subject-independent splits.
        adapter_type: Identifier of the adapter that parsed this dataset.
        validation_report: Detailed schema/missing-value/quality report.
    """

    amplitude: np.ndarray
    labels: np.ndarray
    phase: Optional[np.ndarray] = None
    subject_ids: Optional[np.ndarray] = None
    adapter_type: str = "ut_har"
    validation_report: dict[str, Any] = field(default_factory=dict)

    @property
    def sample_count(self) -> int:
        return int(self.amplitude.shape[0])

    @property
    def window_length(self) -> int:
        return int(self.amplitude.shape[1])

    @property
    def num_subcarriers(self) -> int:
        return int(self.amplitude.shape[2])

    @property
    def activities(self) -> list[str]:
        return sorted(set(str(x) for x in self.labels.tolist()))

    @property
    def dimensions(self) -> list[int]:
        return [int(d) for d in self.amplitude.shape]


class DatasetAdapter(ABC):
    """Abstract dataset adapter interface for extensible CSI schemas."""

    adapter_id: str = ""
    display_name: str = ""
    supported_extensions: set[str] = ALLOWED_EXTENSIONS
    expected_schema: str = ""
    status: str = "ready"

    @abstractmethod
    def load(self, file_path: Path) -> CSIDatasetData:
        """Load and validate a CSI dataset file into CSIDatasetData."""
        raise NotImplementedError

    def info(self) -> dict[str, Any]:
        return {
            "adapter_id": self.adapter_id,
            "display_name": self.display_name,
            "supported_extensions": sorted(self.supported_extensions),
            "expected_schema": self.expected_schema,
            "status": self.status,
        }


def build_validation_report(
    amplitude: np.ndarray,
    labels: np.ndarray,
    phase: Optional[np.ndarray],
    subject_ids: Optional[np.ndarray],
    notes: Optional[list[str]] = None,
) -> dict[str, Any]:
    nan_amp = int(np.isnan(amplitude).sum())
    inf_amp = int(np.isinf(amplitude).sum())
    nan_phase = int(np.isnan(phase).sum()) if phase is not None else 0
    finite_amp = amplitude[np.isfinite(amplitude)]
    unique_labels, counts = np.unique(labels, return_counts=True)
    class_balance = {str(k): int(v) for k, v in zip(unique_labels, counts)}
    min_class_count = int(min(counts)) if len(counts) else 0

    warnings: list[str] = list(notes or [])
    if nan_amp > 0 or inf_amp > 0:
        warnings.append(
            f"Detected {nan_amp} NaN and {inf_amp} Inf values in amplitude tensor; "
            "interpolation/imputation will be applied strictly on training folds."
        )
    if min_class_count < 4:
        warnings.append(
            f"Smallest activity class has only {min_class_count} sample(s); "
            "stratified evaluation may be unreliable."
        )
    if subject_ids is None:
        warnings.append(
            "No subject_id column/array found. Evaluations will use stratified random splits "
            "(which do NOT prove cross-subject generalisation)."
        )

    return {
        "valid": True,
        "shape": [int(d) for d in amplitude.shape],
        "missing_values": nan_amp + nan_phase,
        "infinite_values": inf_amp,
        "has_phase": phase is not None,
        "has_subject_ids": subject_ids is not None,
        "unique_subjects": sorted(set(str(s) for s in subject_ids.tolist())) if subject_ids is not None else [],
        "class_distribution": class_balance,
        "amplitude_min": float(np.min(finite_amp)) if finite_amp.size else 0.0,
        "amplitude_max": float(np.max(finite_amp)) if finite_amp.size else 0.0,
        "amplitude_mean": float(np.mean(finite_amp)) if finite_amp.size else 0.0,
        "amplitude_std": float(np.std(finite_amp)) if finite_amp.size else 0.0,
        "warnings": warnings,
    }
