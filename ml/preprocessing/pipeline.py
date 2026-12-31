"""CSI Signal Processing Pipeline (Amplitude, Phase, Filtering, Outlier Handling,
Leak-Free Normalization, Sliding-Window Segmentation, and Signal Statistics).
"""

from dataclasses import dataclass, field
from typing import Any, Optional

import numpy as np
from scipy import signal as sp_signal


@dataclass
class SignalStats:
    mean: float
    std: float
    variance: float
    rms: float
    energy: float
    spectral_entropy: float

    def to_dict(self) -> dict[str, float]:
        return {
            "mean": round(self.mean, 6),
            "std": round(self.std, 6),
            "variance": round(self.variance, 6),
            "rms": round(self.rms, 6),
            "energy": round(self.energy, 6),
            "spectral_entropy": round(self.spectral_entropy, 6),
        }


def compute_signal_stats(x: np.ndarray) -> SignalStats:
    """Compute core time- and frequency-domain metrics on a 1D or 2D CSI signal."""
    arr = np.asarray(x, dtype=np.float64)
    arr = np.nan_to_num(arr, nan=0.0, posinf=0.0, neginf=0.0)
    flat = arr.reshape(-1)
    if flat.size == 0:
        return SignalStats(0.0, 0.0, 0.0, 0.0, 0.0, 0.0)

    mean = float(np.mean(flat))
    std = float(np.std(flat))
    variance = float(np.var(flat))
    rms = float(np.sqrt(np.mean(flat ** 2)))
    energy = float(np.sum(flat ** 2))

    # Spectral entropy on 1D trace (or subcarrier-averaged trace)
    trace = arr.mean(axis=-1) if arr.ndim > 1 else flat
    centered = trace - np.mean(trace)
    fft_mag = np.abs(np.fft.rfft(centered)) ** 2
    psd_sum = float(np.sum(fft_mag))
    if psd_sum > 1e-12 and fft_mag.size > 1:
        p = fft_mag / psd_sum
        p = p[p > 0]
        raw_entropy = float(-np.sum(p * np.log2(p)))
        spectral_entropy = raw_entropy / float(np.log2(len(fft_mag)))
    else:
        spectral_entropy = 0.0

    return SignalStats(
        mean=mean,
        std=std,
        variance=variance,
        rms=rms,
        energy=energy,
        spectral_entropy=spectral_entropy,
    )


def impute_nans(window: np.ndarray) -> np.ndarray:
    """Replace NaN/Inf values via per-subcarrier linear interpolation along time."""
    out = np.asarray(window, dtype=np.float32).copy()
    if np.isfinite(out).all():
        return out
    t_len = out.shape[0]
    idx = np.arange(t_len)
    if out.ndim == 1:
        finite = np.isfinite(out)
        out = np.interp(idx, idx[finite], out[finite]) if finite.any() else np.zeros_like(out)
        return out.astype(np.float32)

    for s in range(out.shape[1]):
        col = out[:, s]
        finite = np.isfinite(col)
        if not finite.all():
            if finite.any():
                out[:, s] = np.interp(idx, idx[finite], col[finite])
            else:
                out[:, s] = 0.0
    return out


def handle_outliers(
    window: np.ndarray,
    method: str = "none",
    threshold: float = 3.0,
) -> np.ndarray:
    """Clip/winsorize RF impulse spikes along time per subcarrier."""
    out = impute_nans(window)
    if method == "none":
        return out

    if method == "zscore":
        med = np.median(out, axis=0, keepdims=True)
        std = np.std(out, axis=0, keepdims=True) + 1e-6
        lo = med - threshold * std
        hi = med + threshold * std
        return np.clip(out, lo, hi).astype(np.float32)

    if method == "iqr":
        q1 = np.percentile(out, 25, axis=0, keepdims=True)
        q3 = np.percentile(out, 75, axis=0, keepdims=True)
        iqr = np.maximum(q3 - q1, 1e-6)
        k = max(0.5, float(threshold) * 0.5)  # threshold=3.0 -> 1.5*IQR standard Tukey fence
        lo = q1 - k * iqr
        hi = q3 + k * iqr
        return np.clip(out, lo, hi).astype(np.float32)

    raise ValueError(f"Unknown outlier handling method: {method}")


def apply_filter(
    window: np.ndarray,
    filter_type: str = "none",
    filter_params: Optional[dict[str, Any]] = None,
) -> np.ndarray:
    """Apply temporal denoising filter along axis 0 (time) for a (T, S) CSI window."""
    params = filter_params or {}
    x = impute_nans(window)
    t_len = x.shape[0]
    if filter_type == "none" or t_len < 4:
        return x

    if filter_type == "moving_average":
        k = int(params.get("window_size", 5))
        k = max(1, min(k, t_len))
        if k == 1:
            return x
        kernel = np.ones(k, dtype=np.float32) / float(k)
        pad_l = k // 2
        pad_r = k - 1 - pad_l
        padded = np.pad(x, ((pad_l, pad_r), (0, 0)), mode="edge")
        out = np.empty_like(x)
        for s in range(x.shape[1]):
            out[:, s] = np.convolve(padded[:, s], kernel, mode="valid")
        return out

    if filter_type == "median":
        k = int(params.get("kernel_size", 5))
        if k % 2 == 0:
            k += 1
        k = max(3, min(k, t_len if t_len % 2 == 1 else t_len - 1))
        out = np.empty_like(x)
        for s in range(x.shape[1]):
            out[:, s] = sp_signal.medfilt(x[:, s], kernel_size=k)
        return out

    if filter_type == "butterworth":
        fs = float(params.get("sampling_rate_hz", 100.0))
        cutoff = float(params.get("cutoff_hz", 10.0))
        order = int(params.get("order", 4))
        nyq = 0.5 * max(fs, 2.0)
        wn = min(max(cutoff / nyq, 0.01), 0.95)
        order = max(1, min(order, 6))
        b, a = sp_signal.butter(order, wn, btype="low", analog=False)
        padlen = 3 * max(len(a), len(b))
        if t_len <= padlen:
            # Fall back to single-pass lfilter when window is shorter than filtfilt padlen
            return sp_signal.lfilter(b, a, x, axis=0).astype(np.float32)
        return sp_signal.filtfilt(b, a, x, axis=0).astype(np.float32)

    raise ValueError(f"Unknown filter_type: {filter_type}")


def sanitize_phase(phase_window: np.ndarray) -> np.ndarray:
    """Unwrap CSI phase across subcarriers and remove linear carrier/sampling frequency offset."""
    p = impute_nans(phase_window)
    unwrapped = np.unwrap(p, axis=-1)
    n_sub = unwrapped.shape[-1]
    if n_sub < 2:
        return unwrapped.astype(np.float32)
    k = np.arange(n_sub, dtype=np.float32)
    k_mean = float(np.mean(k))
    # Linear phase sanitization: remove slope (a) and constant offset (b) per packet
    slope = (unwrapped[:, -1] - unwrapped[:, 0]) / float(n_sub - 1)
    offset = np.mean(unwrapped, axis=-1)
    sanitized = unwrapped - slope[:, None] * (k[None, :] - k_mean) - offset[:, None]
    return sanitized.astype(np.float32)


def segment_signal(
    window: np.ndarray,
    window_size: int = 64,
    overlap_percent: float = 50.0,
) -> np.ndarray:
    """Segment a (T, S) sequence into overlapping windows (M, W, S)."""
    x = impute_nans(window)
    t_len, n_sub = x.shape
    w = max(4, min(int(window_size), t_len))
    overlap = max(0.0, min(float(overlap_percent), 90.0)) / 100.0
    step = max(1, int(round(w * (1.0 - overlap))))
    if t_len <= w:
        return x[np.newaxis, :, :]
    segments = []
    for start in range(0, t_len - w + 1, step):
        segments.append(x[start : start + w])
    if not segments:
        segments.append(x[:w])
    return np.stack(segments, axis=0)


@dataclass
class CSINormalizer:
    """Leak-free CSI tensor normalizer fitted ONLY on training data.

    Supports 'none', 'zscore', 'minmax', 'robust'.
    """

    method: str = "zscore"
    params_: dict[str, Any] = field(default_factory=dict)
    fitted: bool = False

    def fit(self, x_train: np.ndarray) -> "CSINormalizer":
        """Fit normalization statistics solely on x_train shaped (N, T, S) or (T, S)."""
        arr = np.asarray(x_train, dtype=np.float64)
        axes = tuple(range(arr.ndim - 1))  # per subcarrier statistics across N and T
        if self.method == "zscore":
            mean = np.nanmean(arr, axis=axes)
            std = np.nanstd(arr, axis=axes)
            std = np.where(std < 1e-6, 1.0, std)
            self.params_ = {"mean": mean.astype(np.float32), "std": std.astype(np.float32)}
        elif self.method == "minmax":
            mn = np.nanmin(arr, axis=axes)
            mx = np.nanmax(arr, axis=axes)
            span = np.where((mx - mn) < 1e-6, 1.0, mx - mn)
            self.params_ = {"min": mn.astype(np.float32), "span": span.astype(np.float32)}
        elif self.method == "robust":
            med = np.nanmedian(arr, axis=axes)
            q1 = np.nanpercentile(arr, 25, axis=axes)
            q3 = np.nanpercentile(arr, 75, axis=axes)
            iqr = np.where((q3 - q1) < 1e-6, 1.0, q3 - q1)
            self.params_ = {"median": med.astype(np.float32), "iqr": iqr.astype(np.float32)}
        elif self.method == "none":
            self.params_ = {}
        else:
            raise ValueError(f"Unknown normalization method: {self.method}")
        self.fitted = True
        return self

    def transform(self, x: np.ndarray) -> np.ndarray:
        if not self.fitted:
            raise RuntimeError("CSINormalizer must be fitted on training data before transform().")
        arr = np.asarray(x, dtype=np.float32)
        if self.method == "none":
            return arr
        if self.method == "zscore":
            return (arr - self.params_["mean"]) / self.params_["std"]
        if self.method == "minmax":
            return (arr - self.params_["min"]) / self.params_["span"]
        if self.method == "robust":
            return (arr - self.params_["median"]) / self.params_["iqr"]
        return arr

    def fit_transform(self, x_train: np.ndarray) -> np.ndarray:
        return self.fit(x_train).transform(x_train)


def preprocess_window(
    window: np.ndarray,
    filter_type: str = "butterworth",
    filter_params: Optional[dict[str, Any]] = None,
    outlier_method: str = "iqr",
    outlier_threshold: float = 3.0,
) -> np.ndarray:
    """Stateless per-window preprocessing (imputation -> outlier handling -> temporal filter).
    NOTE: Normalization is kept separate via CSINormalizer to prevent train/test leakage.
    """
    cleaned = handle_outliers(window, method=outlier_method, threshold=outlier_threshold)
    filtered = apply_filter(cleaned, filter_type=filter_type, filter_params=filter_params)
    return filtered


def preprocess_batch(
    amplitude: np.ndarray,
    config: Optional[dict[str, Any]] = None,
) -> np.ndarray:
    """Apply stateless per-window preprocessing across an entire batch (N, T, S)."""
    cfg = config or {}
    filter_type = cfg.get("filter_type", "none")
    filter_params = cfg.get("filter_params", {})
    outlier_method = cfg.get("outlier_method", "none")
    outlier_threshold = float(cfg.get("outlier_threshold", 3.0))

    out = np.empty_like(amplitude, dtype=np.float32)
    for i in range(amplitude.shape[0]):
        out[i] = preprocess_window(
            amplitude[i],
            filter_type=filter_type,
            filter_params=filter_params,
            outlier_method=outlier_method,
            outlier_threshold=outlier_threshold,
        )
    return out
