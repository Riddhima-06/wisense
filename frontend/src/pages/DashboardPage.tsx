import React, { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  Database,
  FlaskConical,
  Activity,
  BellRing,
  Cpu,
  BrainCircuit,
  Radio,
  RefreshCw,
  ArrowUpRight,
  HardDrive,
  Gauge,
} from 'lucide-react'
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
} from 'recharts'
import { apiFetch } from '@/lib/api'
import type { SystemStatus } from '@/lib/types'
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  PageHeader,
  Select,
  Skeleton,
} from '@/components/ui'
import { SignalChart } from '@/components/charts/SignalChart'
import { formatDate, formatPercent } from '@/lib/utils'

const BAR_COLORS = ['#3B82F6', '#06B6D4', '#22C55E', '#6366F1', '#F59E0B', '#EC4899', '#14B8A6']

export function DashboardPage() {
  const [dateRange, setDateRange] = useState<'all' | '7d' | '24h'>('all')

  const { data, isLoading, isError, error, refetch, isFetching } = useQuery({
    queryKey: ['system-status', dateRange],
    queryFn: () => apiFetch<SystemStatus>(`/api/system/status?range=${dateRange}`),
    refetchInterval: 20000,
  })

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-14 w-full" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-28" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Skeleton className="h-80" />
          <Skeleton className="h-80" />
        </div>
      </div>
    )
  }

  if (isError || !data) {
    return (
      <EmptyState
        icon={<Gauge className="w-6 h-6" />}
        title="Unable to reach WiSense backend"
        description={
          error instanceof Error
            ? error.message
            : 'Start the FastAPI backend server or check API configuration in Settings.'
        }
        action={
          <Button onClick={() => refetch()}>
            <RefreshCw className="w-4 h-4" />
            Retry Connection
          </Button>
        }
      />
    )
  }

  const kpis = [
    {
      label: 'Total Datasets',
      value: data.counts.datasets,
      sub: 'Uploaded & validated CSI sets',
      icon: Database,
      to: '/datasets',
      color: 'text-ws-accent',
    },
    {
      label: 'Research Experiments',
      value: data.counts.experiments,
      sub: `${data.counts.trained_models} trained model(s)`,
      icon: FlaskConical,
      to: '/experiments',
      color: 'text-ws-cyan',
    },
    {
      label: 'Recorded Predictions',
      value: data.counts.predictions,
      sub: 'From real model inference',
      icon: Activity,
      to: '/activity',
      color: 'text-ws-success',
    },
    {
      label: 'Recorded Events',
      value: data.counts.events,
      sub: `${data.counts.unacknowledged_events} unacknowledged`,
      icon: BellRing,
      to: '/events',
      color: data.counts.unacknowledged_events > 0 ? 'text-ws-warning' : 'text-ws-muted',
    },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        title="Research Dashboard"
        description="Central wireless sensing overview powered strictly by live database records and trained models."
        badge={
          <Badge variant={data.status === 'operational' ? 'success' : 'warning'}>
            System: {data.status}
          </Badge>
        }
        actions={
          <>
            <Select
              aria-label="Filter dashboard time range"
              value={dateRange}
              onChange={(e) => setDateRange(e.target.value as 'all' | '7d' | '24h')}
              className="w-36"
            >
              <option value="all">All Time</option>
              <option value="7d">Last 7 Days</option>
              <option value="24h">Last 24 Hours</option>
            </Select>
            <Button variant="secondary" onClick={() => refetch()} disabled={isFetching}>
              <RefreshCw className={`w-4 h-4 ${isFetching ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
            <Link to="/monitoring">
              <Button variant="primary">
                <Radio className="w-4 h-4" />
                Live Monitor
              </Button>
            </Link>
          </>
        }
      />

      {/* System Status Banner */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <CardContent className="p-4 flex items-center justify-between gap-3">
            <div>
              <p className="text-[11px] uppercase tracking-wider text-ws-muted">Active Data Source</p>
              <p className="text-sm font-semibold text-ws-text mt-1">{data.active_data_source}</p>
              <p className="text-xs text-ws-muted mt-0.5">{data.signal_quality.note}</p>
            </div>
            <Badge
              variant={
                data.counts.connected_devices > 0
                  ? 'success'
                  : data.counts.datasets > 0
                    ? 'cyan'
                    : 'outline'
              }
            >
              {data.signal_quality.status}
            </Badge>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] uppercase tracking-wider text-ws-muted">Latest Trained Model</p>
              {data.active_model ? (
                <>
                  <p className="text-sm font-semibold text-ws-text mt-1 truncate">
                    {data.active_model.name}
                  </p>
                  <p className="text-xs text-ws-muted mt-0.5">
                    {data.active_model.architecture.toUpperCase()} · Accuracy:{' '}
                    {formatPercent(data.active_model.accuracy)}
                  </p>
                </>
              ) : (
                <>
                  <p className="text-sm font-semibold text-ws-text mt-1">No Trained Model Yet</p>
                  <Link to="/models" className="text-xs text-ws-cyan hover:underline mt-0.5 inline-block">
                    Train a model in AI Model Lab →
                  </Link>
                </>
              )}
            </div>
            <BrainCircuit className="w-6 h-6 text-ws-accent shrink-0" />
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4 flex items-center justify-between gap-3">
            <div>
              <p className="text-[11px] uppercase tracking-wider text-ws-muted">Host System Resources</p>
              <div className="flex items-center gap-4 mt-1.5 text-xs font-mono">
                <span>
                  CPU:{' '}
                  <strong className="text-ws-cyan">
                    {data.resources.cpu_percent !== null ? `${data.resources.cpu_percent.toFixed(0)}%` : 'N/A'}
                  </strong>
                </span>
                <span>
                  RAM:{' '}
                  <strong className="text-ws-accent">
                    {data.resources.memory_percent !== null ? `${data.resources.memory_percent.toFixed(0)}%` : 'N/A'}
                  </strong>
                </span>
                <span>
                  Disk:{' '}
                  <strong className="text-ws-text">
                    {data.resources.disk_percent !== null ? `${data.resources.disk_percent.toFixed(0)}%` : 'N/A'}
                  </strong>
                </span>
              </div>
              <p className="text-[11px] text-ws-muted mt-1">DB: {data.database} · v{data.version}</p>
            </div>
            <HardDrive className="w-5 h-5 text-ws-muted shrink-0" />
          </CardContent>
        </Card>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon
          return (
            <Link key={kpi.label} to={kpi.to} className="group block">
              <Card className="h-full hover:border-ws-accent/50 transition-colors">
                <CardContent className="p-5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-ws-muted">{kpi.label}</span>
                    <Icon className={`w-4 h-4 ${kpi.color}`} />
                  </div>
                  <div className="flex items-baseline justify-between mt-3">
                    <span className="text-3xl font-bold tracking-tight text-ws-text">
                      {kpi.value}
                    </span>
                    <ArrowUpRight className="w-4 h-4 text-ws-muted group-hover:text-ws-cyan transition-colors" />
                  </div>
                  <p className="text-xs text-ws-muted mt-1">{kpi.sub}</p>
                </CardContent>
              </Card>
            </Link>
          )
        })}
      </div>

      {/* Charts Row 1 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Activity Distribution</CardTitle>
            <Badge variant="outline">From Recorded Predictions</Badge>
          </CardHeader>
          <CardContent>
            {data.activity_distribution.length > 0 ? (
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.activity_distribution}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1E2D44" />
                    <XAxis dataKey="activity" stroke="#94A3B8" tick={{ fontSize: 11, fill: '#94A3B8' }} />
                    <YAxis stroke="#94A3B8" tick={{ fontSize: 11, fill: '#94A3B8' }} allowDecimals={false} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#101827',
                        borderColor: '#1E2D44',
                        borderRadius: '0.65rem',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="count" name="Predictions" radius={[6, 6, 0, 0]}>
                      {data.activity_distribution.map((_, idx) => (
                        <Cell key={idx} fill={BAR_COLORS[idx % BAR_COLORS.length]} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <EmptyState
                icon={<Activity className="w-5 h-5" />}
                title="No activity predictions yet"
                description="Run inference in Activity Recognition or stream a dataset replay to populate activity distributions."
                action={
                  <Link to="/activity">
                    <Button size="sm">Open Activity Recognition</Button>
                  </Link>
                }
              />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Model Performance Summary</CardTitle>
            <Link to="/analytics" className="text-xs text-ws-cyan hover:underline">
              Full Analytics →
            </Link>
          </CardHeader>
          <CardContent>
            {data.model_performance_summary.length > 0 ? (
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={data.model_performance_summary.map((m) => ({
                      ...m,
                      accuracyPct: Number((m.accuracy * 100).toFixed(1)),
                      f1Pct: Number((m.f1_macro * 100).toFixed(1)),
                    }))}
                  >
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
                    <Bar dataKey="accuracyPct" name="Accuracy (%)" fill="#3B82F6" radius={[5, 5, 0, 0]} />
                    <Bar dataKey="f1Pct" name="Macro F1 (%)" fill="#06B6D4" radius={[5, 5, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <EmptyState
                icon={<BrainCircuit className="w-5 h-5" />}
                title="No evaluated models yet"
                description="Upload a CSI dataset (or load the labelled demo UT-HAR sample) and train a model to see benchmark metrics."
                action={
                  <Link to="/models">
                    <Button size="sm">Train First Model</Button>
                  </Link>
                }
              />
            )}
          </CardContent>
        </Card>
      </div>

      {/* CSI Signal Preview */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2.5 flex-wrap">
            <CardTitle>CSI Signal Preview</CardTitle>
            {data.csi_preview.dataset_name && (
              <Badge variant={data.csi_preview.is_demo ? 'warning' : 'cyan'}>
                {data.csi_preview.is_demo ? 'DEMO SAMPLE: ' : 'Dataset: '}
                {data.csi_preview.dataset_name}
              </Badge>
            )}
          </div>
          <Link to="/signal-processing" className="text-xs text-ws-cyan hover:underline">
            Open Signal Studio →
          </Link>
        </CardHeader>
        <CardContent>
          {data.csi_preview.points.length > 0 ? (
            <SignalChart
              data={data.csi_preview.points}
              series={[
                { key: 'sub0', name: 'Subcarrier 0', color: '#3B82F6' },
                { key: 'sub1', name: 'Subcarrier 1', color: '#06B6D4' },
                { key: 'mean', name: 'Mean Amplitude', color: '#22C55E', dashed: true },
              ]}
              height={240}
              xLabel="Time Step"
              yLabel="Amplitude"
            />
          ) : (
            <EmptyState
              icon={<Cpu className="w-5 h-5" />}
              title="No CSI dataset loaded"
              description="Upload a CSI file in Dataset Lab or load the bundled UT-HAR demonstration sample to inspect wireless waveforms."
              action={
                <Link to="/datasets">
                  <Button size="sm">Go to Dataset Lab</Button>
                </Link>
              }
            />
          )}
        </CardContent>
      </Card>

      {/* Bottom Tables: Recent Predictions & Recent Experiments */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Recent Predictions</CardTitle>
            <Link to="/activity" className="text-xs text-ws-cyan hover:underline">
              View All →
            </Link>
          </CardHeader>
          <CardContent className="p-0">
            {data.recent_predictions.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-ws-bg2/60 text-ws-muted border-b border-ws-border">
                    <tr>
                      <th className="px-4 py-2.5 text-left font-medium">Activity</th>
                      <th className="px-4 py-2.5 text-left font-medium">Confidence</th>
                      <th className="px-4 py-2.5 text-left font-medium">Source</th>
                      <th className="px-4 py-2.5 text-right font-medium">Time</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-ws-border/60">
                    {data.recent_predictions.map((p) => (
                      <tr key={p.id} className="hover:bg-ws-bg2/40">
                        <td className="px-4 py-2.5 font-medium text-ws-text">
                          <div className="flex items-center gap-1.5">
                            <span>{p.predicted_activity}</span>
                            {p.is_unknown && <Badge variant="warning">Unknown</Badge>}
                            {p.is_anomaly && <Badge variant="danger">Anomaly</Badge>}
                          </div>
                        </td>
                        <td className="px-4 py-2.5 font-mono text-ws-cyan">
                          {formatPercent(p.confidence)}
                        </td>
                        <td className="px-4 py-2.5 text-ws-muted">{p.source_mode}</td>
                        <td className="px-4 py-2.5 text-right text-ws-muted">
                          {formatDate(p.created_at)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="p-6 text-center text-xs text-ws-muted">
                No predictions recorded in this time range.
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Recent Experiments</CardTitle>
            <Link to="/experiments" className="text-xs text-ws-cyan hover:underline">
              Manage Experiments →
            </Link>
          </CardHeader>
          <CardContent className="p-0">
            {data.recent_experiments.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-ws-bg2/60 text-ws-muted border-b border-ws-border">
                    <tr>
                      <th className="px-4 py-2.5 text-left font-medium">Experiment</th>
                      <th className="px-4 py-2.5 text-left font-medium">Model</th>
                      <th className="px-4 py-2.5 text-left font-medium">Status</th>
                      <th className="px-4 py-2.5 text-right font-medium">Accuracy</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-ws-border/60">
                    {data.recent_experiments.map((exp) => (
                      <tr key={exp.id} className="hover:bg-ws-bg2/40">
                        <td className="px-4 py-2.5 font-medium">
                          <Link
                            to={`/experiments/${exp.id}`}
                            className="text-ws-text hover:text-ws-cyan"
                          >
                            {exp.name}
                          </Link>
                        </td>
                        <td className="px-4 py-2.5 font-mono text-ws-muted uppercase">
                          {exp.model_architecture}
                        </td>
                        <td className="px-4 py-2.5">
                          <Badge
                            variant={
                              exp.status === 'completed'
                                ? 'success'
                                : exp.status === 'failed'
                                  ? 'danger'
                                  : 'accent'
                            }
                          >
                            {exp.status}
                          </Badge>
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono text-ws-cyan">
                          {exp.metrics ? formatPercent(exp.metrics.accuracy) : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="p-6 text-center text-xs text-ws-muted">
                No experiments created yet.
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
