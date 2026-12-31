"""Dataset Replay streaming generator for /ws/live.

Streams ACTUAL recorded windows from an uploaded or bundled CSI dataset,
runs inference with an ACTUAL trained model (when selected), and explicitly
labels every frame as DEMO/REPLAY.
"""

from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Optional

import numpy as np

from ml.data_loader import load_csi_dataset
from ml.inference import load_trained_model


class DatasetReplaySession:
    def __init__(
        self,
        dataset_path: Path,
        adapter_type: str,
        dataset_name: str,
        is_demo_sample: bool,
        model_path: Optional[Path] = None,
        model_name: Optional[str] = None,
        model_version: Optional[str] = None,
        confidence_threshold: float = 0.6,
        anomaly_threshold: float = 0.0,
    ):
        self.csi = load_csi_dataset(dataset_path, adapter_type=adapter_type)
        self.dataset_name = dataset_name
        self.is_demo_sample = is_demo_sample
        self.loaded_model = load_trained_model(model_path) if model_path and model_path.exists() else None
        self.model_name = model_name
        self.model_version = model_version
        self.confidence_threshold = confidence_threshold
        self.anomaly_threshold = anomaly_threshold
        self.sample_cursor = 0
        self.packet_count = 0

    def next_frame(self) -> dict[str, Any]:
        idx = self.sample_cursor % self.csi.sample_count
        self.sample_cursor += 1
        self.packet_count += 1

        raw_amp = self.csi.amplitude[idx]
        missing = int(np.isnan(raw_amp).sum())
        win = np.nan_to_num(raw_amp, nan=0.0)
        mean_per_step = np.mean(win, axis=1)
        sub0 = win[:, 0]
        sub1 = win[:, min(1, win.shape[1] - 1)]
        sub2 = win[:, min(2, win.shape[1] - 1)]

        phase_trace = None
        if self.csi.phase is not None:
            pwin = np.nan_to_num(self.csi.phase[idx], nan=0.0)
            phase_trace = [round(float(v), 4) for v in np.mean(pwin, axis=1)[:64]]

        prediction_payload: Optional[dict[str, Any]] = None
        if self.loaded_model is not None:
            res = self.loaded_model.predict_window(
                win,
                confidence_threshold=self.confidence_threshold,
                anomaly_threshold=self.anomaly_threshold,
            )
            prediction_payload = {
                **res,
                "model_name": self.model_name,
                "model_version": self.model_version,
                "ground_truth_label": str(self.csi.labels[idx]),
            }

        # Downsample heatmap matrix to max 32 time steps x 24 subcarriers for smooth WS transport
        t_step = max(1, win.shape[0] // 32)
        s_step = max(1, win.shape[1] // 24)
        heatmap_matrix = np.round(win[::t_step, ::s_step], 3).tolist()

        return {
            "type": "csi_frame",
            "mode": "DEMO/REPLAY",
            "is_live_hardware": False,
            "dataset_name": self.dataset_name,
            "is_demo_sample": self.is_demo_sample,
            "sample_index": idx,
            "packet_count": self.packet_count,
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "missing_values": missing,
            "subcarriers_count": int(win.shape[1]),
            "amplitude_mean": [round(float(v), 4) for v in mean_per_step[:64]],
            "subcarrier_0": [round(float(v), 4) for v in sub0[:64]],
            "subcarrier_1": [round(float(v), 4) for v in sub1[:64]],
            "subcarrier_2": [round(float(v), 4) for v in sub2[:64]],
            "phase_mean": phase_trace,
            "subcarrier_snapshot": [round(float(v), 4) for v in np.mean(win, axis=0)[:30]],
            "heatmap_matrix": heatmap_matrix,
            "prediction": prediction_payload,
        }
