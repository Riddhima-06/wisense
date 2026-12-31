import React, { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  ArrowLeft,
  Sliders,
  BrainCircuit,
  AlertTriangle,
  CheckCircle2,
  Database,
} from 'lucide-react'
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts'
import { apiFetch } from '@/lib/api'
import type { Dataset, DatasetPreview } from '@/lib/types'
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
  Skeleton,
} from '@/components/ui'
import { SignalChart } from '@/components/charts/SignalChart'
import { formatBytes, formatDate } from '@/lib/utils'

export function DatasetDetailPage() {
  const { id } = useParams<{ id: string }>()
  const [sampleIndex, setSampleIndex] = useState(0)

  const { data: dataset, isLoading: loadingMeta } = useQuery({
    queryKey: ['dataset', id],
    queryFn: () => apiFetch<Dataset>(`/api/datasets/${id}`),
    enabled: !!id,
  })

  const { data: preview, isLoading: loadingPreview } = useQuery({
    queryKey: ['dataset-preview', id, sampleIndex],
    queryFn: () => apiFetch<DatasetPreview>(`/api/datasets/${id}/preview?sample_index=${sampleIndex}`),
    enabled: !!id,
  })

  if (loadingMeta) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-14 w-full" />
        <Skeleton className="h-72 w-full" />
      </div>
    )
  }

  if (!dataset) {
    return (
      <EmptyState
        icon={<Database className="w-6 h-6" />}
        title="Dataset not found"
        description="The requested dataset does not exist or has been removed."
        action={
          <Link to="/datasets">
            <Button>Back to Dataset Lab</Button>
          </Link>
        }
      />
    )
  }

  const activityData = Object.entries(preview?.activity_counts || {}).map(([activity, count]) => ({
    activity,
    count,
  }))
  const warnings = (dataset.validation_report?.warnings as string[] | undefined) || []

  return (
    <div className="space-y-6">
      <PageHeader
        title={dataset.name}
        description={dataset.description || `CSI Dataset (${dataset.adapter_type} adapter)`}
        badge={
          <div className="flex items-center gap-1.5">
            {dataset.is_demo_sample && <Badge variant="warning">DEMO / SYNTHETIC</Badge>}
            <Badge variant="success">{dataset.status}</Badge>
          </div>
        }
        actions={
          <>
            <Link to="/datasets">
              <Button variant="outline" size="sm">
                <ArrowLeft className="w-3.5 h-3.5" />
                All Datasets
              </Button>
            </Link>
            <Link to={`/signal-processing?dataset=${dataset.id}`}>
              <Button variant="secondary" size="sm">
                <Sliders className="w-3.5 h-3.5" />
                Open in Signal Studio
              </Button>
            </Link>
            <Link to={`/models?dataset=${dataset.id}`}>
              <Button variant="primary" size="sm">
                <BrainCircuit className="w-3.5 h-3.5" />
                Train Model
              </Button>
            </Link>
          </>
        }
      />

      {/* Metadata Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          ['Dimensions', dataset.dimensions.join(' × ')],
          ['Samples', String(dataset.sample_count)],
          ['Subcarriers', String(dataset.num_subcarriers)],
          ['Window Length', `${dataset.window_length} steps`],
          ['File Size', formatBytes(dataset.file_size_bytes)],
          ['Missing Values', String(preview?.missing_values ?? 0)],
        ].map(([k, v]) => (
          <Card key={k}>
            <CardContent className="p-4">
              <p className="text-[11px] text-ws-muted">{k}</p>
              <p className="text-base font-bold font-mono text-ws-text mt-1">{v}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Validation Report */}
      <Card>
        <CardHeader>
          <CardTitle>Data Validation Report</CardTitle>
          <span className="text-xs text-ws-muted">Uploaded {formatDate(dataset.created_at)}</span>
        </CardHeader>
        <CardContent className="space-y-3 text-xs">
          <div className="flex flex-wrap gap-2">
            <Badge variant="outline">Adapter: {dataset.adapter_type}</Badge>
            <Badge variant="outline">Format: .{dataset.file_format}</Badge>
            <Badge variant={dataset.has_phase ? 'cyan' : 'outline'}>
              Phase: {dataset.has_phase ? 'Available' : 'Not Included'}
            </Badge>
            <Badge variant={dataset.has_subject_ids ? 'success' : 'warning'}>
              Subject IDs: {dataset.has_subject_ids ? 'Available (Subject-Independent Split Supported)' : 'Not Present'}
            </Badge>
          </div>
          {warnings.length > 0 ? (
            <div className="space-y-2 pt-2">
              {warnings.map((w, i) => (
                <div
                  key={i}
                  className="flex items-start gap-2 rounded-lg bg-ws-warning/10 border border-ws-warning/30 p-3 text-amber-200"
                >
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-ws-warning" />
                  <span>{w}</span>
                </div>
              ))}
            </div>
          ) : (
            <div className="flex items-center gap-2 text-emerald-300">
              <CheckCircle2 className="w-4 h-4" />
              <span>Dataset passed all structural and numerical integrity checks.</span>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Activity Distribution & Signal Waveforms */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Activity Distribution</CardTitle>
          </CardHeader>
          <CardContent>
            {activityData.length > 0 ? (
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={activityData} layout="vertical" margin={{ left: 16 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1E2D44" />
                    <XAxis type="number" stroke="#94A3B8" tick={{ fontSize: 11 }} />
                    <YAxis dataKey="activity" type="category" stroke="#94A3B8" tick={{ fontSize: 11 }} width={72} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#101827',
                        borderColor: '#1E2D44',
                        borderRadius: '0.65rem',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="count" fill="#06B6D4" radius={[0, 5, 5, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <p className="text-xs text-ws-muted">No class distribution available.</p>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>CSI Amplitude Waveform (Sample #{sampleIndex})</CardTitle>
            <div className="flex items-center gap-2">
              <Label htmlFor="sample-idx" className="mb-0">
                Sample Index:
              </Label>
              <Input
                id="sample-idx"
                type="number"
                min={0}
                max={Math.max(0, dataset.sample_count - 1)}
                value={sampleIndex}
                onChange={(e) =>
                  setSampleIndex(
                    Math.max(0, Math.min(dataset.sample_count - 1, Number(e.target.value) || 0))
                  )
                }
                className="w-24 h-8 text-xs font-mono"
              />
            </div>
          </CardHeader>
          <CardContent>
            {loadingPreview ? (
              <Skeleton className="h-64 w-full" />
            ) : (
              <SignalChart
                data={preview?.amplitude_preview || []}
                series={[
                  { key: 'sub0', name: 'Subcarrier 0', color: '#3B82F6' },
                  { key: 'sub1', name: 'Subcarrier 1', color: '#06B6D4' },
                  { key: 'sub2', name: 'Subcarrier 2', color: '#6366F1' },
                  { key: 'mean', name: 'Mean Across Subcarriers', color: '#22C55E', dashed: true },
                ]}
                height={260}
                xLabel="Time Step"
                yLabel="Amplitude"
              />
            )}
          </CardContent>
        </Card>
      </div>

      {/* Phase Graph if available */}
      {preview?.phase_preview && (
        <Card>
          <CardHeader>
            <CardTitle>CSI Phase Waveform (Sample #{sampleIndex})</CardTitle>
            <Badge variant="cyan">Radians</Badge>
          </CardHeader>
          <CardContent>
            <SignalChart
              data={preview.phase_preview}
              series={[
                { key: 'sub0', name: 'Phase SC 0', color: '#06B6D4' },
                { key: 'sub1', name: 'Phase SC 1', color: '#F59E0B' },
                { key: 'mean', name: 'Mean Phase', color: '#22C55E', dashed: true },
              ]}
              height={220}
              xLabel="Time Step"
              yLabel="Phase (rad)"
            />
          </CardContent>
        </Card>
      )}

      {/* Sample Table Preview */}
      <Card>
        <CardHeader>
          <CardTitle>Sample Window Preview (First 50 Windows)</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto max-h-80">
            <table className="w-full text-xs">
              <thead className="bg-ws-bg2/80 text-ws-muted sticky top-0 border-b border-ws-border">
                <tr>
                  <th className="px-4 py-2.5 text-left">Index</th>
                  <th className="px-4 py-2.5 text-left">Activity Label</th>
                  <th className="px-4 py-2.5 text-left">Subject ID</th>
                  <th className="px-4 py-2.5 text-right">Mean Amp</th>
                  <th className="px-4 py-2.5 text-right">Std Amp</th>
                  <th className="px-4 py-2.5 text-right">Range</th>
                  <th className="px-4 py-2.5 text-right">Inspect</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ws-border/60">
                {(preview?.sample_rows || []).map((row) => (
                  <tr
                    key={row.index}
                    className={row.index === sampleIndex ? 'bg-ws-accent/10' : 'hover:bg-ws-bg2/40'}
                  >
                    <td className="px-4 py-2 font-mono">{row.index}</td>
                    <td className="px-4 py-2">
                      <Badge variant="accent">{row.label}</Badge>
                    </td>
                    <td className="px-4 py-2 font-mono text-ws-muted">{row.subject_id || '—'}</td>
                    <td className="px-4 py-2 text-right font-mono">{row.mean_amp.toFixed(3)}</td>
                    <td className="px-4 py-2 text-right font-mono">{row.std_amp.toFixed(3)}</td>
                    <td className="px-4 py-2 text-right font-mono text-ws-muted">
                      {row.min_amp.toFixed(2)} – {row.max_amp.toFixed(2)}
                    </td>
                    <td className="px-4 py-2 text-right">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setSampleIndex(row.index)}
                      >
                        Plot
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
