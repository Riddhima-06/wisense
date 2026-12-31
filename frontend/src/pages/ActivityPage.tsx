import React, { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Activity,
  Play,
  AlertTriangle,
  ShieldAlert,
  Info,
  BrainCircuit,
} from 'lucide-react'
import { apiFetch } from '@/lib/api'
import type { Dataset, MLModelRecord, PredictionRecord } from '@/lib/types'
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  Input,
  Label,
  PageHeader,
  Select,
} from '@/components/ui'
import { SignalChart } from '@/components/charts/SignalChart'
import { useToast } from '@/context/ToastContext'
import { formatDate, formatPercent } from '@/lib/utils'

export function ActivityPage() {
  const queryClient = useQueryClient()
  const { toast } = useToast()

  const { data: models = [] } = useQuery({
    queryKey: ['models-completed'],
    queryFn: () => apiFetch<MLModelRecord[]>('/api/models?status=completed'),
  })
  const { data: datasets = [] } = useQuery({
    queryKey: ['datasets'],
    queryFn: () => apiFetch<Dataset[]>('/api/datasets'),
  })
  const { data: history = [] } = useQuery({
    queryKey: ['activity-history'],
    queryFn: () => apiFetch<PredictionRecord[]>('/api/activity/history?limit=40'),
  })

  const [modelId, setModelId] = useState('')
  const [datasetId, setDatasetId] = useState('')
  const [sampleIndex, setSampleIndex] = useState(0)
  const [confidenceThreshold, setConfidenceThreshold] = useState(0.6)
  const [anomalyThreshold, setAnomalyThreshold] = useState(0.0)
  const [latestPrediction, setLatestPrediction] = useState<PredictionRecord | null>(null)

  useEffect(() => {
    if (!modelId && models.length > 0) setModelId(models[0].id)
  }, [models, modelId])

  useEffect(() => {
    if (!datasetId && datasets.length > 0) setDatasetId(datasets[0].id)
  }, [datasets, datasetId])

  const selectedDataset = datasets.find((d) => d.id === datasetId)

  const predictMutation = useMutation({
    mutationFn: () =>
      apiFetch<PredictionRecord>('/api/activity/predict', {
        method: 'POST',
        body: JSON.stringify({
          model_id: modelId,
          dataset_id: datasetId || undefined,
          sample_index: sampleIndex,
          confidence_threshold: confidenceThreshold,
          anomaly_threshold: anomalyThreshold,
          source_mode: 'manual_inference',
        }),
      }),
    onSuccess: (res) => {
      setLatestPrediction(res)
      queryClient.invalidateQueries({ queryKey: ['activity-history'] })
      queryClient.invalidateQueries({ queryKey: ['events'] })
      queryClient.invalidateQueries({ queryKey: ['system-status'] })
      toast({
        title: `Predicted: ${res.predicted_activity}`,
        description: `Confidence: ${formatPercent(res.confidence)}${res.is_anomaly ? ' · Anomaly Flagged' : ''}`,
        variant: res.is_unknown || res.is_anomaly ? 'warning' : 'success',
      })
    },
    onError: (err) => {
      toast({
        title: 'Inference failed',
        description: err instanceof Error ? err.message : 'Error',
        variant: 'error',
      })
    },
  })

  if (models.length === 0) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Activity Recognition"
          description="Classify CSI windows with confidence gating and independent Isolation Forest anomaly scoring."
        />
        <EmptyState
          icon={<BrainCircuit className="w-6 h-6" />}
          title="No trained classification models available"
          description="Train a model on UT-HAR or your uploaded CSI dataset in AI Model Lab first. WiSense only produces predictions from genuine trained models."
          action={
            <Link to="/models">
              <Button>Go to AI Model Lab</Button>
            </Link>
          }
        />
      </div>
    )
  }

  const activePred = latestPrediction || history[0] || null

  return (
    <div className="space-y-6">
      <PageHeader
        title="Activity Recognition"
        description="Run real-model CSI classification with open-set unknown-activity gating and unsupervised anomaly scoring."
      />

      {/* Methodological Explanation Banner */}
      <div className="rounded-xl bg-ws-accent/10 border border-ws-accent/30 p-4 flex items-start gap-3 text-xs text-slate-200">
        <Info className="w-4 h-4 text-ws-cyan shrink-0 mt-0.5" />
        <div>
          <p className="font-semibold text-ws-text">
            Why Confidence Thresholding and Anomaly Detection Are Separate Mechanisms
          </p>
          <p className="text-ws-muted mt-1 leading-relaxed">
            A <strong className="text-ws-text">confidence threshold</strong> rejects low-margin classifier
            probabilities (marking uncertain predictions as <em>Unknown Activity</em>). However, neural
            networks and SVMs can still emit overconfident probabilities on out-of-distribution RF interference.
            WiSense therefore pairs classification with an independent unsupervised{' '}
            <strong className="text-ws-text">Isolation Forest anomaly score</strong> fitted strictly on
            training CSI features to flag unfamiliar signal patterns even when classifier confidence is high.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Controls */}
        <Card className="lg:col-span-4">
          <CardHeader>
            <CardTitle>Inference Configuration</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <Label htmlFor="act-model">Trained Model</Label>
              <Select id="act-model" value={modelId} onChange={(e) => setModelId(e.target.value)}>
                {models.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.architecture.toUpperCase()})
                  </option>
                ))}
              </Select>
            </div>

            <div>
              <Label htmlFor="act-ds">Source CSI Dataset</Label>
              <Select id="act-ds" value={datasetId} onChange={(e) => setDatasetId(e.target.value)}>
                {datasets.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name} ({d.sample_count} windows)
                  </option>
                ))}
              </Select>
            </div>

            <div>
              <Label htmlFor="act-idx">CSI Window Sample Index</Label>
              <Input
                id="act-idx"
                type="number"
                min={0}
                max={Math.max(0, (selectedDataset?.sample_count || 1) - 1)}
                value={sampleIndex}
                onChange={(e) => setSampleIndex(Number(e.target.value) || 0)}
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <Label htmlFor="act-conf" className="mb-0">
                  Confidence Threshold (Unknown Gating)
                </Label>
                <span className="font-mono text-ws-cyan">{(confidenceThreshold * 100).toFixed(0)}%</span>
              </div>
              <input
                id="act-conf"
                type="range"
                min={0.2}
                max={0.95}
                step={0.05}
                value={confidenceThreshold}
                onChange={(e) => setConfidenceThreshold(Number(e.target.value))}
                className="w-full accent-ws-cyan"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <Label htmlFor="act-anom" className="mb-0">
                  IsolationForest Anomaly Threshold
                </Label>
                <span className="font-mono text-ws-accent">{anomalyThreshold.toFixed(2)}</span>
              </div>
              <input
                id="act-anom"
                type="range"
                min={-0.3}
                max={0.2}
                step={0.02}
                value={anomalyThreshold}
                onChange={(e) => setAnomalyThreshold(Number(e.target.value))}
                className="w-full accent-ws-accent"
              />
            </div>

            <Button
              className="w-full"
              onClick={() => predictMutation.mutate()}
              disabled={!modelId || predictMutation.isPending}
            >
              <Play className="w-4 h-4" />
              {predictMutation.isPending ? 'Running Inference...' : 'Classify CSI Window'}
            </Button>
          </CardContent>
        </Card>

        {/* Active Prediction Result */}
        <div className="lg:col-span-8 space-y-6">
          {activePred ? (
            <>
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Activity className="w-4 h-4 text-ws-cyan" />
                    Classification Output
                  </CardTitle>
                  <span className="text-xs text-ws-muted">{formatDate(activePred.created_at)}</span>
                </CardHeader>
                <CardContent className="space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl bg-ws-bg2 border border-ws-border p-4">
                    <div>
                      <p className="text-[11px] uppercase tracking-wider text-ws-muted">
                        Predicted Activity
                      </p>
                      <div className="flex items-center gap-2.5 mt-1 flex-wrap">
                        <span className="text-2xl font-bold text-ws-text">
                          {activePred.predicted_activity}
                        </span>
                        {activePred.is_unknown && <Badge variant="warning">Below Confidence Gate</Badge>}
                        {activePred.is_anomaly && <Badge variant="danger">Anomaly Flagged</Badge>}
                        {activePred.predicted_activity.toLowerCase() === 'fall' && (
                          <Badge variant="danger">EXPERIMENTAL — NOT MEDICAL GRADE</Badge>
                        )}
                      </div>
                      {activePred.is_unknown && (
                        <p className="text-xs text-amber-300 mt-1">
                          Top raw class was "{activePred.raw_top_activity}" at{' '}
                          {formatPercent(activePred.confidence)} (threshold{' '}
                          {formatPercent(activePred.confidence_threshold)}).
                        </p>
                      )}
                    </div>
                    <div className="flex gap-4">
                      <div className="text-right">
                        <p className="text-[11px] text-ws-muted">Confidence</p>
                        <p className="text-xl font-bold font-mono text-ws-cyan">
                          {formatPercent(activePred.confidence)}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-[11px] text-ws-muted">Anomaly Score</p>
                        <p
                          className={`text-xl font-bold font-mono ${
                            activePred.is_anomaly ? 'text-ws-danger' : 'text-ws-success'
                          }`}
                        >
                          {activePred.anomaly_score !== null ? activePred.anomaly_score.toFixed(3) : 'N/A'}
                        </p>
                      </div>
                    </div>
                  </div>

                  {activePred.anomaly_explanation && (
                    <div
                      className={`flex items-start gap-2 rounded-lg border p-3 text-xs ${
                        activePred.is_anomaly
                          ? 'bg-ws-danger/10 border-ws-danger/30 text-red-200'
                          : 'bg-ws-bg2/60 border-ws-border text-ws-muted'
                      }`}
                    >
                      {activePred.is_anomaly ? (
                        <ShieldAlert className="w-4 h-4 text-ws-danger shrink-0 mt-0.5" />
                      ) : (
                        <AlertTriangle className="w-4 h-4 text-ws-cyan shrink-0 mt-0.5" />
                      )}
                      <span>{activePred.anomaly_explanation}</span>
                    </div>
                  )}

                  {/* Class Probability Bars */}
                  <div>
                    <p className="text-xs font-semibold text-ws-text mb-2.5">Class Probabilities</p>
                    <div className="space-y-2">
                      {Object.entries(activePred.class_probabilities)
                        .sort((a, b) => b[1] - a[1])
                        .map(([cls, prob]) => (
                          <div key={cls} className="space-y-1">
                            <div className="flex justify-between text-xs">
                              <span className="text-ws-text">{cls}</span>
                              <span className="font-mono text-ws-muted">{formatPercent(prob)}</span>
                            </div>
                            <div className="h-2 rounded-full bg-ws-bg2 overflow-hidden">
                              <div
                                className="h-full rounded-full bg-gradient-to-r from-ws-accent to-ws-cyan"
                                style={{ width: `${Math.min(100, prob * 100)}%` }}
                              />
                            </div>
                          </div>
                        ))}
                    </div>
                  </div>

                  {activePred.signal_preview && activePred.signal_preview.length > 0 && (
                    <div>
                      <p className="text-xs font-semibold text-ws-text mb-2">Input CSI Window Mean Amplitude</p>
                      <SignalChart
                        data={activePred.signal_preview}
                        series={[{ key: 'value', name: 'Mean Amplitude', color: '#06B6D4' }]}
                        height={180}
                      />
                    </div>
                  )}
                </CardContent>
              </Card>
            </>
          ) : (
            <EmptyState
              icon={<Activity className="w-6 h-6" />}
              title="Run your first activity classification"
              description="Select a trained model and CSI sample window on the left to inspect class probabilities, confidence gating, and Isolation Forest anomaly scoring."
            />
          )}
        </div>
      </div>

      {/* Prediction History */}
      <Card>
        <CardHeader>
          <CardTitle>Prediction History ({history.length})</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {history.length === 0 ? (
            <div className="p-6 text-center text-xs text-ws-muted">No predictions recorded yet.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-ws-bg2/60 text-ws-muted border-b border-ws-border">
                  <tr>
                    <th className="px-4 py-2.5 text-left">Predicted Activity</th>
                    <th className="px-4 py-2.5 text-left">Model</th>
                    <th className="px-4 py-2.5 text-right">Confidence</th>
                    <th className="px-4 py-2.5 text-right">Anomaly Score</th>
                    <th className="px-4 py-2.5 text-left">Flags</th>
                    <th className="px-4 py-2.5 text-left">Source</th>
                    <th className="px-4 py-2.5 text-right">Timestamp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ws-border/60">
                  {history.map((p) => (
                    <tr
                      key={p.id}
                      onClick={() => setLatestPrediction(p)}
                      className="hover:bg-ws-bg2/40 cursor-pointer"
                    >
                      <td className="px-4 py-2.5 font-semibold text-ws-text">{p.predicted_activity}</td>
                      <td className="px-4 py-2.5 text-ws-muted">{p.model_name || p.model_id.slice(0, 8)}</td>
                      <td className="px-4 py-2.5 text-right font-mono text-ws-cyan">
                        {formatPercent(p.confidence)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono">
                        {p.anomaly_score !== null ? p.anomaly_score.toFixed(3) : '—'}
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="flex gap-1">
                          {p.is_unknown && <Badge variant="warning">Unknown</Badge>}
                          {p.is_anomaly && <Badge variant="danger">Anomaly</Badge>}
                          {!p.is_unknown && !p.is_anomaly && <Badge variant="success">Nominal</Badge>}
                        </div>
                      </td>
                      <td className="px-4 py-2.5 text-ws-muted">{p.source_mode}</td>
                      <td className="px-4 py-2.5 text-right text-ws-muted">{formatDate(p.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
