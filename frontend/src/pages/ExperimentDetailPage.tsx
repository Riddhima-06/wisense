import React from 'react'
import { Link, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, FileText, FlaskConical, Terminal } from 'lucide-react'
import { apiDownload, apiFetch } from '@/lib/api'
import type { ExperimentRecord, MLModelRecord } from '@/lib/types'
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  PageHeader,
  Skeleton,
} from '@/components/ui'
import { ConfusionMatrix } from '@/components/charts/ConfusionMatrix'
import { formatDate, formatPercent } from '@/lib/utils'

export function ExperimentDetailPage() {
  const { id } = useParams<{ id: string }>()

  const { data: exp, isLoading } = useQuery({
    queryKey: ['experiment', id],
    queryFn: () => apiFetch<ExperimentRecord>(`/api/experiments/${id}`),
    enabled: !!id,
    refetchInterval: (q) =>
      q.state.data && (q.state.data.status === 'queued' || q.state.data.status === 'running')
        ? 1800
        : false,
  })

  const { data: model } = useQuery({
    queryKey: ['model', exp?.model_id],
    queryFn: () => apiFetch<MLModelRecord>(`/api/models/${exp!.model_id}`),
    enabled: !!exp?.model_id,
    refetchInterval: (q) =>
      q.state.data && (q.state.data.status === 'queued' || q.state.data.status === 'training')
        ? 1800
        : false,
  })

  const { data: allExperiments = [] } = useQuery({
    queryKey: ['experiments'],
    queryFn: () => apiFetch<ExperimentRecord[]>('/api/experiments'),
  })

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-14 w-full" />
        <Skeleton className="h-80 w-full" />
      </div>
    )
  }

  if (!exp) {
    return (
      <EmptyState
        icon={<FlaskConical className="w-6 h-6" />}
        title="Experiment not found"
        description="This experiment ID does not exist."
        action={
          <Link to="/experiments">
            <Button>Back to Experiments</Button>
          </Link>
        }
      />
    )
  }

  const peerExperiments = allExperiments.filter((e) => e.id !== exp.id && e.metrics).slice(0, 5)

  return (
    <div className="space-y-6">
      <PageHeader
        title={exp.name}
        description={exp.description || `Experiment ID: ${exp.id}`}
        badge={
          <Badge
            variant={
              exp.status === 'completed' ? 'success' : exp.status === 'failed' ? 'danger' : 'cyan'
            }
          >
            {exp.status}
          </Badge>
        }
        actions={
          <>
            <Link to="/experiments">
              <Button variant="outline" size="sm">
                <ArrowLeft className="w-3.5 h-3.5" />
                All Experiments
              </Button>
            </Link>
            <Button
              variant="primary"
              size="sm"
              onClick={() =>
                apiDownload(
                  `/api/experiments/${exp.id}/report/pdf`,
                  `wisense_experiment_${exp.id.slice(0, 8)}.pdf`
                )
              }
            >
              <FileText className="w-3.5 h-3.5" />
              Export PDF Report
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Experiment Metadata</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5 text-xs">
            {[
              ['Experiment ID', exp.id],
              ['Dataset', exp.dataset_name || exp.dataset_id],
              ['Architecture', exp.model_architecture.toUpperCase()],
              ['Random Seed', String(exp.random_seed)],
              ['Test Ratio', String(exp.test_size)],
              ['Created', formatDate(exp.created_at)],
              ['Completed', formatDate(exp.completed_at)],
            ].map(([k, v]) => (
              <div key={k} className="flex justify-between gap-2 border-b border-ws-border/50 pb-1.5">
                <span className="text-ws-muted">{k}</span>
                <span className="font-mono text-ws-text text-right truncate max-w-[200px]">{v}</span>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Preprocessing & Parameters</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div>
              <p className="text-[11px] text-ws-muted mb-1">Preprocessing Config</p>
              <pre className="rounded-lg bg-ws-bg border border-ws-border p-2.5 font-mono text-[11px] overflow-x-auto text-slate-300">
                {JSON.stringify(exp.preprocessing_config, null, 2)}
              </pre>
            </div>
            <div>
              <p className="text-[11px] text-ws-muted mb-1">Hyperparameters</p>
              <pre className="rounded-lg bg-ws-bg border border-ws-border p-2.5 font-mono text-[11px] overflow-x-auto text-slate-300">
                {JSON.stringify(exp.hyperparameters, null, 2)}
              </pre>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-1.5">
              <Terminal className="w-4 h-4 text-ws-cyan" />
              Training Logs
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="rounded-lg bg-ws-bg border border-ws-border p-3 font-mono text-[11px] text-slate-300 max-h-56 overflow-y-auto space-y-1">
              {(model?.training_logs || ['No logs recorded yet.']).map((line, idx) => (
                <div key={idx}>{line}</div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      {exp.metrics && (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            {[
              ['Accuracy', formatPercent(exp.metrics.accuracy)],
              ['Macro Precision', formatPercent(exp.metrics.precision_macro)],
              ['Macro Recall', formatPercent(exp.metrics.recall_macro)],
              ['Macro F1', formatPercent(exp.metrics.f1_macro)],
              ['Latency', `${exp.metrics.inference_latency_ms.toFixed(2)} ms`],
            ].map(([k, v]) => (
              <Card key={k}>
                <CardContent className="p-4">
                  <p className="text-[11px] text-ws-muted">{k}</p>
                  <p className="text-lg font-bold font-mono text-ws-cyan mt-1">{v}</p>
                </CardContent>
              </Card>
            ))}
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Confusion Matrix</CardTitle>
              <Badge variant="outline">{exp.metrics.split_strategy}</Badge>
            </CardHeader>
            <CardContent>
              <ConfusionMatrix
                matrix={exp.metrics.confusion_matrix}
                classes={exp.metrics.classes}
              />
            </CardContent>
          </Card>
        </>
      )}

      {/* Comparison with Previous Experiments */}
      {peerExperiments.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Comparison with Previous Experiments</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-ws-bg2/60 text-ws-muted border-b border-ws-border">
                  <tr>
                    <th className="px-4 py-2.5 text-left">Experiment</th>
                    <th className="px-4 py-2.5 text-left">Model</th>
                    <th className="px-4 py-2.5 text-right">Accuracy</th>
                    <th className="px-4 py-2.5 text-right">Macro F1</th>
                    <th className="px-4 py-2.5 text-right">Delta vs Current</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ws-border/60">
                  {peerExperiments.map((peer) => {
                    const diff =
                      exp.metrics && peer.metrics
                        ? (exp.metrics.accuracy - peer.metrics.accuracy) * 100
                        : null
                    return (
                      <tr key={peer.id}>
                        <td className="px-4 py-2.5 font-medium">
                          <Link
                            to={`/experiments/${peer.id}`}
                            className="text-ws-text hover:text-ws-cyan"
                          >
                            {peer.name}
                          </Link>
                        </td>
                        <td className="px-4 py-2.5 font-mono uppercase text-ws-muted">
                          {peer.model_architecture}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono">
                          {formatPercent(peer.metrics?.accuracy)}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono">
                          {formatPercent(peer.metrics?.f1_macro)}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono">
                          {diff !== null ? (
                            <span className={diff >= 0 ? 'text-ws-success' : 'text-ws-danger'}>
                              {diff >= 0 ? '+' : ''}
                              {diff.toFixed(1)}%
                            </span>
                          ) : (
                            '—'
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
