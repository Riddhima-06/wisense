import React, { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Radio,
  Play,
  Square,
  Trash2,
  Download,
  WifiOff,
  Cpu,
  Activity,
  Upload,
  AlertTriangle,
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
import { apiFetch, getWsBaseUrl } from '@/lib/api'
import type { Dataset, DeviceRecord, MLModelRecord } from '@/lib/types'
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Input,
  Label,
  PageHeader,
  Select,
} from '@/components/ui'
import { SignalChart } from '@/components/charts/SignalChart'
import { SubcarrierHeatmap } from '@/components/charts/SubcarrierHeatmap'
import { useToast } from '@/context/ToastContext'
import { formatDate, formatPercent } from '@/lib/utils'

interface WSFrame {
  type: 'csi_frame'
  mode: string
  is_live_hardware: boolean
  dataset_name: string
  is_demo_sample: boolean
  sample_index: number
  packet_count: number
  timestamp: string
  missing_values: number
  subcarriers_count: number
  amplitude_mean: number[]
  subcarrier_0: number[]
  subcarrier_1: number[]
  subcarrier_2: number[]
  phase_mean: number[] | null
  subcarrier_snapshot: number[]
  heatmap_matrix: number[][]
  prediction: {
    predicted_activity: string
    raw_top_activity: string
    confidence: number
    is_unknown: boolean
    is_anomaly: boolean
    anomaly_score: number | null
    model_name: string | null
    model_version: string | null
    ground_truth_label?: string
  } | null
}

export function LiveMonitoringPage() {
  const queryClient = useQueryClient()
  const { toast } = useToast()

  const { data: datasets = [] } = useQuery({
    queryKey: ['datasets'],
    queryFn: () => apiFetch<Dataset[]>('/api/datasets'),
  })
  const { data: models = [] } = useQuery({
    queryKey: ['models-completed'],
    queryFn: () => apiFetch<MLModelRecord[]>('/api/models?status=completed'),
  })
  const { data: devices = [] } = useQuery({
    queryKey: ['devices'],
    queryFn: () => apiFetch<DeviceRecord[]>('/api/devices'),
  })

  const [sourceMode, setSourceMode] = useState<'replay' | 'hardware' | 'csv_upload'>('replay')
  const [datasetId, setDatasetId] = useState('')
  const [modelId, setModelId] = useState('')
  const [deviceId, setDeviceId] = useState('')
  const [intervalMs, setIntervalMs] = useState(900)
  const [wsState, setWsState] = useState<'disconnected' | 'connected'>('disconnected')
  const [isStreaming, setIsStreaming] = useState(false)
  const [statusMessage, setStatusMessage] = useState(
    'Hardware disconnected. Choose Dataset Replay (DEMO/REPLAY) or probe a registered CSI receiver.'
  )
  const [hardwareConnected, setHardwareConnected] = useState(false)
  const [latestFrame, setLatestFrame] = useState<WSFrame | null>(null)
  const [recordedFrames, setRecordedFrames] = useState<WSFrame[]>([])
  const [missingTotal, setMissingTotal] = useState(0)
  const [measuredHz, setMeasuredHz] = useState<number | null>(null)

  const wsRef = useRef<WebSocket | null>(null)
  const lastFrameTimeRef = useRef<number | null>(null)

  useEffect(() => {
    if (!datasetId && datasets.length > 0) setDatasetId(datasets[0].id)
  }, [datasets, datasetId])

  useEffect(() => {
    if (!modelId && models.length > 0) setModelId(models[0].id)
  }, [models, modelId])

  useEffect(() => {
    if (!deviceId && devices.length > 0) setDeviceId(devices[0].id)
  }, [devices, deviceId])

  useEffect(() => {
    const wsUrl = `${getWsBaseUrl()}/ws/live`
    const ws = new WebSocket(wsUrl)
    wsRef.current = ws

    ws.onopen = () => {
      setWsState('connected')
    }
    ws.onclose = () => {
      setWsState('disconnected')
      setIsStreaming(false)
    }
    ws.onerror = () => {
      setWsState('disconnected')
      setIsStreaming(false)
    }
    ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(ev.data)
        if (msg.type === 'status') {
          setStatusMessage(msg.message || '')
          setHardwareConnected(Boolean(msg.hardware_connected))
          if (msg.mode === 'idle') setIsStreaming(false)
        } else if (msg.type === 'hardware_status') {
          setHardwareConnected(Boolean(msg.hardware_connected))
          setStatusMessage(msg.message || 'Hardware disconnected.')
          setIsStreaming(Boolean(msg.hardware_connected))
          toast({
            title: msg.hardware_connected ? 'Hardware Connected' : 'Hardware Disconnected',
            description: msg.message,
            variant: msg.hardware_connected ? 'success' : 'warning',
          })
        } else if (msg.type === 'error') {
          setStatusMessage(msg.message || 'Stream error')
          setIsStreaming(false)
          toast({ title: 'Monitoring Error', description: msg.message, variant: 'error' })
        } else if (msg.type === 'csi_frame') {
          const frame = msg as WSFrame
          const now = performance.now()
          if (lastFrameTimeRef.current !== null) {
            const dt = (now - lastFrameTimeRef.current) / 1000
            if (dt > 0.05) setMeasuredHz(Number((1 / dt).toFixed(2)))
          }
          lastFrameTimeRef.current = now
          setLatestFrame(frame)
          setMissingTotal((prev) => prev + (frame.missing_values || 0))
          setRecordedFrames((prev) => [...prev.slice(-199), frame])
        }
      } catch {
        // ignore malformed frames
      }
    }

    return () => {
      ws.close()
    }
  }, [toast])

  const quickUploadMutation = useMutation({
    mutationFn: async (file: File) => {
      const form = new FormData()
      form.append('file', file)
      form.append('adapter_type', 'ut_har')
      return apiFetch<Dataset>('/api/datasets/upload', { method: 'POST', body: form })
    },
    onSuccess: (ds) => {
      queryClient.invalidateQueries({ queryKey: ['datasets'] })
      setDatasetId(ds.id)
      setSourceMode('replay')
      toast({
        title: 'CSV uploaded for replay',
        description: `${ds.name} (${ds.sample_count} windows) ready to stream.`,
        variant: 'success',
      })
    },
    onError: (err) => {
      toast({
        title: 'CSV upload failed',
        description: err instanceof Error ? err.message : 'Error',
        variant: 'error',
      })
    },
  })

  const startMonitoring = () => {
    const ws = wsRef.current
    if (!ws || ws.readyState !== WebSocket.OPEN) {
      toast({ title: 'WebSocket not connected', description: 'Ensure backend is running.', variant: 'error' })
      return
    }
    if (sourceMode === 'hardware') {
      ws.send(JSON.stringify({ action: 'connect_hardware', device_id: deviceId || null }))
      return
    }
    if (!datasetId) {
      toast({
        title: 'Select a CSI dataset',
        description: 'Upload a CSI file or load the demo UT-HAR dataset in Dataset Lab first.',
        variant: 'warning',
      })
      return
    }
    lastFrameTimeRef.current = null
    setIsStreaming(true)
    ws.send(
      JSON.stringify({
        action: 'start_replay',
        dataset_id: datasetId,
        model_id: modelId || null,
        interval_ms: intervalMs,
      })
    )
  }

  const stopMonitoring = () => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ action: 'stop' }))
    }
    setIsStreaming(false)
  }

  const clearVisualisation = () => {
    setLatestFrame(null)
    setRecordedFrames([])
    setMissingTotal(0)
    setMeasuredHz(null)
    lastFrameTimeRef.current = null
  }

  const exportRecorded = () => {
    if (recordedFrames.length === 0) {
      toast({ title: 'No recorded frames to export', variant: 'warning' })
      return
    }
    const payload = {
      exported_at: new Date().toISOString(),
      mode: latestFrame?.mode || 'DEMO/REPLAY',
      frame_count: recordedFrames.length,
      frames: recordedFrames,
    }
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `wisense_monitoring_capture_${Date.now()}.json`
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
    toast({
      title: 'Exported monitoring capture',
      description: `${recordedFrames.length} CSI frames saved to JSON.`,
      variant: 'success',
    })
  }

  const selectedDevice = devices.find((d) => d.id === deviceId) || null
  const ampData =
    latestFrame?.amplitude_mean.map((mean, t) => ({
      t,
      mean,
      sub0: latestFrame.subcarrier_0[t],
      sub1: latestFrame.subcarrier_1[t],
      sub2: latestFrame.subcarrier_2[t],
    })) || []

  const phaseData =
    latestFrame?.phase_mean?.map((val, t) => ({ t, phase: val })) || []

  const subcarrierBarData =
    latestFrame?.subcarrier_snapshot.map((amp, i) => ({ sc: `S${i}`, amplitude: amp })) || []

  return (
    <div className="space-y-6">
      <PageHeader
        title="Live Wireless Monitoring"
        description="Real-time WebSocket CSI visualisation, activity inference, and honest hardware/replay mode separation."
        badge={
          <div className="flex items-center gap-2">
            <Badge variant={wsState === 'connected' ? 'success' : 'danger'}>
              WS: {wsState}
            </Badge>
            {isStreaming && !hardwareConnected && (
              <Badge variant="warning">DEMO / REPLAY MODE (NOT LIVE HARDWARE)</Badge>
            )}
            {hardwareConnected && <Badge variant="success">LIVE HARDWARE CONNECTED</Badge>}
            {!isStreaming && !hardwareConnected && (
              <Badge variant="outline">Hardware Disconnected</Badge>
            )}
          </div>
        }
        actions={
          <>
            {!isStreaming ? (
              <Button variant="primary" onClick={startMonitoring}>
                <Play className="w-4 h-4" />
                Start Monitoring
              </Button>
            ) : (
              <Button variant="danger" onClick={stopMonitoring}>
                <Square className="w-4 h-4" />
                Stop Monitoring
              </Button>
            )}
            <Button variant="secondary" onClick={clearVisualisation}>
              <Trash2 className="w-4 h-4" />
              Clear
            </Button>
            <Button variant="outline" onClick={exportRecorded} disabled={recordedFrames.length === 0}>
              <Download className="w-4 h-4" />
              Export ({recordedFrames.length})
            </Button>
          </>
        }
      />

      {/* Honest Mode Banner */}
      <div
        className={`rounded-xl border p-3.5 text-xs flex items-center justify-between gap-3 flex-wrap ${
          hardwareConnected
            ? 'bg-ws-success/10 border-ws-success/30 text-emerald-200'
            : isStreaming
              ? 'bg-ws-warning/10 border-ws-warning/30 text-amber-200'
              : 'bg-ws-bg2 border-ws-border text-ws-muted'
        }`}
      >
        <div className="flex items-center gap-2.5">
          {hardwareConnected ? (
            <Radio className="w-4 h-4 text-ws-success animate-pulse" />
          ) : (
            <WifiOff className="w-4 h-4 text-ws-warning" />
          )}
          <span>{statusMessage}</span>
        </div>
        {!hardwareConnected && (
          <Link to="/devices" className="text-ws-cyan hover:underline font-medium">
            Configure ESP32 Receiver →
          </Link>
        )}
      </div>

      {/* Data Source Selector & Device Connection Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle>Data Source Selector</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  ['replay', 'Dataset Replay'],
                  ['hardware', 'Live Hardware'],
                  ['csv_upload', 'CSV Upload'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setSourceMode(id)}
                  className={`py-2 px-2 rounded-lg text-xs font-medium border transition-colors ${
                    sourceMode === id
                      ? 'bg-ws-accent/20 border-ws-accent text-ws-text'
                      : 'bg-ws-bg2 border-ws-border text-ws-muted hover:text-ws-text'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {sourceMode === 'replay' && (
              <div className="space-y-3">
                <div>
                  <Label htmlFor="mon-ds">Recorded CSI Dataset (DEMO/REPLAY)</Label>
                  <Select id="mon-ds" value={datasetId} onChange={(e) => setDatasetId(e.target.value)}>
                    {datasets.length === 0 && <option value="">No datasets uploaded</option>}
                    {datasets.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name} ({d.sample_count} windows)
                      </option>
                    ))}
                  </Select>
                </div>
                <div>
                  <Label htmlFor="mon-model">Trained Inference Model</Label>
                  <Select id="mon-model" value={modelId} onChange={(e) => setModelId(e.target.value)}>
                    <option value="">Waveform only (no inference)</option>
                    {models.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} ({m.architecture.toUpperCase()})
                      </option>
                    ))}
                  </Select>
                </div>
                <div>
                  <Label htmlFor="mon-speed">Replay Interval (ms per window)</Label>
                  <Input
                    id="mon-speed"
                    type="number"
                    min={250}
                    max={4000}
                    step={100}
                    value={intervalMs}
                    onChange={(e) => setIntervalMs(Number(e.target.value) || 900)}
                  />
                </div>
              </div>
            )}

            {sourceMode === 'hardware' && (
              <div className="space-y-3">
                <div>
                  <Label htmlFor="mon-dev">Registered CSI Receiver</Label>
                  <Select id="mon-dev" value={deviceId} onChange={(e) => setDeviceId(e.target.value)}>
                    {devices.length === 0 && <option value="">No ESP32 device registered</option>}
                    {devices.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name} ({d.transport}) — {d.status}
                      </option>
                    ))}
                  </Select>
                </div>
                <p className="text-[11px] text-ws-muted">
                  Clicking Start Monitoring actively probes the configured USB Serial / Wi-Fi Socket /
                  WebSocket bridge. If no physical ESP32 hardware is attached, status stays honestly disconnected.
                </p>
              </div>
            )}

            {sourceMode === 'csv_upload' && (
              <div className="space-y-3">
                <Label htmlFor="mon-csv">Upload CSI CSV for Immediate Replay</Label>
                <div className="rounded-lg border border-dashed border-ws-border p-4 text-center">
                  <Upload className="w-5 h-5 text-ws-cyan mx-auto mb-2" />
                  <input
                    id="mon-csv"
                    type="file"
                    accept=".csv,.npz,.npy"
                    onChange={(e) => {
                      const f = e.target.files?.[0]
                      if (f) quickUploadMutation.mutate(f)
                    }}
                    className="text-xs text-ws-muted"
                  />
                  <p className="text-[11px] text-ws-muted mt-2">
                    Uploads to Dataset Lab, validates schema, and selects it for replay.
                  </p>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Device Connection + Signal Quality + Activity Prediction */}
        <div className="lg:col-span-7 grid grid-cols-1 md:grid-cols-2 gap-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Cpu className="w-4 h-4 text-ws-cyan" />
                Device Connection & Signal Quality
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              {[
                ['Device Name', selectedDevice?.name || (isStreaming ? 'Dataset Replay Engine' : 'No Hardware Connected')],
                ['Device Identifier', selectedDevice?.device_identifier || (isStreaming ? 'DEMO-REPLAY-BUFFER' : '—')],
                ['Connection Status', hardwareConnected ? 'Connected (Live)' : isStreaming ? 'DEMO/REPLAY Active' : 'Disconnected'],
                ['Transport Type', selectedDevice?.transport || 'WebSocket (/ws/live)'],
                ['Packet / Frame Count', String(latestFrame?.packet_count ?? 0)],
                ['Missing Values / Packets', String(missingTotal)],
                ['Measured Frame Rate', measuredHz ? `${measuredHz} Hz` : '—'],
                ['Last Measurement', latestFrame ? formatDate(latestFrame.timestamp) : '—'],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-2 border-b border-ws-border/50 pb-1">
                  <span className="text-ws-muted">{k}</span>
                  <span className="font-mono text-ws-text text-right">{v}</span>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Activity className="w-4 h-4 text-ws-accent" />
                Live Activity Recognition
              </CardTitle>
              {latestFrame && <Badge variant="warning">{latestFrame.mode}</Badge>}
            </CardHeader>
            <CardContent>
              {latestFrame?.prediction ? (
                <div className="space-y-3">
                  <div className="rounded-xl bg-ws-bg2 border border-ws-border p-4 text-center">
                    <p className="text-[11px] uppercase tracking-wider text-ws-muted">
                      Predicted Activity
                    </p>
                    <p className="text-2xl font-bold text-ws-cyan mt-1">
                      {latestFrame.prediction.predicted_activity}
                    </p>
                    <div className="flex justify-center gap-1.5 mt-2 flex-wrap">
                      <Badge variant="accent">
                        Confidence: {formatPercent(latestFrame.prediction.confidence)}
                      </Badge>
                      {latestFrame.prediction.is_unknown && <Badge variant="warning">Unknown</Badge>}
                      {latestFrame.prediction.is_anomaly && <Badge variant="danger">Anomaly</Badge>}
                    </div>
                  </div>
                  <div className="text-xs space-y-1.5">
                    <div className="flex justify-between">
                      <span className="text-ws-muted">Model</span>
                      <span className="font-mono text-ws-text">
                        {latestFrame.prediction.model_name} (v{latestFrame.prediction.model_version})
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-ws-muted">Recorded Ground Truth</span>
                      <span className="font-mono text-ws-cyan">
                        {latestFrame.prediction.ground_truth_label || '—'}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-ws-muted">Timestamp</span>
                      <span className="font-mono text-ws-muted">
                        {formatDate(latestFrame.timestamp)}
                      </span>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="py-8 text-center text-xs text-ws-muted space-y-2">
                  <AlertTriangle className="w-6 h-6 text-ws-muted/60 mx-auto" />
                  <p>
                    {isStreaming
                      ? 'Streaming CSI waveforms without a trained classifier selected.'
                      : 'Start Dataset Replay with a trained model (or connect live hardware) to stream real-time predictions.'}
                  </p>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Signal Visualisations */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle>CSI Amplitude vs Time</CardTitle>
            {latestFrame && (
              <Badge variant="warning">
                {latestFrame.mode} · Sample #{latestFrame.sample_index}
              </Badge>
            )}
          </CardHeader>
          <CardContent>
            {ampData.length > 0 ? (
              <SignalChart
                data={ampData}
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
              <div className="h-60 flex items-center justify-center text-xs text-ws-muted border border-dashed border-ws-border rounded-lg">
                Awaiting CSI amplitude frames...
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>CSI Phase vs Time</CardTitle>
            <Badge variant="outline">Radians</Badge>
          </CardHeader>
          <CardContent>
            {phaseData.length > 0 ? (
              <SignalChart
                data={phaseData}
                series={[{ key: 'phase', name: 'Mean Phase (rad)', color: '#F59E0B' }]}
                height={240}
                xLabel="Time Step"
                yLabel="Phase (rad)"
              />
            ) : (
              <div className="h-60 flex items-center justify-center text-xs text-ws-muted border border-dashed border-ws-border rounded-lg">
                {latestFrame
                  ? 'Selected dataset does not include phase arrays.'
                  : 'Awaiting CSI phase frames...'}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Subcarrier Profile & Variation Heatmap */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Subcarrier Amplitude Profile</CardTitle>
            <Badge variant="outline">OFDM Subcarriers</Badge>
          </CardHeader>
          <CardContent>
            {subcarrierBarData.length > 0 ? (
              <div className="h-52">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={subcarrierBarData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1E2D44" />
                    <XAxis dataKey="sc" stroke="#94A3B8" tick={{ fontSize: 10 }} />
                    <YAxis stroke="#94A3B8" tick={{ fontSize: 10 }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#101827',
                        borderColor: '#1E2D44',
                        borderRadius: '0.65rem',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="amplitude" fill="#3B82F6" radius={[3, 3, 0, 0]} isAnimationActive={false} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="h-52 flex items-center justify-center text-xs text-ws-muted border border-dashed border-ws-border rounded-lg">
                No subcarrier snapshot available yet.
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Signal Variation Heatmap</CardTitle>
            <Badge variant="cyan">Time × Subcarrier</Badge>
          </CardHeader>
          <CardContent>
            <SubcarrierHeatmap matrix={latestFrame?.heatmap_matrix || []} />
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
