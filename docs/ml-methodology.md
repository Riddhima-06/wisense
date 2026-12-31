# WiSense Machine Learning & Signal Processing Methodology

## 1. Signal Preprocessing

All preprocessing transformations are explicit and saved in `preprocessing_configs`:
- **Missing Value Handling:** Per-subcarrier linear interpolation along the temporal axis.
- **Outlier Suppression:** IQR Tukey fence clipping or Z-score winsorization to remove impulse packet spikes.
- **Temporal Denoising:** Moving Average, Median Filter, or zero-phase Butterworth low-pass filter (`scipy.signal.filtfilt`).
- **Phase Sanitization:** Phase unwrapping across subcarriers followed by linear slope/offset removal to mitigate Carrier Frequency Offset (CFO) and Sampling Frequency Offset (SFO).
- **Sliding-Window Segmentation:** Configurable window size and overlap percentage.

## 2. Preventing Data Leakage

1. Train/test splitting occurs **first**, before any dataset-level statistic is computed.
2. `CSINormalizer` (`zscore`, `minmax`, `robust`), scikit-learn `StandardScaler`, and `CSIAnomalyDetector` (`IsolationForest`) are **fitted strictly on the training fold** and only `.transform()` is called on validation/test data.
3. For PyTorch deep learning models, early validation curves use an internal split drawn solely from the training fold, keeping the held-out test fold completely untouched until final evaluation.

## 3. Evaluation Splitting & Generalisation Honesty

- When `subject_ids` are available (≥ 3 unique subjects), WiSense uses `GroupShuffleSplit` (`split_strategy="subject_independent"`) so test subjects are completely unseen during training.
- When `subject_ids` are absent, WiSense falls back to `StratifiedShuffleSplit` (`stratified_random`) and displays an explicit methodological notice warning that random splits do **not** prove cross-subject generalisation.

## 4. Model Families

| Category | Architecture | Input Representation |
|---|---|---|
| Traditional ML | SVM (RBF/Linear/Poly), Random Forest, KNN | 34 engineered time-, frequency-, and subcarrier-domain CSI features |
| Deep Learning (PyTorch) | 1D CNN, LSTM, CNN-LSTM | Denoised, train-normalized 3D CSI sequence `(T, S)` |

## 5. Confidence Gating vs Anomaly Detection

- **Confidence Thresholding:** If `max(P(y|x)) < confidence_threshold`, the prediction is labelled `Unknown Activity` while preserving `raw_top_activity`.
- **Unsupervised Anomaly Detection:** An `IsolationForest` fitted on training CSI features scores each incoming window independently. A signal can have high softmax confidence yet still trigger an anomaly flag if it lies outside the training distribution.

## 6. Explainability & Limitations

- **Random Forest:** Native Gini importance + `shap.TreeExplainer` mean |SHAP| on held-out test samples.
- **SVM / KNN:** Held-out macro-F1 permutation importance.
- **Deep Learning:** Input-gradient subcarrier saliency.
- Every explanation UI explicitly documents correlation-vs-causation, feature collinearity, and environment shift caveats.
