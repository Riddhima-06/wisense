from pathlib import Path
import numpy as np

from ml.data_loader.sample_generator import generate_ut_har_demo_npz
from ml.feature_extraction import FEATURE_NAMES, extract_feature_matrix
from ml.inference import load_trained_model
from ml.preprocessing import (
    CSINormalizer,
    apply_filter,
    compute_signal_stats,
    handle_outliers,
    sanitize_phase,
    segment_signal,
)
from ml.training import train_and_evaluate


def test_signal_preprocessing_and_leak_free_normalization():
    rng = np.random.default_rng(7)
    raw = rng.normal(15.0, 2.0, size=(64, 12)).astype(np.float32)
    raw[10, 0] = 120.0  # impulse spike

    cleaned = handle_outliers(raw, method="iqr", threshold=3.0)
    assert cleaned[10, 0] < 50.0

    for ftype in ("moving_average", "median", "butterworth"):
        filtered = apply_filter(cleaned, filter_type=ftype)
        assert filtered.shape == raw.shape
        assert np.isfinite(filtered).all()

    phase = rng.uniform(-np.pi, np.pi, size=(64, 12)).astype(np.float32)
    sanitized = sanitize_phase(phase)
    assert sanitized.shape == phase.shape

    segs = segment_signal(cleaned, window_size=32, overlap_percent=50.0)
    assert segs.shape == (3, 32, 12)

    stats = compute_signal_stats(cleaned)
    assert stats.rms > 0
    assert stats.energy > 0
    assert 0.0 <= stats.spectral_entropy <= 1.01

    # Leak-free normalizer fit on train only
    train = rng.normal(10.0, 2.0, size=(20, 32, 8)).astype(np.float32)
    test = rng.normal(50.0, 2.0, size=(5, 32, 8)).astype(np.float32)
    norm = CSINormalizer(method="zscore").fit(train)
    t_train = norm.transform(train)
    t_test = norm.transform(test)
    assert abs(float(t_train.mean())) < 0.1
    assert float(t_test.mean()) > 10.0  # proves test stats were NOT leaked into scaler


def test_feature_extraction_and_ml_training_traditional_and_deep(tmp_path: Path):
    ds_path = generate_ut_har_demo_npz(
        tmp_path / "ut_har_ml.npz",
        samples_per_class=10,
        window_length=32,
        num_subcarriers=15,
        seed=123,
    )
    with np.load(ds_path, allow_pickle=False) as d:
        feats, names = extract_feature_matrix(d["amplitude"])
    assert feats.shape == (70, len(FEATURE_NAMES))
    assert names == FEATURE_NAMES

    # 1. Traditional ML: Random Forest (includes SHAP TreeExplainer)
    rf_out = train_and_evaluate(
        dataset_path=ds_path,
        adapter_type="ut_har",
        architecture="random_forest",
        output_path=tmp_path / "rf.joblib",
        hyperparameters={"n_estimators": 40},
        test_size=0.25,
        random_seed=42,
    )
    assert rf_out.model_file_path.exists()
    assert rf_out.split_strategy == "subject_independent"
    assert rf_out.metrics["accuracy"] > 0.7
    assert rf_out.explainability["available"] is True
    assert len(rf_out.explainability["features"]) > 0

    # 2. Deep Learning: PyTorch 1D CNN
    cnn_out = train_and_evaluate(
        dataset_path=ds_path,
        adapter_type="ut_har",
        architecture="cnn_1d",
        output_path=tmp_path / "cnn.joblib",
        hyperparameters={"epochs": 6, "batch_size": 16, "hidden_channels": 16},
        test_size=0.25,
        random_seed=42,
    )
    assert cnn_out.model_file_path.exists()
    assert cnn_out.training_history is not None
    assert len(cnn_out.training_history) == 6
    assert 0.0 <= cnn_out.metrics["accuracy"] <= 1.0

    # 3. Model loading, inference, unknown gating & anomaly scoring
    loaded = load_trained_model(rf_out.model_file_path)
    with np.load(ds_path, allow_pickle=False) as d:
        normal_win = d["amplitude"][0]
    res = loaded.predict_window(normal_win, confidence_threshold=0.5, anomaly_threshold=-0.5)
    assert res["predicted_activity"] in loaded.classes
    assert abs(sum(res["class_probabilities"].values()) - 1.0) < 0.02

    # Extreme confidence gate forces Unknown Activity
    res_unk = loaded.predict_window(normal_win, confidence_threshold=0.99999)
    if res_unk["confidence"] < 0.99999:
        assert res_unk["is_unknown"] is True
        assert res_unk["predicted_activity"] == "Unknown Activity"

    # Extreme out-of-distribution signal triggers IsolationForest anomaly flag
    ood_win = np.full_like(normal_win, 999.0)
    res_ood = loaded.predict_window(ood_win, confidence_threshold=0.1, anomaly_threshold=0.05)
    assert res_ood["is_anomaly"] is True
