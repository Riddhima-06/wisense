from pathlib import Path
from typing import Optional

import numpy as np
import pandas as pd

from ml.data_loader.base import CSIDatasetData, DatasetAdapter, build_validation_report

# Official UT-HAR 7 activity classes (index 0..6 in canonical UT-HAR ordering)
UT_HAR_CLASSES = [
    "lie down",
    "fall",
    "walk",
    "pickup",
    "run",
    "sit down",
    "stand up",
]


def _normalize_label(val) -> str:
    s = str(val).strip()
    if s.isdigit():
        idx = int(s)
        if 0 <= idx < len(UT_HAR_CLASSES):
            return UT_HAR_CLASSES[idx]
    lower = s.lower().replace("_", " ")
    mapping = {
        "lie": "lie down",
        "lie down": "lie down",
        "lying": "lie down",
        "fall": "fall",
        "falling": "fall",
        "walk": "walk",
        "walking": "walk",
        "pickup": "pickup",
        "pick up": "pickup",
        "run": "run",
        "running": "run",
        "sit": "sit down",
        "sit down": "sit down",
        "sitting": "sit down",
        "stand": "stand up",
        "stand up": "stand up",
        "standing": "stand up",
    }
    return mapping.get(lower, s)


class UTHARAdapter(DatasetAdapter):
    """Dataset adapter for UT-HAR CSI activity recognition datasets.

    Supports flexible representations without assuming raw complex matrices:
      1. NPZ archives (allow_pickle=False for safety):
         - Amplitude array under keys: 'amplitude', 'X', 'x', 'csi', 'data'
           shaped (N, T, S) or (N, S) or (N, 1, T, S)
         - Labels under keys: 'labels', 'y', 'activities', 'target'
         - Optional 'phase' shaped matching amplitude
         - Optional 'subject_ids' or 'subjects'
      2. CSV files:
         - Tabular CSI frames with subcarrier columns (e.g. sub_0..sub_89 or csi_0..csi_k)
           plus 'label'/'activity', optional 'sample_id'/'window_id', optional 'subject_id'
         - Or official UT-HAR 90-column amplitude CSV rows grouped into fixed windows
           (default 250 steps if >= 250 rows per block, else adaptive windowing).
      3. NPY files (allow_pickle=False):
         - 3D tensor (N, T, S) or 2D tensor (N, S). Labels default to 'unlabeled'
           unless encoded in a companion metadata structure (warning recorded).
    """

    adapter_id = "ut_har"
    display_name = "UT-HAR (Wi-Fi CSI Human Activity Recognition)"
    expected_schema = (
        "NPZ with amplitude (N,T,S) + labels (N,) [+ optional phase, subject_ids]; "
        "or CSV with subcarrier amplitude columns + label/activity [+ optional sample_id, subject_id]; "
        "or NPY amplitude array (allow_pickle=False)."
    )
    status = "ready"

    def load(self, file_path: Path) -> CSIDatasetData:
        ext = file_path.suffix.lower()
        if ext == ".npz":
            return self._load_npz(file_path)
        if ext == ".csv":
            return self._load_csv(file_path)
        if ext == ".npy":
            return self._load_npy(file_path)
        raise ValueError(f"Unsupported file extension '{ext}' for UT-HAR adapter.")

    def _ensure_3d(self, arr: np.ndarray) -> np.ndarray:
        arr = np.asarray(arr, dtype=np.float32)
        if arr.ndim == 4 and arr.shape[1] == 1:
            arr = arr[:, 0, :, :]
        elif arr.ndim == 4 and arr.shape[-1] == 1:
            arr = arr[:, :, :, 0]
        elif arr.ndim == 2:
            # (N, S) -> treat each row as a window of length 1 or reshape if divisible
            arr = arr[:, np.newaxis, :]
        elif arr.ndim != 3:
            raise ValueError(
                f"CSI amplitude array must be 2D (N, S) or 3D (N, T, S), got shape {arr.shape}."
            )
        if arr.shape[0] < 1 or arr.shape[2] < 1:
            raise ValueError(f"Invalid empty CSI tensor shape: {arr.shape}")
        return arr

    def _load_npz(self, file_path: Path) -> CSIDatasetData:
        notes: list[str] = []
        with np.load(file_path, allow_pickle=False) as data:
            keys = list(data.keys())
            amp_key = next((k for k in ("amplitude", "X", "x", "csi", "data", "arr_0") if k in keys), None)
            if amp_key is None:
                raise ValueError(
                    f"NPZ archive missing amplitude array. Expected one of amplitude/X/csi/data, found keys: {keys}"
                )
            amp = self._ensure_3d(data[amp_key])

            lbl_key = next((k for k in ("labels", "y", "activities", "target", "arr_1") if k in keys), None)
            if lbl_key is None:
                labels = np.array(["unlabeled"] * amp.shape[0])
                notes.append("No labels array found in NPZ; samples marked as 'unlabeled'.")
            else:
                raw_labels = np.asarray(data[lbl_key]).reshape(-1)
                if len(raw_labels) != amp.shape[0]:
                    raise ValueError(
                        f"Label count ({len(raw_labels)}) does not match sample count ({amp.shape[0]})."
                    )
                labels = np.array([_normalize_label(v) for v in raw_labels])

            phase: Optional[np.ndarray] = None
            if "phase" in keys:
                p = self._ensure_3d(data["phase"])
                if p.shape == amp.shape:
                    phase = p
                else:
                    notes.append(f"Ignored phase array with mismatched shape {p.shape} vs amplitude {amp.shape}.")

            subject_ids: Optional[np.ndarray] = None
            subj_key = next((k for k in ("subject_ids", "subjects", "subject") if k in keys), None)
            if subj_key is not None:
                raw_subj = np.asarray(data[subj_key]).reshape(-1)
                if len(raw_subj) == amp.shape[0]:
                    subject_ids = np.array([str(s) for s in raw_subj])

        report = build_validation_report(amp, labels, phase, subject_ids, notes=notes)
        return CSIDatasetData(
            amplitude=amp,
            phase=phase,
            labels=labels,
            subject_ids=subject_ids,
            adapter_type=self.adapter_id,
            validation_report=report,
        )

    def _load_csv(self, file_path: Path) -> CSIDatasetData:
        notes: list[str] = []
        df = pd.read_csv(file_path)
        if df.empty:
            raise ValueError("Uploaded CSV file contains no rows.")

        cols_lower = {c.lower().strip(): c for c in df.columns}
        label_col = next((cols_lower[k] for k in ("label", "activity", "class", "target", "y") if k in cols_lower), None)
        sample_col = next((cols_lower[k] for k in ("sample_id", "window_id", "segment_id") if k in cols_lower), None)
        subj_col = next((cols_lower[k] for k in ("subject_id", "subject", "participant") if k in cols_lower), None)
        time_col = next((cols_lower[k] for k in ("timestamp", "time", "t", "frame", "step") if k in cols_lower), None)

        meta_cols = {c for c in (label_col, sample_col, subj_col, time_col) if c is not None}

        amp_cols = [
            c for c in df.columns
            if c not in meta_cols
            and not c.lower().startswith("phase")
            and pd.api.types.is_numeric_dtype(df[c])
        ]
        phase_cols = [
            c for c in df.columns
            if c not in meta_cols
            and c.lower().startswith("phase")
            and pd.api.types.is_numeric_dtype(df[c])
        ]

        if not amp_cols:
            raise ValueError("No numeric CSI amplitude subcarrier columns found in CSV.")

        if sample_col is not None:
            grouped = list(df.groupby(sample_col, sort=True))
            min_len = min(len(g) for _, g in grouped)
            max_len = max(len(g) for _, g in grouped)
            if min_len != max_len:
                notes.append(f"Variable window lengths ({min_len}..{max_len}); trimmed to {min_len} steps.")
            amp_list, phase_list, label_list, subj_list = [], [], [], []
            for _, g in grouped:
                if time_col is not None:
                    g = g.sort_values(time_col)
                g_trim = g.iloc[:min_len]
                amp_list.append(g_trim[amp_cols].to_numpy(dtype=np.float32))
                if phase_cols and len(phase_cols) == len(amp_cols):
                    phase_list.append(g_trim[phase_cols].to_numpy(dtype=np.float32))
                lbl = _normalize_label(g_trim[label_col].iloc[0]) if label_col else "unlabeled"
                label_list.append(lbl)
                if subj_col:
                    subj_list.append(str(g_trim[subj_col].iloc[0]))
            amp = np.stack(amp_list, axis=0)
            phase = np.stack(phase_list, axis=0) if phase_list else None
            labels = np.array(label_list)
            subject_ids = np.array(subj_list) if subj_list else None
        else:
            # Flat CSI rows: segment contiguous frames into windows (default UT-HAR style if large)
            raw_amp = df[amp_cols].to_numpy(dtype=np.float32)
            raw_phase = (
                df[phase_cols].to_numpy(dtype=np.float32)
                if phase_cols and len(phase_cols) == len(amp_cols)
                else None
            )
            n_rows = len(df)
            # Choose sensible window size: 250 for full UT-HAR streams, 50 for medium, else 16 or 1
            if n_rows >= 500:
                win = 250 if n_rows % 250 == 0 else 50
            elif n_rows >= 64:
                win = 16
            else:
                win = 1
            n_windows = n_rows // win
            if n_windows < 1:
                win = 1
                n_windows = n_rows
            trim_rows = n_windows * win
            amp = raw_amp[:trim_rows].reshape(n_windows, win, len(amp_cols))
            phase = (
                raw_phase[:trim_rows].reshape(n_windows, win, len(phase_cols))
                if raw_phase is not None
                else None
            )
            if label_col:
                raw_lbls = df[label_col].iloc[:trim_rows].to_numpy().reshape(n_windows, win)
                # Majority label per window
                labels = np.array([
                    _normalize_label(pd.Series(row).mode().iloc[0]) for row in raw_lbls
                ])
            else:
                labels = np.array(["unlabeled"] * n_windows)
                notes.append("No label/activity column found in CSV; samples marked 'unlabeled'.")
            if subj_col:
                raw_subjs = df[subj_col].iloc[:trim_rows].to_numpy().reshape(n_windows, win)
                subject_ids = np.array([str(row[0]) for row in raw_subjs])
            else:
                subject_ids = None
            if win > 1:
                notes.append(f"Segmented {trim_rows} flat CSI frames into {n_windows} windows of {win} steps.")

        report = build_validation_report(amp, labels, phase, subject_ids, notes=notes)
        return CSIDatasetData(
            amplitude=amp,
            phase=phase,
            labels=labels,
            subject_ids=subject_ids,
            adapter_type=self.adapter_id,
            validation_report=report,
        )

    def _load_npy(self, file_path: Path) -> CSIDatasetData:
        raw = np.load(file_path, allow_pickle=False)
        amp = self._ensure_3d(raw)
        labels = np.array(["unlabeled"] * amp.shape[0])
        notes = [
            "Raw .npy array loaded safely (allow_pickle=False) without embedded labels. "
            "Upload .npz or .csv with labels to train supervised classifiers."
        ]
        report = build_validation_report(amp, labels, None, None, notes=notes)
        return CSIDatasetData(
            amplitude=amp,
            phase=None,
            labels=labels,
            subject_ids=None,
            adapter_type=self.adapter_id,
            validation_report=report,
        )
