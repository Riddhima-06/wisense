import React, { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  BrainCircuit,
  Play,
  Trash2,
  Database,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Terminal,
  BarChart3,
} from 'lucide-react'
import { apiFetch } from '@/lib/api'
import type { Dataset, MLModelRecord } from '@/lib/types'
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  ConfirmDialog,
  EmptyState,
  Input,
  Label,
  PageHeader,
  Select,
} from '@/components/ui'
import { SignalChart } from '@/components/charts/SignalChart'
import { useToast } from '@/context/ToastContext'
import { formatBytes, formatDate, formatPercent } from '@/lib/utils'

const ARCHITECTURES = [
  { id: 'random_forest', label: 'Random Forest (Traditional ML)', cat: 'traditional' },
  { id: 'svm', label: 'Support Vector Machine — SVM (Traditional ML)', cat: 'traditional' },
  { id: 'knn', label: 'K-Nearest Neighbours — KNN (Traditional ML)', cat: 'traditional' },
  { id: 'cnn_1d', label: '1D CNN (PyTorch Deep Learning)', cat: 'deep_learning' },
  { id: 'lstm', label: 'LSTM (PyTorch Deep Learning)', cat: 'deep_learning' },
  { id: 'cnn_lstm', label: 'CNN-LSTM Hybrid (PyTorch Deep Learning)', cat: 'deep_learning' },
] as const

export function ModelLabPage() {
  const [searchParams] = useSearchParams()
  const queryClient = useQueryClient()
  const { toast } = useToast()

  const { data: datasets = [] } = useQuery({
    queryKey: ['datasets'],
    queryFn: () => apiFetch<Dataset[]>('/api/datasets'),
  })

  const { data: models = [] } = useQuery({
    queryKey: ['models'],
    queryFn: () => apiFetch<MLModelRecord[]>('/api/models'),
    refetchInterval: (query) => {
      const list = query.state.data || []
      return list.some((m) => m.status === 'queued' || m.status === 'training') ? 1500 : 12000
    },
  })

  const [datasetId, setDatasetId] = useState(searchParams.get('dataset') || '')
  const [architecture, setArchitecture] = useState<MLModelRecord['architecture']>('random_forest')
  const [modelName, setModelName] = useState('UT-HAR Random Forest v1')
  const [version, setVersion] = useState('1.0.0')
  const [testSize, setTestSize] = useState(0.2)
  const [randomSeed, setRandomSeed] = useState(42)
  const [filterType, setFilterType] = useState<'none' | 'butterworth' | 'moving_average' | 'median'>('butterworth')
  const [normalization, setNormalization] = useState<'zscore' | 'minmax' | 'robust' | 'none'>('zscore')

  // Architecture-specific hyperparameters
  const [nEstimators, setNEstimators] = useState(120)
  const [maxDepth, setMaxDepth] = useState('')
  const [svmC, setSvmC] = useState(1.0)
  const [svmKernel, setSvmKernel] = useState('rbf')
  const [knnK, setKnnK] = useState(5)
  const [epochs, setEpochs] = useState(16)
  const [batchSize, setBatchSize] = useState(16)
  const [learningRate, setLearningRate] = useState(0.001)
  const [hiddenSize, setHiddenSize] = useState(48)

  const [selectedModelId, setSelectedModelId] = useState<string>('')
  const [deleteTarget, setDeleteTarget] = useState<MLModelRecord | null>(null)

  useEffect(() => {
    if (!datasetId && datasets.length > 0) setDatasetId(datasets[0].id)
  }, [datasets, datasetId])

  useEffect(() => {
    if (!selectedModelId && models.length > 0) setSelectedModelId(models[0].id)
  }, [models, selectedModelId])

  const selectedModel = models.find((m) => m.id === selectedModelId) || models[0] || null

  const buildHyperparams = () => {
    if (architecture === 'random_forest') {
      return { n_estimators: nEstimators, max_depth: maxDepth ? Number(maxDepth) : null }
    }
    if (architecture === 'svm') {
      return { C: svmC, kernel: svmKernel }
    }
    if (architecture === 'knn') {
      return { n_neighbors: knnK, weights: 'distance' }
    }
    return {
      epochs,
      batch_size: batchSize,
      learning_rate: learningRate,
      hidden_channels: 32,
      hidden_size: hiddenSize,
      dropout: 0.25,
    }
  }

  const trainMutation = useMutation({
    mutationFn: () =>
      apiFetch<MLModelRecord>('/api/models/train', {
        method: 'POST',
        body: JSON.stringify({
          name: modelName.trim(),
          version: version.trim() || '1.0.0',
          dataset_id: datasetId,
          architecture,
          hyperparameters: buildHyperparams(),
          preprocessing_config: {
            filter_type: filterType,
            filter_params: { cutoff_hz: 10.0, sampling_rate_hz: 100.0, order: 4, window_size: 5, kernel_size: 5 },
            outlier_method: 'iqr',
            outlier_threshold: 3.0,
            normalization,
          },
          test_size: testSize,
          random_seed: randomSeed,
        }),
      }),
    onSuccess: (m) => {
      queryClient.invalidateQueries({ queryKey: ['models'] })
      queryClient.invalidateQueries({ queryKey: ['system-status'] })
      setSelectedModelId(m.id)
      toast({
        title: 'Training job started',
        description: `${m.name} (${m.architecture.toUpperCase()}) is training in the background.`,
        variant: 'info',
      })
    },
    onError: (err) => {
      toast({
        title: 'Failed to launch training',
        description: err instanceof Error ? err.message : 'Error',
        variant: 'error',
      })
    },
  })

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/models/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['models'] })
      queryClient.invalidateQueries({ queryKey: ['system-status'] })
      setDeleteTarget(null)
      toast({ title: 'Model deleted', variant: 'info' })
    },
  })

  if (datasets.length === 0) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="AI Model Lab"
          description="Train, monitor, and compare traditional ML and PyTorch deep learning CSI classifiers."
        />
        <EmptyState
          icon={<Database className="w-6 h-6" />}
          title="Dataset required before training"
          description="Upload a labeled CSI dataset or load the UT-HAR demonstration sample in Dataset Lab to start training models."
          action={
            <Link to="/datasets">
              <Button>Go to Dataset Lab</Button>
            </Link>
          }
        />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="AI Model Lab"
        description="Leak-free CSI model training (scalers & anomaly detectors fitted strictly on training folds)."
        actions={
          <Link to="/analytics">
            <Button variant="secondary" size="sm">
              <BarChart3 className="w-4 h-4" />
              View Performance & SHAP
            </Button>
          </Link>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Training Form */}
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <BrainCircuit className="w-4 h-4 text-ws-cyan" />
              Configure & Train Model
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={(e) => {
                e.preventDefault()
                if (!modelName.trim()) {
                  toast({ title: 'Model name required', variant: 'warning' })
                  return
                }
                trainMutation.mutate()
              }}
              className="space-y-4"
            >
              <div>
                <Label htmlFor="ml-ds">Training Dataset</Label>
                <Select id="ml-ds" value={datasetId} onChange={(e) => setDatasetId(e.target.value)}>
                  {datasets.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} ({d.sample_count} windows, {d.activities.length} classes)
                    </option>
                  ))}
                </Select>
              </div>

              <div>
                <Label htmlFor="ml-arch">Model Architecture</Label>
                <Select
                  id="ml-arch"
                  value={architecture}
                  onChange={(e) => {
                    const next = e.target.value as MLModelRecord['architecture']
                    setArchitecture(next)
                    setModelName(`UT-HAR ${next.toUpperCase()} v1`)
                  }}
                >
                  {ARCHITECTURES.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.label}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <Label htmlFor="ml-name">Model Name</Label>
                  <Input
                    id="ml-name"
                    value={modelName}
                    onChange={(e) => setModelName(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <Label htmlFor="ml-ver">Version</Label>
                  <Input id="ml-ver" value={version} onChange={(e) => setVersion(e.target.value)} />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label htmlFor="ml-filter">CSI Filter</Label>
                  <Select
                    id="ml-filter"
                    value={filterType}
                    onChange={(e) => setFilterType(e.target.value as typeof filterType)}
                  >
                    <option value="butterworth">Butterworth Low-Pass</option>
                    <option value="moving_average">Moving Average</option>
                    <option value="median">Median Filter</option>
                    <option value="none">None</option>
                  </Select>
                </div>
                <div>
                  <Label htmlFor="ml-norm">Normalization (Train-Fit)</Label>
                  <Select
                    id="ml-norm"
                    value={normalization}
                    onChange={(e) => setNormalization(e.target.value as typeof normalization)}
                  >
                    <option value="zscore">Z-Score</option>
                    <option value="minmax">Min-Max</option>
                    <option value="robust">Robust IQR</option>
                    <option value="none">None</option>
                  </Select>
                </div>
              </div>

              {/* Dynamic Hyperparameters */}
              <div className="rounded-lg bg-ws-bg2 border border-ws-border p-3.5 space-y-3">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-ws-cyan">
                  Hyperparameters
                </p>
                {architecture === 'random_forest' && (
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <Label htmlFor="hp-est">n_estimators</Label>
                      <Input
                        id="hp-est"
                        type="number"
                        min={10}
                        max={500}
                        value={nEstimators}
                        onChange={(e) => setNEstimators(Number(e.target.value) || 100)}
                      />
                    </div>
                    <div>
                      <Label htmlFor="hp-depth">max_depth (blank=auto)</Label>
                      <Input
                        id="hp-depth"
                        type="number"
                        min={2}
                        max={60}
                        value={maxDepth}
                        onChange={(e) => setMaxDepth(e.target.value)}
                        placeholder="Auto"
                      />
                    </div>
                  </div>
                )}

                {architecture === 'svm' && (
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <Label htmlFor="hp-c">Regularization C</Label>
                      <Input
                        id="hp-c"
                        type="number"
                        step={0.5}
                        min={0.1}
                        max={100}
                        value={svmC}
                        onChange={(e) => setSvmC(Number(e.target.value) || 1.0)}
                      />
                    </div>
                    <div>
                      <Label htmlFor="hp-kern">Kernel</Label>
                      <Select id="hp-kern" value={svmKernel} onChange={(e) => setSvmKernel(e.target.value)}>
                        <option value="rbf">RBF</option>
                        <option value="linear">Linear</option>
                        <option value="poly">Polynomial</option>
                      </Select>
                    </div>
                  </div>
                )}

                {architecture === 'knn' && (
                  <div>
                    <Label htmlFor="hp-k">n_neighbors (K)</Label>
                    <Input
                      id="hp-k"
                      type="number"
                      min={1}
                      max={25}
                      value={knnK}
                      onChange={(e) => setKnnK(Number(e.target.value) || 5)}
                    />
                  </div>
                )}

                {['cnn_1d', 'lstm', 'cnn_lstm'].includes(architecture) && (
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <Label htmlFor="hp-ep">Epochs</Label>
                      <Input
                        id="hp-ep"
                        type="number"
                        min={3}
                        max={60}
                        value={epochs}
                        onChange={(e) => setEpochs(Number(e.target.value) || 16)}
                      />
                    </div>
                    <div>
                      <Label htmlFor="hp-bs">Batch Size</Label>
                      <Input
                        id="hp-bs"
                        type="number"
                        min={4}
                        max={64}
                        value={batchSize}
                        onChange={(e) => setBatchSize(Number(e.target.value) || 16)}
                      />
                    </div>
                    <div>
                      <Label htmlFor="hp-lr">Learning Rate</Label>
                      <Input
                        id="hp-lr"
                        type="number"
                        step={0.0005}
                        min={0.0001}
                        max={0.05}
                        value={learningRate}
                        onChange={(e) => setLearningRate(Number(e.target.value) || 0.001)}
                      />
                    </div>
                    <div>
                      <Label htmlFor="hp-hs">Hidden Size</Label>
                      <Input
                        id="hp-hs"
                        type="number"
                        min={16}
                        max={128}
                        value={hiddenSize}
                        onChange={(e) => setHiddenSize(Number(e.target.value) || 48)}
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label htmlFor="ml-split">Test Split Ratio</Label>
                  <Input
                    id="ml-split"
                    type="number"
                    step={0.05}
                    min={0.1}
                    max={0.4}
                    value={testSize}
                    onChange={(e) => setTestSize(Number(e.target.value) || 0.2)}
                  />
                </div>
                <div>
                  <Label htmlFor="ml-seed">Random Seed</Label>
                  <Input
                    id="ml-seed"
                    type="number"
                    value={randomSeed}
                    onChange={(e) => setRandomSeed(Number(e.target.value) || 42)}
                  />
                </div>
              </div>

              <Button type="submit" className="w-full" disabled={trainMutation.isPending || !datasetId}>
                <Play className="w-4 h-4" />
                {trainMutation.isPending ? 'Submitting Job...' : 'Start Background Training'}
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Live Training Progress, Logs, & Learning Curves */}
        <div className="lg:col-span-7 space-y-6">
          {selectedModel ? (
            <>
              <Card>
                <CardHeader>
                  <div>
                    <CardTitle>{selectedModel.name}</CardTitle>
                    <p className="text-xs text-ws-muted mt-0.5">
                      {selectedModel.architecture.toUpperCase()} · v{selectedModel.version} · Dataset:{' '}
                      {selectedModel.dataset_name || selectedModel.dataset_id.slice(0, 8)}
                    </p>
                  </div>
                  <Badge
                    variant={
                      selectedModel.status === 'completed'
                        ? 'success'
                        : selectedModel.status === 'failed'
                          ? 'danger'
                          : 'cyan'
                    }
                  >
                    {(selectedModel.status === 'training' || selectedModel.status === 'queued') && (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    )}
                    {selectedModel.status === 'completed' && <CheckCircle2 className="w-3 h-3" />}
                    {selectedModel.status === 'failed' && <AlertCircle className="w-3 h-3" />}
                    {selectedModel.status}
                  </Badge>
                </CardHeader>
                <CardContent className="space-y-4">
                  {/* Progress Bar */}
                  <div>
                    <div className="flex justify-between text-xs mb-1.5">
                      <span className="text-ws-muted">Training Progress</span>
                      <span className="font-mono text-ws-cyan">{selectedModel.progress.toFixed(0)}%</span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-ws-bg2 overflow-hidden">
                      <div
                        className={`h-full transition-all duration-300 ${
                          selectedModel.status === 'failed'
                            ? 'bg-ws-danger'
                            : selectedModel.status === 'completed'
                              ? 'bg-ws-success'
                              : 'bg-ws-cyan'
                        }`}
                        style={{ width: `${selectedModel.progress}%` }}
                      />
                    </div>
                  </div>

                  {selectedModel.error_message && (
                    <div className="rounded-lg bg-ws-danger/10 border border-ws-danger/30 p-3 text-xs text-red-300">
                      {selectedModel.error_message}
                    </div>
                  )}

                  {selectedModel.metrics && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      {[
                        ['Accuracy', formatPercent(selectedModel.metrics.accuracy)],
                        ['Macro F1', formatPercent(selectedModel.metrics.f1_macro)],
                        ['Latency', `${selectedModel.metrics.inference_latency_ms.toFixed(2)} ms`],
                        ['Artifact Size', formatBytes(selectedModel.model_size_bytes)],
                      ].map(([k, v]) => (
                        <div key={k} className="rounded-lg bg-ws-bg2 border border-ws-border p-3">
                          <p className="text-[11px] text-ws-muted">{k}</p>
                          <p className="text-sm font-bold font-mono text-ws-text mt-1">{v}</p>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Training Logs Console */}
                  <div>
                    <div className="flex items-center gap-1.5 text-xs text-ws-muted mb-1.5">
                      <Terminal className="w-3.5 h-3.5 text-ws-cyan" />
                      Training Logs
                    </div>
                    <div className="rounded-lg bg-ws-bg border border-ws-border p-3 font-mono text-[11px] text-slate-300 max-h-44 overflow-y-auto space-y-1">
                      {(selectedModel.training_logs || []).map((line, i) => (
                        <div key={i}>{line}</div>
                      ))}
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Deep Learning Loss & Accuracy Curves */}
              {selectedModel.training_history && selectedModel.training_history.length > 0 && (
                <Card>
                  <CardHeader>
                    <CardTitle>Deep Learning Training & Validation Curves</CardTitle>
                    <Badge variant="cyan">{selectedModel.training_history.length} Epochs</Badge>
                  </CardHeader>
                  <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <p className="text-xs text-ws-muted mb-2">Cross-Entropy Loss</p>
                      <SignalChart
                        data={selectedModel.training_history}
                        xKey="epoch"
                        series={[
                          { key: 'train_loss', name: 'Train Loss', color: '#3B82F6' },
                          { key: 'val_loss', name: 'Val Loss', color: '#F59E0B', dashed: true },
                        ]}
                        height={210}
                      />
                    </div>
                    <div>
                      <p className="text-xs text-ws-muted mb-2">Classification Accuracy</p>
                      <SignalChart
                        data={selectedModel.training_history}
                        xKey="epoch"
                        series={[
                          { key: 'train_acc', name: 'Train Acc', color: '#22C55E' },
                          { key: 'val_acc', name: 'Val Acc', color: '#06B6D4', dashed: true },
                        ]}
                        height={210}
                      />
                    </div>
                  </CardContent>
                </Card>
              )}
            </>
          ) : (
            <EmptyState
              icon={<BrainCircuit className="w-6 h-6" />}
              title="No models trained yet"
              description="Configure a traditional ML classifier (Random Forest, SVM, KNN) or a PyTorch deep network (1D CNN, LSTM, CNN-LSTM) on the left and start training."
            />
          )}
        </div>
      </div>

      {/* Model Registry & Comparison Table */}
      <Card>
        <CardHeader>
          <CardTitle>Trained Models Registry & Comparison ({models.length})</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {models.length === 0 ? (
            <div className="p-6 text-center text-xs text-ws-muted">
              Trained models will appear here once training completes.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-ws-bg2/60 text-ws-muted border-b border-ws-border">
                  <tr>
                    <th className="px-4 py-3 text-left">Model</th>
                    <th className="px-4 py-3 text-left">Architecture</th>
                    <th className="px-4 py-3 text-left">Split Strategy</th>
                    <th className="px-4 py-3 text-left">Status</th>
                    <th className="px-4 py-3 text-right">Accuracy</th>
                    <th className="px-4 py-3 text-right">Macro F1</th>
                    <th className="px-4 py-3 text-right">Latency</th>
                    <th className="px-4 py-3 text-left">Created</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ws-border/60">
                  {models.map((m) => (
                    <tr
                      key={m.id}
                      onClick={() => setSelectedModelId(m.id)}
                      className={`cursor-pointer ${
                        selectedModel?.id === m.id ? 'bg-ws-accent/10' : 'hover:bg-ws-bg2/40'
                      }`}
                    >
                      <td className="px-4 py-3 font-semibold text-ws-text">
                        {m.name}
                        <span className="block text-[10px] font-normal text-ws-muted">
                          v{m.version} · {m.dataset_name || m.dataset_id.slice(0, 8)}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono uppercase text-ws-cyan">{m.architecture}</td>
                      <td className="px-4 py-3">
                        <Badge variant={m.split_strategy === 'subject_independent' ? 'success' : 'outline'}>
                          {m.split_strategy}
                        </Badge>
                      </td>
                      <td className="px-4 py-3">
                        <Badge
                          variant={
                            m.status === 'completed'
                              ? 'success'
                              : m.status === 'failed'
                                ? 'danger'
                                : 'cyan'
                          }
                        >
                          {m.status} {m.status === 'training' ? `(${m.progress.toFixed(0)}%)` : ''}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right font-mono">
                        {m.metrics ? formatPercent(m.metrics.accuracy) : '—'}
                      </td>
                      <td className="px-4 py-3 text-right font-mono">
                        {m.metrics ? formatPercent(m.metrics.f1_macro) : '—'}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-ws-muted">
                        {m.metrics ? `${m.metrics.inference_latency_ms.toFixed(2)} ms` : '—'}
                      </td>
                      <td className="px-4 py-3 text-ws-muted whitespace-nowrap">
                        {formatDate(m.created_at)}
                      </td>
                      <td className="px-4 py-3 text-right" onClick={(e) => e.stopPropagation()}>
                        <Button
                          variant="danger"
                          size="sm"
                          aria-label={`Delete ${m.name}`}
                          onClick={() => setDeleteTarget(m)}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <ConfirmDialog
        open={!!deleteTarget}
        title="Delete Model Artifact"
        description={`Delete "${deleteTarget?.name}" and remove its serialized weights from disk?`}
        confirmLabel="Delete Model"
        loading={deleteMutation.isPending}
        onConfirm={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  )
}
