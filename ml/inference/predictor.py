"""Inference engine for trained WiSense CSI models with confidence gating & anomaly scoring."""

from pathlib import Path
from typing import Any

import joblib
import numpy as np

from ml.feature_extraction import extract_window_features
from ml.models import DEEP_ARCHITECTURES, build_deep_model, predict_pytorch_proba
from ml.preprocessing import preprocess_window


def _align_window_shape(window: np.ndarray, expected_subcarriers: int) -> np.ndarray:
    w = np.asarray(window, dtype=np.float32)
    if w.ndim == 1:
        w = w[np.newaxis, :]
    if w.ndim != 2:
        raise ValueError(f"Expected 2D CSI window (T, S), got shape {w.shape}")
    s = w.shape[1]
    if s == expected_subcarriers:
        return w
    if s > expected_subcarriers:
        return w[:, :expected_subcarriers]
    pad = np.repeat(w[:, -1:], expected_subcarriers - s, axis=1)
    return np.concatenate([w, pad], axis=1)


class LoadedCSIModel:
    """In-memory handle for a serialized WiSense model bundle."""

    def __init__(self, bundle_path: Path):
        if not bundle_path.exists():
            raise FileNotFoundError(f"Model artifact not found at {bundle_path}")
        self.bundle: dict[str, Any] = joblib.load(bundle_path)
        self.architecture: str = self.bundle["architecture"]
        self.category: str = self.bundle["category"]
        self.classes: list[str] = self.bundle["classes"]
        self.feature_names: list[str] = self.bundle["feature_names"]
        self.preprocessing_config: dict[str, Any] = self.bundle["preprocessing_config"]
        self.normalizer = self.bundle["normalizer"]
        self.anomaly_detector = self.bundle["anomaly_detector"]
        self.expected_subcarriers: int = int(self.bundle["expected_subcarriers"])
        self.explainability: dict[str, Any] = self.bundle.get("explainability", {})

        if self.architecture in DEEP_ARCHITECTURES:
            net, _ = build_deep_model(
                architecture=self.architecture,
                num_subcarriers=self.bundle["model_kwargs"]["num_subcarriers"],
                num_classes=self.bundle["model_kwargs"]["num_classes"],
                hyperparameters=self.bundle["model_kwargs"],
            )
            net.load_state_dict(self.bundle["model_payload"])
            net.eval()
            self.model = net
        else:
            self.model = self.bundle["model_payload"]

    def predict_window(
        self,
        raw_window: np.ndarray,
        confidence_threshold: float = 0.6,
        anomaly_threshold: float = 0.0,
    ) -> dict[str, Any]:
        aligned = _align_window_shape(raw_window, self.expected_subcarriers)
        cfg = self.preprocessing_config or {}
        cleaned = preprocess_window(
            aligned,
            filter_type=cfg.get("filter_type", "none"),
            filter_params=cfg.get("filter_params", {}),
            outlier_method=cfg.get("outlier_method", "none"),
            outlier_threshold=float(cfg.get("outlier_threshold", 3.0)),
        )
        normed = self.normalizer.transform(cleaned)

        # Feature vector (always computed for unsupervised anomaly detector + traditional ML)
        feat_dict = extract_window_features(normed)
        feat_vec = np.array([feat_dict[k] for k in self.feature_names], dtype=np.float32)
        feat_vec = np.nan_to_num(feat_vec, nan=0.0, posinf=0.0, neginf=0.0)

        if self.architecture in DEEP_ARCHITECTURES:
            probs = predict_pytorch_proba(self.model, normed[np.newaxis, :, :])[0]
        else:
            probs = self.model.predict_proba(feat_vec.reshape(1, -1))[0]

        probs = np.asarray(probs, dtype=np.float64)
        top_idx = int(np.argmax(probs))
        raw_top = self.classes[top_idx]
        confidence = float(probs[top_idx])
        is_unknown = confidence < float(confidence_threshold)
        predicted_activity = "Unknown Activity" if is_unknown else raw_top

        anom = self.anomaly_detector.score_one(feat_vec, threshold=anomaly_threshold)
        class_probs = {
            self.classes[i]: round(float(probs[i]), 5) for i in range(len(self.classes))
        }

        return {
            "predicted_activity": predicted_activity,
            "raw_top_activity": raw_top,
            "confidence": round(confidence, 5),
            "confidence_threshold": float(confidence_threshold),
            "is_unknown": is_unknown,
            "anomaly_score": anom.anomaly_score,
            "is_anomaly": anom.is_anomaly,
            "anomaly_explanation": anom.explanation,
            "class_probabilities": class_probs,
        }


_MODEL_CACHE: dict[str, LoadedCSIModel] = {}


def load_trained_model(bundle_path: Path) -> LoadedCSIModel:
    key = str(bundle_path.resolve())
    cached = _MODEL_CACHE.get(key)
    if cached is not None:
        return cached
    loaded = LoadedCSIModel(bundle_path)
    _MODEL_CACHE[key] = loaded
    return loaded


def clear_model_cache(bundle_path: Path | None = None) -> None:
    if bundle_path is None:
        _MODEL_CACHE.clear()
    else:
        _MODEL_CACHE.pop(str(bundle_path.resolve()), None)
