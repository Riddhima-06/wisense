import React, { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { FlaskConical, Play, Trash2, Eye, FileText, Database } from 'lucide-react'
import { apiDownload, apiFetch } from '@/lib/api'
import type { Dataset, ExperimentRecord, MLModelRecord, PreprocessingConfig } from '@/lib/types'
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
  Textarea,
} from '@/components/ui'
import { useToast } from '@/context/ToastContext'
import { formatDate, formatPercent } from '@/lib/utils'

export function ExperimentsPage() {
  const queryClient = useQueryClient()
  const { toast } = useToast()

  const { data: datasets = [] } = useQuery({
    queryKey: ['datasets'],
    queryFn: () => apiFetch<Dataset[]>('/api/datasets'),
  })
  const { data: prepConfigs = [] } = useQuery({
    queryKey: ['processing-configs'],
    queryFn: () => apiFetch<PreprocessingConfig[]>('/api/processing'),
  })
  const { data: experiments = [] } = useQuery({
    queryKey: ['experiments'],
    queryFn: () => apiFetch<ExperimentRecord[]>('/api/experiments'),
    refetchInterval: (q) =>
      (q.state.data || []).some((e) => e.status === 'queued' || e.status === 'running')
        ? 1800
        : 12000,
  })

  const [name, setName] = useState('UT-HAR Baseline Study')
  const [description, setDescription] = useState('')
  const [datasetId, setDatasetId] = useState('')
  const [prepId, setPrepId] = useState('')
  const [architecture, setArchitecture] = useState<MLModelRecord['architecture']>('random_forest')
  const [randomSeed, setRandomSeed] = useState(42)
  const [testSize, setTestSize] = useState(0.2)
  const [notes, setNotes] = useState('')
  const [deleteTarget, setDeleteTarget] = useState<ExperimentRecord | null>(null)

  useEffect(() => {
    if (!datasetId && datasets.length > 0) setDatasetId(datasets[0].id)
  }, [datasets, datasetId])

  const createMutation = useMutation({
    mutationFn: () =>
      apiFetch<ExperimentRecord>('/api/experiments', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          description: description.trim() || undefined,
          dataset_id: datasetId,
          model_architecture: architecture,
          preprocessing_config_id: prepId || undefined,
          random_seed: randomSeed,
          test_size: testSize,
          notes: notes.trim() || undefined,
          run_immediately: true,
        }),
      }),
    onSuccess: (exp) => {
      queryClient.invalidateQueries({ queryKey: ['experiments'] })
      queryClient.invalidateQueries({ queryKey: ['models'] })
      queryClient.invalidateQueries({ queryKey: ['system-status'] })
      toast({
        title: 'Experiment created & queued',
        description: `ID: ${exp.id.slice(0, 8)} (${exp.model_architecture.toUpperCase()})`,
        variant: 'success',
      })
    },
    onError: (err) => {
      toast({
        title: 'Failed to create experiment',
        description: err instanceof Error ? err.message : 'Error',
        variant: 'error',
      })
    },
  })

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/experiments/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['experiments'] })
      setDeleteTarget(null)
      toast({ title: 'Experiment deleted', variant: 'info' })
    },
  })

  if (datasets.length === 0) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Research Experiments"
          description="Reproducible CSI activity recognition experiment tracking, comparison, and PDF reporting."
        />
        <EmptyState
          icon={<Database className="w-6 h-6" />}
          title="Upload a CSI dataset first"
          description="Experiments bind a dataset, preprocessing configuration, model architecture, and seed into a reproducible record."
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
        title="Research Experiments"
        description="Track every dataset, preprocessing configuration, seed, and evaluation result under a unique experiment ID."
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Card className="lg:col-span-4">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FlaskConical className="w-4 h-4 text-ws-cyan" />
              New Research Experiment
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={(e) => {
                e.preventDefault()
                if (!name.trim()) return
                createMutation.mutate()
              }}
              className="space-y-3.5"
            >
              <div>
                <Label htmlFor="exp-name">Experiment Name</Label>
                <Input id="exp-name" value={name} onChange={(e) => setName(e.target.value)} required />
              </div>
              <div>
                <Label htmlFor="exp-ds">Dataset</Label>
                <Select id="exp-ds" value={datasetId} onChange={(e) => setDatasetId(e.target.value)}>
                  {datasets.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <Label htmlFor="exp-prep">Saved Preprocessing Config (optional)</Label>
                <Select id="exp-prep" value={prepId} onChange={(e) => setPrepId(e.target.value)}>
                  <option value="">Default Butterworth + IQR + Z-Score</option>
                  {prepConfigs.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.filter_type} / {c.normalization})
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <Label htmlFor="exp-arch">Model Architecture</Label>
                <Select
                  id="exp-arch"
                  value={architecture}
                  onChange={(e) => setArchitecture(e.target.value as MLModelRecord['architecture'])}
                >
                  <option value="random_forest">Random Forest</option>
                  <option value="svm">SVM</option>
                  <option value="knn">KNN</option>
                  <option value="cnn_1d">1D CNN (PyTorch)</option>
                  <option value="lstm">LSTM (PyTorch)</option>
                  <option value="cnn_lstm">CNN-LSTM (PyTorch)</option>
                </Select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label htmlFor="exp-seed">Seed</Label>
                  <Input
                    id="exp-seed"
                    type="number"
                    value={randomSeed}
                    onChange={(e) => setRandomSeed(Number(e.target.value) || 42)}
                  />
                </div>
                <div>
                  <Label htmlFor="exp-test">Test Ratio</Label>
                  <Input
                    id="exp-test"
                    type="number"
                    step={0.05}
                    min={0.1}
                    max={0.4}
                    value={testSize}
                    onChange={(e) => setTestSize(Number(e.target.value) || 0.2)}
                  />
                </div>
              </div>
              <div>
                <Label htmlFor="exp-desc">Hypothesis / Notes</Label>
                <Textarea
                  id="exp-desc"
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Compare Butterworth filtering + Random Forest vs 1D-CNN on subject hold-out"
                />
              </div>
              <Button type="submit" className="w-full" disabled={createMutation.isPending}>
                <Play className="w-4 h-4" />
                {createMutation.isPending ? 'Creating & Running...' : 'Create & Run Experiment'}
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card className="lg:col-span-8">
          <CardHeader>
            <CardTitle>Experiment Runs ({experiments.length})</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            {experiments.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  icon={<FlaskConical className="w-6 h-6" />}
                  title="No experiments recorded yet"
                  description="Create your first reproducible CSI experiment on the left to train, benchmark, and generate PDF research reports."
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-ws-bg2/60 text-ws-muted border-b border-ws-border">
                    <tr>
                      <th className="px-4 py-3 text-left">Experiment / ID</th>
                      <th className="px-4 py-3 text-left">Model</th>
                      <th className="px-4 py-3 text-left">Status</th>
                      <th className="px-4 py-3 text-right">Accuracy</th>
                      <th className="px-4 py-3 text-right">Macro F1</th>
                      <th className="px-4 py-3 text-left">Created</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-ws-border/60">
                    {experiments.map((exp) => (
                      <tr key={exp.id} className="hover:bg-ws-bg2/40">
                        <td className="px-4 py-3">
                          <Link
                            to={`/experiments/${exp.id}`}
                            className="font-semibold text-ws-text hover:text-ws-cyan block"
                          >
                            {exp.name}
                          </Link>
                          <span className="font-mono text-[10px] text-ws-muted">
                            {exp.id.slice(0, 8)} · seed={exp.random_seed}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-mono uppercase text-ws-cyan">
                          {exp.model_architecture}
                        </td>
                        <td className="px-4 py-3">
                          <Badge
                            variant={
                              exp.status === 'completed'
                                ? 'success'
                                : exp.status === 'failed'
                                  ? 'danger'
                                  : 'cyan'
                            }
                          >
                            {exp.status}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 text-right font-mono">
                          {exp.metrics ? formatPercent(exp.metrics.accuracy) : '—'}
                        </td>
                        <td className="px-4 py-3 text-right font-mono">
                          {exp.metrics ? formatPercent(exp.metrics.f1_macro) : '—'}
                        </td>
                        <td className="px-4 py-3 text-ws-muted whitespace-nowrap">
                          {formatDate(exp.created_at)}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex gap-1.5">
                            <Link to={`/experiments/${exp.id}`}>
                              <Button variant="secondary" size="sm">
                                <Eye className="w-3.5 h-3.5" />
                              </Button>
                            </Link>
                            <Button
                              variant="outline"
                              size="sm"
                              aria-label="Export PDF report"
                              onClick={() =>
                                apiDownload(
                                  `/api/experiments/${exp.id}/report/pdf`,
                                  `wisense_exp_${exp.id.slice(0, 8)}.pdf`
                                )
                              }
                            >
                              <FileText className="w-3.5 h-3.5" />
                            </Button>
                            <Button
                              variant="danger"
                              size="sm"
                              aria-label={`Delete ${exp.name}`}
                              onClick={() => setDeleteTarget(exp)}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <ConfirmDialog
        open={!!deleteTarget}
        title="Delete Experiment"
        description={`Remove experiment "${deleteTarget?.name}" (${deleteTarget?.id.slice(0, 8)})?`}
        confirmLabel="Delete"
        loading={deleteMutation.isPending}
        onConfirm={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  )
}
