import React, { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  BarChart3,
  Download,
  FileText,
  AlertTriangle,
  Sparkles,
  BrainCircuit,
} from 'lucide-react'
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts'
import { apiDownload, apiFetch } from '@/lib/api'
import type { Dataset, ExperimentRecord, ExplainabilityResult, MLModelRecord } from '@/lib/types'
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  Label,
  PageHeader,
  Select,
} from '@/components/ui'
import { ConfusionMatrix } from '@/components/charts/ConfusionMatrix'
import { useToast } from '@/context/ToastContext'
import { formatBytes, formatPercent } from '@/lib/utils'

export function AnalyticsPage() {
  const { toast } = useToast()

  const { data: models = [] } = useQuery({
    queryKey: ['models'],
    queryFn: () => apiFetch<MLModelRecord[]>('/api/models?status=completed'),
  })
  const { data: datasets = [] } = useQuery({
    queryKey: ['datasets'],
    queryFn: () => apiFetch<Dataset[]>('/api/datasets'),
  })
  const { data: experiments = [] } = useQuery({
    queryKey: ['experiments'],
    queryFn: () => apiFetch<ExperimentRecord[]>('/api/experiments'),
  })

  const [datasetFilter, setDatasetFilter] = useState('')
  const [archFilter, setArchFilter] = useState('')
  const [selectedModelId, setSelectedModelId] = useState('')

  const filteredModels = useMemo(
    () =>
      models.filter((m) => {
        if (datasetFilter && m.dataset_id !== datasetFilter) return false
        if (archFilter && m.architecture !== archFilter) return false
        return m.status === 'completed' && !!m.metrics
      }),
    [models, datasetFilter, archFilter]
  )

  useEffect(() => {
    if (filteredModels.length > 0 && !filteredModels.some((m) => m.id === selectedModelId)) {
      setSelectedModelId(filteredModels[0].id)
    }
  }, [filteredModels, selectedModelId])

  const selectedModel = filteredModels.find((m) => m.id === selectedModelId) || null
  const matchingExp = experiments.find((e) => e.model_id === selectedModel?.id) || null

  const { data: explain } = useQuery({
    queryKey: ['model-explain', selectedModel?.id],
    queryFn: () => apiFetch<ExplainabilityResult>(`/api/models/${selectedModel!.id}/explain`),
    enabled: !!selectedModel?.id,
  })

  if (models.length === 0) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Model Performance & Explainability"
          description="Quantitative evaluation metrics, confusion matrices, model comparisons, and SHAP/feature attributions."
        />
        <EmptyState
          icon={<BarChart3 className="w-6 h-6" />}
          title="No trained models evaluated yet"
          description="WiSense never invents metrics. Train at least one classifier in AI Model Lab or run a Research Experiment to view confusion matrices, F1 scores, ROC-AUC, and explainability."
          action={
            <Link to="/models">
              <Button>
                <BrainCircuit className="w-4 h-4" />
                Open AI Model Lab
              </Button>
            </Link>
          }
        />
      </div>
    )
  }

  const metrics = selectedModel?.metrics || null
  const comparisonData = filteredModels.map((m) => ({
    name: m.name.length > 18 ? `${m.name.slice(0, 16)}…` : m.name,
    Accuracy: Number(((m.metrics?.accuracy || 0) * 100).toFixed(1)),
    MacroF1: Number(((m.metrics?.f1_macro || 0) * 100).toFixed(1)),
    WeightedF1: Number(((m.metrics?.f1_weighted || 0) * 100).toFixed(1)),
  }))

  return (
    <div className="space-y-6">
      <PageHeader
        title="Model Performance & Explainability"
        description="Inspect genuine held-out evaluation metrics, latency profiles, and feature/SHAP attributions."
        actions={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={async () => {
                await apiDownload('/api/experiments/export/csv', 'wisense_model_metrics.csv')
                toast({ title: 'Exported metrics CSV', variant: 'success' })
              }}
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </Button>
            {matchingExp && (
              <Button
                variant="primary"
                size="sm"
                onClick={async () => {
                  await apiDownload(
                    `/api/experiments/${matchingExp.id}/report/pdf`,
                    `wisense_report_${matchingExp.id.slice(0, 8)}.pdf`
                  )
                  toast({ title: 'Exported PDF report', variant: 'success' })
                }}
              >
                <FileText className="w-3.5 h-3.5" />
                Export PDF Report
              </Button>
            )}
          </>
        }
      />

      {/* Filter Bar */}
      <Card>
        <CardContent className="p-4 grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <Label htmlFor="an-ds">Filter by Dataset</Label>
            <Select id="an-ds" value={datasetFilter} onChange={(e) => setDatasetFilter(e.target.value)}>
              <option value="">All Datasets</option>
              {datasets.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="an-arch">Filter by Architecture</Label>
            <Select id="an-arch" value={archFilter} onChange={(e) => setArchFilter(e.target.value)}>
              <option value="">All Architectures</option>
              <option value="random_forest">Random Forest</option>
              <option value="svm">SVM</option>
              <option value="knn">KNN</option>
              <option value="cnn_1d">1D CNN</option>
              <option value="lstm">LSTM</option>
              <option value="cnn_lstm">CNN-LSTM</option>
            </Select>
          </div>
          <div>
            <Label htmlFor="an-model">Selected Model</Label>
            <Select
              id="an-model"
              value={selectedModelId}
              onChange={(e) => setSelectedModelId(e.target.value)}
            >
              {filteredModels.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} ({m.architecture.toUpperCase()})
                </option>
              ))}
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* Model Comparison Chart */}
      {comparisonData.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Cross-Model Performance Comparison</CardTitle>
            <Badge variant="outline">{comparisonData.length} Evaluated Model(s)</Badge>
          </CardHeader>
          <CardContent>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={comparisonData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1E2D44" />
                  <XAxis dataKey="name" stroke="#94A3B8" tick={{ fontSize: 11, fill: '#94A3B8' }} />
                  <YAxis domain={[0, 100]} stroke="#94A3B8" tick={{ fontSize: 11, fill: '#94A3B8' }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#101827',
                      borderColor: '#1E2D44',
                      borderRadius: '0.65rem',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Bar dataKey="Accuracy" fill="#3B82F6" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="MacroF1" name="Macro F1" fill="#06B6D4" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="WeightedF1" name="Weighted F1" fill="#22C55E" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      )}

      {selectedModel && metrics && (
        <>
          {/* Methodology Warning / Split Strategy */}
          {metrics.evaluation_warning && (
            <div
              className={`flex items-start gap-2.5 rounded-xl border p-4 text-xs ${
                metrics.split_strategy === 'subject_independent'
                  ? 'bg-ws-success/10 border-ws-success/30 text-emerald-200'
                  : 'bg-ws-warning/10 border-ws-warning/30 text-amber-200'
              }`}
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">
                  Evaluation Split Strategy: {metrics.split_strategy} (Train: {metrics.train_samples}, Test:{' '}
                  {metrics.test_samples})
                </p>
                <p className="mt-0.5 opacity-90">{metrics.evaluation_warning}</p>
              </div>
            </div>
          )}

          {/* Metric KPIs */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
            {[
              ['Accuracy', formatPercent(metrics.accuracy)],
              ['Macro Precision', formatPercent(metrics.precision_macro)],
              ['Macro Recall', formatPercent(metrics.recall_macro)],
              ['Macro F1', formatPercent(metrics.f1_macro)],
              ['Weighted F1', formatPercent(metrics.f1_weighted)],
              ['ROC-AUC (OvR)', metrics.roc_auc_ovr !== null ? metrics.roc_auc_ovr.toFixed(4) : 'N/A'],
              ['Latency', `${metrics.inference_latency_ms.toFixed(2)} ms`],
              ['Model Size', formatBytes(selectedModel.model_size_bytes)],
            ].map(([label, val]) => (
              <Card key={label}>
                <CardContent className="p-3.5">
                  <p className="text-[10px] uppercase tracking-wider text-ws-muted">{label}</p>
                  <p className="text-base font-bold font-mono text-ws-cyan mt-1">{val}</p>
                </CardContent>
              </Card>
            ))}
          </div>

          {/* Confusion Matrix & Per-Class Performance */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <Card className="lg:col-span-7">
              <CardHeader>
                <CardTitle>Confusion Matrix — {selectedModel.name}</CardTitle>
                <Badge variant="outline">Held-Out Test Fold</Badge>
              </CardHeader>
              <CardContent>
                <ConfusionMatrix matrix={metrics.confusion_matrix} classes={metrics.classes} />
              </CardContent>
            </Card>

            <Card className="lg:col-span-5">
              <CardHeader>
                <CardTitle>Per-Class Performance</CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead className="bg-ws-bg2/70 text-ws-muted border-b border-ws-border">
                      <tr>
                        <th className="px-4 py-2.5 text-left">Class</th>
                        <th className="px-3 py-2.5 text-right">Prec</th>
                        <th className="px-3 py-2.5 text-right">Rec</th>
                        <th className="px-3 py-2.5 text-right">F1</th>
                        <th className="px-4 py-2.5 text-right">Support</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-ws-border/60">
                      {Object.entries(metrics.per_class || {}).map(([cls, vals]) => (
                        <tr key={cls}>
                          <td className="px-4 py-2.5 font-medium text-ws-text">{cls}</td>
                          <td className="px-3 py-2.5 text-right font-mono">{formatPercent(vals.precision)}</td>
                          <td className="px-3 py-2.5 text-right font-mono">{formatPercent(vals.recall)}</td>
                          <td className="px-3 py-2.5 text-right font-mono text-ws-cyan">{formatPercent(vals.f1)}</td>
                          <td className="px-4 py-2.5 text-right font-mono text-ws-muted">{vals.support}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {metrics.roc_auc_note && (
                  <p className="px-4 py-3 text-[11px] text-ws-muted border-t border-ws-border/70">
                    ROC-AUC note: {metrics.roc_auc_note}
                  </p>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Explainability & Limitations */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-ws-cyan" />
                Model Explainability & Feature Attributions
              </CardTitle>
              <Badge variant="cyan">{explain?.method || 'Loading...'}</Badge>
            </CardHeader>
            <CardContent className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7">
                {explain && explain.features.length > 0 ? (
                  <div className="h-72">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={explain.features.slice(0, 12)}
                        layout="vertical"
                        margin={{ left: 32, right: 16 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#1E2D44" />
                        <XAxis type="number" stroke="#94A3B8" tick={{ fontSize: 10 }} />
                        <YAxis
                          dataKey="feature"
                          type="category"
                          stroke="#94A3B8"
                          tick={{ fontSize: 10 }}
                          width={130}
                        />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: '#101827',
                            borderColor: '#1E2D44',
                            borderRadius: '0.65rem',
                            fontSize: '12px',
                          }}
                        />
                        <Legend wrapperStyle={{ fontSize: '11px' }} />
                        <Bar dataKey="importance" name="Importance" fill="#3B82F6" radius={[0, 4, 4, 0]} />
                        {explain.features.some((f) => f.shap_mean_abs !== null && f.shap_mean_abs !== undefined) && (
                          <Bar
                            dataKey="shap_mean_abs"
                            name="Mean |SHAP|"
                            fill="#06B6D4"
                            radius={[0, 4, 4, 0]}
                          />
                        )}
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <p className="text-xs text-ws-muted">No feature attributions available for this model.</p>
                )}
              </div>

              <div className="lg:col-span-5 space-y-3">
                <div className="rounded-xl bg-ws-bg2 border border-ws-border p-4">
                  <p className="text-xs font-semibold text-ws-text">Methodology</p>
                  <p className="text-xs text-ws-muted mt-1 leading-relaxed">
                    {explain?.note || 'Evaluating attributions on held-out CSI test samples.'}
                  </p>
                </div>
                <div className="rounded-xl bg-ws-warning/10 border border-ws-warning/30 p-4">
                  <p className="text-xs font-semibold text-amber-200 flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 text-ws-warning" />
                    Limitations of Explainability Methods
                  </p>
                  <ul className="mt-2 space-y-1.5 text-[11px] text-amber-100/90 list-disc pl-4">
                    {(explain?.limitations || []).map((lim, i) => (
                      <li key={i}>{lim}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  )
}
