"""CSI Time-, Frequency-, and Subcarrier-Domain Feature Extraction."""

from typing import Tuple

import numpy as np
from scipy.stats import kurtosis, skew

from ml.preprocessing.pipeline import compute_signal_stats


FEATURE_NAMES: list[str] = [
    "amp_mean",
    "amp_std",
    "amp_variance",
    "amp_rms",
    "amp_energy",
    "amp_spectral_entropy",
    "amp_min",
    "amp_max",
    "amp_ptp",
    "amp_iqr",
    "amp_skewness",
    "amp_kurtosis",
    "temporal_diff_mean_abs",
    "temporal_diff_std",
    "temporal_diff_max",
    "temporal_trend_slope",
    "first_half_mean",
    "second_half_mean",
    "half_mean_delta",
    "first_half_std",
    "second_half_std",
    "dominant_freq_ratio",
    "low_band_energy_ratio",
    "mid_band_energy_ratio",
    "high_band_energy_ratio",
    "subcarrier_mean_std",
    "subcarrier_corr_mean",
    "band0_mean",
    "band1_mean",
    "band2_mean",
    "band0_std",
    "band1_std",
    "band2_std",
    "zero_crossing_rate",
]


def extract_window_features(window: np.ndarray) -> dict[str, float]:
    """Extract a fixed-length, physically interpretable feature dictionary from a (T, S) CSI window."""
    w = np.nan_to_num(np.asarray(window, dtype=np.float64), nan=0.0, posinf=0.0, neginf=0.0)
    if w.ndim == 1:
        w = w[:, np.newaxis]
    t_len, n_sub = w.shape

    stats = compute_signal_stats(w)
    flat = w.reshape(-1)
    q1, q3 = float(np.percentile(flat, 25)), float(np.percentile(flat, 75))

    # Mean trace across subcarriers
    trace = np.mean(w, axis=1)
    t_diff = np.diff(trace) if t_len > 1 else np.array([0.0])
    half = max(1, t_len // 2)
    h1 = trace[:half]
    h2 = trace[half:] if t_len > 1 else trace

    # Linear slope across window
    if t_len > 1:
        t_axis = np.linspace(0.0, 1.0, t_len)
        slope = float(np.polyfit(t_axis, trace, 1)[0])
    else:
        slope = 0.0

    # Spectral bands
    centered = trace - np.mean(trace)
    fft_pow = np.abs(np.fft.rfft(centered)) ** 2
    total_pow = float(np.sum(fft_pow)) + 1e-12
    n_bins = len(fft_pow)
    if n_bins > 1:
        dom_idx = int(np.argmax(fft_pow[1:]) + 1)
        dom_freq_ratio = dom_idx / float(n_bins - 1)
        b1 = max(2, n_bins // 3)
        b2 = max(b1 + 1, (2 * n_bins) // 3)
        low_ratio = float(np.sum(fft_pow[1:b1]) / total_pow)
        mid_ratio = float(np.sum(fft_pow[b1:b2]) / total_pow)
        high_ratio = float(np.sum(fft_pow[b2:]) / total_pow)
    else:
        dom_freq_ratio = 0.0
        low_ratio = mid_ratio = high_ratio = 0.0

    # Zero-crossing rate on mean-centered trace
    if t_len > 1:
        signs = np.sign(centered)
        zcr = float(np.mean(signs[:-1] * signs[1:] < 0))
    else:
        zcr = 0.0

    # Subcarrier spatial/frequency dispersion & correlation
    sc_means = np.mean(w, axis=0)
    subcarrier_mean_std = float(np.std(sc_means))
    if n_sub >= 2 and t_len >= 3:
        sub_sample = w[:, :: max(1, n_sub // 10)]
        stds = np.std(sub_sample, axis=0)
        valid_cols = stds > 1e-8
        if int(np.sum(valid_cols)) >= 2:
            corr = np.corrcoef(sub_sample[:, valid_cols], rowvar=False)
            iu = np.triu_indices(corr.shape[0], k=1)
            subcarrier_corr_mean = float(np.nanmean(corr[iu]))
        else:
            subcarrier_corr_mean = 0.0
    else:
        subcarrier_corr_mean = 0.0

    # 3 OFDM subcarrier group bands (low/mid/high frequency subcarriers)
    splits = np.array_split(w, 3, axis=1)
    band_means = [float(np.mean(sp)) if sp.size else 0.0 for sp in splits]
    band_stds = [float(np.std(sp)) if sp.size else 0.0 for sp in splits]

    sk = float(skew(flat)) if flat.size > 2 and np.std(flat) > 1e-8 else 0.0
    ku = float(kurtosis(flat)) if flat.size > 3 and np.std(flat) > 1e-8 else 0.0

    return {
        "amp_mean": stats.mean,
        "amp_std": stats.std,
        "amp_variance": stats.variance,
        "amp_rms": stats.rms,
        "amp_energy": stats.energy,
        "amp_spectral_entropy": stats.spectral_entropy,
        "amp_min": float(np.min(flat)),
        "amp_max": float(np.max(flat)),
        "amp_ptp": float(np.max(flat) - np.min(flat)),
        "amp_iqr": float(q3 - q1),
        "amp_skewness": sk,
        "amp_kurtosis": ku,
        "temporal_diff_mean_abs": float(np.mean(np.abs(t_diff))),
        "temporal_diff_std": float(np.std(t_diff)),
        "temporal_diff_max": float(np.max(np.abs(t_diff))),
        "temporal_trend_slope": slope,
        "first_half_mean": float(np.mean(h1)),
        "second_half_mean": float(np.mean(h2)),
        "half_mean_delta": float(np.mean(h2) - np.mean(h1)),
        "first_half_std": float(np.std(h1)),
        "second_half_std": float(np.std(h2)),
        "dominant_freq_ratio": dom_freq_ratio,
        "low_band_energy_ratio": low_ratio,
        "mid_band_energy_ratio": mid_ratio,
        "high_band_energy_ratio": high_ratio,
        "subcarrier_mean_std": subcarrier_mean_std,
        "subcarrier_corr_mean": subcarrier_corr_mean,
        "band0_mean": band_means[0],
        "band1_mean": band_means[1],
        "band2_mean": band_means[2],
        "band0_std": band_stds[0],
        "band1_std": band_stds[1],
        "band2_std": band_stds[2],
        "zero_crossing_rate": zcr,
    }


def extract_feature_matrix(amplitude: np.ndarray) -> Tuple[np.ndarray, list[str]]:
    """Extract (N, F) float32 feature matrix from (N, T, S) CSI amplitude tensor."""
    n = amplitude.shape[0]
    mat = np.zeros((n, len(FEATURE_NAMES)), dtype=np.float32)
    for i in range(n):
        feats = extract_window_features(amplitude[i])
        mat[i] = [feats[k] for k in FEATURE_NAMES]
    mat = np.nan_to_num(mat, nan=0.0, posinf=0.0, neginf=0.0)
    return mat, list(FEATURE_NAMES)
