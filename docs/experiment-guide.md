# WiSense Research Experiment Guide

Follow this end-to-end guide to execute a reproducible Wi-Fi CSI activity recognition benchmark in WiSense.

## Step 1: Ingest a CSI Dataset
1. Open **Dataset Lab** (`/datasets`).
2. Either upload a real UT-HAR `.npz` / `.csv` recording or click **Load UT-HAR Demo Sample** (clearly labelled `DEMO / SYNTHETIC`, containing 210 windows across all 7 UT-HAR classes and 5 subjects `S01–S05`).
3. Click **Inspect** (`/datasets/:id`) to verify dimensions, class balance, missing value counts, and amplitude/phase waveforms.

## Step 2: Tune Signal Processing
1. Open **Signal Processing Studio** (`/signal-processing`).
2. Compare **Raw** vs **Filtered** traces using Butterworth Low-Pass (e.g., 10 Hz cutoff, order 4), Moving Average, or Median filters.
3. Inspect quantitative changes in Mean, Variance, RMS, Signal Energy, and Spectral Entropy.
4. Saving the run stores a reproducible `PreprocessingConfig` ID that can be attached directly to Research Experiments.

## Step 3: Benchmark Multiple Model Families
1. Open **Research Experiments** (`/experiments`) or **AI Model Lab** (`/models`).
2. Train at least two architectures on the same dataset and random seed (e.g., `random_forest`, `svm`, and `cnn_1d`).
3. Observe `split_strategy`: datasets with `subject_ids` automatically use subject-independent `GroupShuffleSplit`.

## Step 4: Analyse Performance, Explainability & Reports
1. Open **Model Performance** (`/analytics`) to compare Accuracy, Macro F1, Weighted F1, ROC-AUC, and per-window inference latency.
2. Inspect the Confusion Matrix and SHAP / Feature Importance chart alongside the documented methodological limitations.
3. Export a CSV benchmark table or a PDF Experiment Report for thesis/paper documentation.

## Step 5: Test Open-Set Inference & Replay
1. In **Activity Recognition** (`/activity`), adjust the **Confidence Threshold** and **IsolationForest Anomaly Threshold** to observe how low-confidence windows are gated as `Unknown Activity` independently of anomaly flags.
2. In **Live Monitoring** (`/monitoring`), run **Dataset Replay (`DEMO/REPLAY`)** over WebSockets to stream recorded windows with real-time model predictions and subcarrier heatmaps.
