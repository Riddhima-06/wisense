"""Leak-free ML training pipeline for WiSense CSI Activity Recognition.

Key guarantees:
  1. Train/test split occurs BEFORE fitting any scaler, normalizer, feature scaler,
     or anomaly detector.
  2. When subject_ids are present and support hold-out, uses subject-independent
     GroupShuffleSplit; otherwise falls back to StratifiedShuffleSplit with an
     explicit methodological notice.
  3. Produces portable Joblib bundles containing preprocessing metadata, fitted
     CSINormalizer, fitted CSIAnomalyDetector, trained model weights/pipeline,
     classes, metrics, and explainability artifacts.
"""

import time
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Callable, Optional

import joblib
import numpy as np
from sklearn.model_selection import GroupShuffleSplit, StratifiedShuffleSplit, train_test_split
from sklearn.preprocessing import LabelEncoder

from ml.anomaly_detection import CSIAnomalyDetector
from ml.data_loader import load_csi_dataset
from ml.evaluation import compute_explainability, evaluate_predictions
from ml.feature_extraction import extract_feature_matrix
from ml.models import (
    DEEP_ARCHITECTURES,
    TRADITIONAL_ARCHITECTURES,
    build_traditional_model,
    predict_pytorch_proba,
    train_pytorch_model,
)
from ml.preprocessing import CSINormalizer, preprocess_batch


@dataclass
class TrainingOutcome:
    model_file_path: Path
    model_size_bytes: int
    metrics: dict[str, Any]
    training_history: Optional[list[dict[str, float]]]
    explainability: dict[str, Any]
    classes: list[str]
    split_strategy: str


def _split_dataset(
    n_samples: int,
    y_encoded: np.ndarray,
    subject_ids: Optional[np.ndarray],
    test_size: float,
    random_seed: int,
) -> tuple[np.ndarray, np.ndarray, str]:
    """Perform leak-free train/test split preferring subject-independent grouping."""
    idx = np.arange(n_samples)
    if subject_ids is not None and len(np.unique(subject_ids)) >= 3:
        gss = GroupShuffleSplit(n_splits=1, test_size=test_size, random_state=random_seed)
        tr_idx, te_idx = next(gss.split(idx, y_encoded, groups=subject_ids))
        if len(np.unique(y_encoded[tr_idx])) >= 2 and len(np.unique(y_encoded[te_idx])) >= 2:
            return tr_idx, te_idx, "subject_independent"

    # Stratified split when each class has at least 2 samples
    _, counts = np.unique(y_encoded, return_counts=True)
    if int(np.min(counts)) >= 2 and int(round(n_samples * test_size)) >= len(counts):
        sss = StratifiedShuffleSplit(n_splits=1, test_size=test_size, random_state=random_seed)
        tr_idx, te_idx = next(sss.split(idx, y_encoded))
        return tr_idx, te_idx, "stratified_random"

    tr_idx, te_idx = train_test_split(idx, test_size=test_size, random_state=random_seed)
    return tr_idx, te_idx, "random"


def train_and_evaluate(
    dataset_path: Path,
    adapter_type: str,
    architecture: str,
    output_path: Path,
    hyperparameters: Optional[dict[str, Any]] = None,
    preprocessing_config: Optional[dict[str, Any]] = None,
    test_size: float = 0.2,
    random_seed: int = 42,
    progress_cb: Optional[Callable[[float, str], None]] = None,
) -> TrainingOutcome:
    hp = hyperparameters or {}
    prep_cfg = preprocessing_config or {
        "filter_type": "butterworth",
        "filter_params": {"cutoff_hz": 10.0, "sampling_rate_hz": 100.0, "order": 4},
        "outlier_method": "iqr",
        "outlier_threshold": 3.0,
        "normalization": "zscore",
    }

    def report(pct: float, msg: str):
        if progress_cb:
            progress_cb(pct, msg)

    report(5.0, f"Loading CSI dataset via '{adapter_type}' adapter...")
    csi = load_csi_dataset(dataset_path, adapter_type=adapter_type)

    # Filter out unlabeled rows
    valid_mask = csi.labels != "unlabeled"
    if int(np.sum(valid_mask)) < 6:
        raise ValueError(
            "Dataset requires at least 6 labeled CSI windows across >= 2 activity classes to train."
        )
    amp = csi.amplitude[valid_mask]
    labels = csi.labels[valid_mask]
    subj_ids = csi.subject_ids[valid_mask] if csi.subject_ids is not None else None

    le = LabelEncoder()
    y_enc = le.fit_transform(labels)
    classes = [str(c) for c in le.classes_.tolist()]
    if len(classes) < 2:
        raise ValueError(f"Training requires at least 2 distinct activity classes; found {classes}.")

    report(12.0, f"Splitting {len(amp)} samples (test_size={test_size}, seed={random_seed})...")
    tr_idx, te_idx, split_strategy = _split_dataset(
        len(amp), y_enc, subj_ids, test_size=test_size, random_seed=random_seed
    )
    report(15.0, f"Split strategy: {split_strategy} (train={len(tr_idx)}, test={len(te_idx)}).")

    # Stateless per-window denoising applied independently per sample
    report(18.0, "Applying per-window CSI denoising and outlier handling...")
    x_train_raw = preprocess_batch(amp[tr_idx], prep_cfg)
    x_test_raw = preprocess_batch(amp[te_idx], prep_cfg)
    y_train = y_enc[tr_idx]
    y_test = y_enc[te_idx]

    # Fit normalizer ONLY on training fold (zero data leakage)
    norm_method = str(prep_cfg.get("normalization", "zscore"))
    normalizer = CSINormalizer(method=norm_method)
    x_train = normalizer.fit_transform(x_train_raw)
    x_test = normalizer.transform(x_test_raw)

    # Extract CSI features for anomaly detector (and traditional classifiers)
    report(22.0, "Extracting time/frequency/subcarrier CSI features...")
    f_train, feature_names = extract_feature_matrix(x_train)
    f_test, _ = extract_feature_matrix(x_test)

    # Fit unsupervised anomaly detector ONLY on training features
    anomaly_detector = CSIAnomalyDetector(
        contamination=float(hp.get("anomaly_contamination", 0.05)),
        random_seed=random_seed,
    )
    anomaly_detector.fit(f_train)

    training_history: Optional[list[dict[str, float]]] = None
    model_kwargs: Optional[dict[str, Any]] = None
    model_payload: Any = None

    if architecture in TRADITIONAL_ARCHITECTURES:
        report(40.0, f"Training {architecture.upper()} on {len(f_train)} feature vectors...")
        clf = build_traditional_model(architecture, hp, random_seed=random_seed)
        clf.fit(f_train, y_train)
        report(78.0, "Evaluating classifier on held-out test set...")

        # Benchmark real inference latency
        t0 = time.perf_counter()
        y_proba = clf.predict_proba(f_test)
        elapsed_ms = ((time.perf_counter() - t0) * 1000.0) / max(1, len(f_test))
        y_pred = np.argmax(y_proba, axis=1)

        explainability = compute_explainability(
            architecture=architecture,
            model_obj=clf,
            x_test=f_test,
            y_test=y_test,
            feature_names=feature_names,
            random_seed=random_seed,
        )
        model_payload = clf
    elif architecture in DEEP_ARCHITECTURES:
        report(25.0, f"Starting PyTorch {architecture.upper()} training on CPU...")
        net, model_kwargs, training_history = train_pytorch_model(
            architecture=architecture,
            x_train=x_train,
            y_train=y_train,
            num_classes=len(classes),
            hyperparameters=hp,
            random_seed=random_seed,
            progress_cb=progress_cb,
        )
        report(88.0, "Evaluating PyTorch model on held-out test set...")
        t0 = time.perf_counter()
        y_proba = predict_pytorch_proba(net, x_test)
        elapsed_ms = ((time.perf_counter() - t0) * 1000.0) / max(1, len(x_test))
        y_pred = np.argmax(y_proba, axis=1)

        explainability = compute_explainability(
            architecture=architecture,
            model_obj=net,
            x_test=x_test,
            y_test=y_test,
            feature_names=feature_names,
            random_seed=random_seed,
        )
        # Store state_dict for portable serialization
        model_payload = {k: v.cpu() for k, v in net.state_dict().items()}
    else:
        raise ValueError(f"Unsupported architecture: {architecture}")

    metrics = evaluate_predictions(
        y_true=y_test,
        y_pred=y_pred,
        y_proba=y_proba,
        classes=classes,
        inference_latency_ms=elapsed_ms,
        split_strategy=split_strategy,
        train_samples=len(tr_idx),
        test_samples=len(te_idx),
    )

    report(94.0, "Saving trained model artifact and anomaly detector...")
    output_path.parent.mkdir(parents=True, exist_ok=True)
    bundle = {
        "architecture": architecture,
        "category": "traditional" if architecture in TRADITIONAL_ARCHITECTURES else "deep_learning",
        "classes": classes,
        "feature_names": feature_names,
        "preprocessing_config": prep_cfg,
        "normalizer": normalizer,
        "anomaly_detector": anomaly_detector,
        "model_payload": model_payload,
        "model_kwargs": model_kwargs,
        "expected_subcarriers": int(x_train.shape[2]),
        "expected_window_length": int(x_train.shape[1]),
        "explainability": explainability,
        "metrics": metrics,
        "split_strategy": split_strategy,
    }
    joblib.dump(bundle, output_path)
    size_bytes = output_path.stat().st_size

    report(
        100.0,
        f"Training finished — Accuracy={metrics['accuracy']:.3f}, Macro-F1={metrics['f1_macro']:.3f}, Latency={metrics['inference_latency_ms']:.2f}ms/sample.",
    )
    return TrainingOutcome(
        model_file_path=output_path,
        model_size_bytes=size_bytes,
        metrics=metrics,
        training_history=training_history,
        explainability=explainability,
        classes=classes,
        split_strategy=split_strategy,
    )
