export interface User {
  id: string
  email: string
  full_name: string
  role: string
  preferences: Record<string, unknown>
  created_at: string
}

export interface AuthResponse {
  access_token: string
  token_type: string
  user: User
}

export interface Dataset {
  id: string
  name: string
  description: string | null
  adapter_type: string
  file_format: string
  file_size_bytes: number
  sample_count: number
  num_subcarriers: number
  window_length: number
  has_phase: boolean
  has_subject_ids: boolean
  is_demo_sample: boolean
  activities: string[]
  dimensions: number[]
  status: string
  validation_report: Record<string, unknown>
  created_at: string
}

export interface DatasetPreview {
  dataset_id: string
  adapter_type: string
  sample_count: number
  activity_counts: Record<string, number>
  missing_values: number
  has_phase: boolean
  amplitude_preview: Array<{ t: number; sub0: number; sub1: number; sub2: number; mean: number }>
  phase_preview: Array<{ t: number; sub0: number; sub1: number; sub2: number; mean: number }> | null
  sample_rows: Array<{ index: number; label: string; subject_id?: string | null; mean_amp: number; std_amp: number; min_amp: number; max_amp: number }>
}

export interface PreprocessingConfig {
  id?: string
  name: string
  dataset_id?: string | null
  filter_type: 'none' | 'moving_average' | 'median' | 'butterworth'
  filter_params: {
    window_size?: number
    kernel_size?: number
    cutoff_hz?: number
    sampling_rate_hz?: number
    order?: number
  }
  outlier_method: 'none' | 'zscore' | 'iqr'
  outlier_threshold: number
  normalization: 'none' | 'zscore' | 'minmax' | 'robust'
  window_size: number
  overlap_percent: number
  extract_phase: boolean
  created_at?: string
}

export interface SignalStats {
  mean: number
  std: number
  variance: number
  rms: number
  energy: number
  spectral_entropy: number
}

export interface ProcessingResult {
  config_id: string
  dataset_id: string
  sample_index: number
  subcarrier_index: number
  config: PreprocessingConfig
  raw_signal: Array<{ t: number; value: number }>
  processed_signal: Array<{ t: number; value: number }>
  phase_signal: Array<{ t: number; raw: number; processed: number }> | null
  raw_stats: SignalStats
  processed_stats: SignalStats
  segments_count: number
  segment_shape: number[]
  extracted_features?: Record<string, number>
}

export interface MLModelRecord {
  id: string
  name: string
  version: string
  architecture: 'svm' | 'random_forest' | 'knn' | 'cnn_1d' | 'lstm' | 'cnn_lstm'
  category: 'traditional' | 'deep_learning'
  dataset_id: string
  dataset_name?: string | null
  status: 'queued' | 'training' | 'completed' | 'failed'
  progress: number
  hyperparameters: Record<string, unknown>
  preprocessing_config: Record<string, unknown>
  metrics: ModelMetrics | null
  training_history: Array<{ epoch: number; train_loss: number; val_loss: number; train_acc: number; val_acc: number }> | null
  training_logs: string[]
  model_size_bytes: number
  split_strategy: string
  classes: string[]
  error_message: string | null
  created_at: string
  completed_at: string | null
}

export interface ModelMetrics {
  accuracy: number
  precision_macro: number
  recall_macro: number
  f1_macro: number
  f1_weighted: number
  roc_auc_ovr: number | null
  roc_auc_note?: string
  inference_latency_ms: number
  confusion_matrix: number[][]
  classes: string[]
  per_class: Record<string, { precision: number; recall: number; f1: number; support: number }>
  split_strategy: string
  evaluation_warning?: string
  train_samples: number
  test_samples: number
}

export interface ExplainabilityResult {
  model_id: string
  method: string
  available: boolean
  features: Array<{ feature: string; importance: number; shap_mean_abs?: number | null }>
  limitations: string[]
  note: string
}

export interface PredictionRecord {
  id: string
  model_id: string
  model_name?: string | null
  dataset_id: string | null
  predicted_activity: string
  raw_top_activity: string
  confidence: number
  confidence_threshold: number
  is_unknown: boolean
  anomaly_score: number | null
  is_anomaly: boolean
  anomaly_explanation: string | null
  class_probabilities: Record<string, number>
  source_mode: string
  signal_preview: Array<{ t: number; value: number }> | null
  created_at: string
}

export interface ExperimentRecord {
  id: string
  name: string
  description: string | null
  dataset_id: string
  dataset_name?: string | null
  model_id: string | null
  model_architecture: string
  preprocessing_config_id: string | null
  preprocessing_config: Record<string, unknown>
  hyperparameters: Record<string, unknown>
  random_seed: number
  test_size: number
  status: string
  metrics: ModelMetrics | null
  notes: string | null
  created_at: string
  completed_at: string | null
}

export interface EventRecord {
  id: string
  event_type: string
  severity: 'info' | 'warning' | 'critical'
  title: string
  description: string
  is_experimental: boolean
  acknowledged: boolean
  acknowledged_at: string | null
  metadata_json: Record<string, unknown>
  created_at: string
}

export interface DeviceRecord {
  id: string
  name: string
  device_identifier: string
  device_type: string
  transport: 'usb_serial' | 'wifi_socket' | 'websocket_bridge'
  status: 'disconnected' | 'configured' | 'connected' | 'error'
  config: Record<string, unknown>
  packet_count: number
  last_packet_at: string | null
  created_at: string
}

export interface SystemStatus {
  status: string
  version: string
  database: string
  active_data_source: string
  active_model: { id: string; name: string; architecture: string; accuracy: number | null } | null
  counts: {
    datasets: number
    experiments: number
    models: number
    trained_models: number
    predictions: number
    events: number
    unacknowledged_events: number
    devices: number
    connected_devices: number
  }
  signal_quality: {
    status: string
    source: string
    note: string
  }
  resources: {
    cpu_percent: number | null
    memory_percent: number | null
    disk_percent: number | null
  }
  recent_predictions: PredictionRecord[]
  recent_experiments: ExperimentRecord[]
  activity_distribution: Array<{ activity: string; count: number }>
  model_performance_summary: Array<{
    id: string
    name: string
    architecture: string
    accuracy: number
    f1_macro: number
    latency_ms: number
  }>
  csi_preview: {
    dataset_name: string | null
    is_demo: boolean
    points: Array<{ t: number; sub0: number; sub1: number; mean: number }>
  }
}
