import React, { useEffect, useState } from 'react'
import { useSearchParams, Link } from 'react-router-dom'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Sliders, Play, Download, Waves, Database } from 'lucide-react'
import { apiDownload, apiFetch } from '@/lib/api'
import type { Dataset, ProcessingResult } from '@/lib/types'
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

export function SignalProcessingPage() {
  const [searchParams] = useSearchParams()
  const { toast } = useToast()

  const { data: datasets = [] } = useQuery({
    queryKey: ['datasets'],
    queryFn: () => apiFetch<Dataset[]>('/api/datasets'),
  })

  const [datasetId, setDatasetId] = useState(searchParams.get('dataset') || '')
  const [configName, setConfigName] = useState('Butterworth + IQR + Z-Score')
  const [sampleIndex, setSampleIndex] = useState(0)
  const [subcarrierIndex, setSubcarrierIndex] = useState(0)
  const [filterType, setFilterType] = useState<'none' | 'moving_average' | 'median' | 'butterworth'>('butterworth')
  const [windowSizeFilter, setWindowSizeFilter] = useState(5)
  const [kernelSize, setKernelSize] = useState(5)
  const [cutoffHz, setCutoffHz] = useState(10)
  const [samplingRateHz, setSamplingRateHz] = useState(100)
  const [order, setOrder] = useState(4)
  const [outlierMethod, setOutlierMethod] = useState<'none' | 'zscore' | 'iqr'>('iqr')
  const [outlierThreshold, setOutlierThreshold] = useState(3.0)
  const [normalization, setNormalization] = useState<'none' | 'zscore' | 'minmax' | 'robust'>('zscore')
  const [segWindow, setSegWindow] = useState(32)
  const [overlapPercent, setOverlapPercent] = useState(50)
  const [extractPhase, setExtractPhase] = useState(true)
  const [result, setResult] = useState<ProcessingResult | null>(null)

  useEffect(() => {
    if (!datasetId && datasets.length > 0) {
      setDatasetId(datasets[0].id)
    }
  }, [datasets, datasetId])

  const selectedDataset = datasets.find((d) => d.id === datasetId)

  const runMutation = useMutation({
    mutationFn: () =>
      apiFetch<ProcessingResult>('/api/processing/run', {
        method: 'POST',
        body: JSON.stringify({
          name: configName || 'Signal Processing Run',
          dataset_id: datasetId,
          sample_index: sampleIndex,
          subcarrier_index: subcarrierIndex,
          filter_type: filterType,
          filter_params: {
            window_size: windowSizeFilter,
            kernel_size: kernelSize,
            cutoff_hz: cutoffHz,
            sampling_rate_hz: samplingRateHz,
            order,
          },
          outlier_method: outlierMethod,
          outlier_threshold: outlierThreshold,
          normalization,
          window_size: segWindow,
          overlap_percent: overlapPercent,
          extract_phase: extractPhase,
          save_config: true,
        }),
      }),
    onSuccess: (res) => {
      setResult(res)
      toast({
        title: 'Signal pipeline executed',
        description: `Saved configuration ${res.config_id.slice(0, 8)} and extracted ${Object.keys(res.extracted_features || {}).length} CSI features.`,
        variant: 'success',
      })
    },
    onError: (err) => {
      toast({
        title: 'Processing failed',
        description: err instanceof Error ? err.message : 'Error',
        variant: 'error',
      })
    },
  })

  const combinedChartData =
    result?.raw_signal.map((pt, i) => ({
      t: pt.t,
      raw: pt.value,
      processed: result.processed_signal[i]?.value ?? pt.value,
    })) || []

  if (datasets.length === 0) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Signal Processing Studio"
          description="Interactive CSI filtering, phase sanitization, outlier handling, normalisation, and feature extraction."
        />
        <EmptyState
          icon={<Database className="w-6 h-6" />}
          title="No datasets available to process"
          description="Upload a CSI dataset or load the UT-HAR demonstration sample in Dataset Lab before running signal transformations."
          action={
            <Link to="/datasets">
              <Button>Open Dataset Lab</Button>
            </Link>
          }
        />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Signal Processing Studio"
        description="Configure explicit, reproducible CSI signal transformations. No transformations are applied silently."
        actions={
          result && result.config_id !== 'ephemeral' ? (
            <Button
              variant="secondary"
              onClick={() =>
                apiDownload(
                  `/api/processing/${result.config_id}/export?sample_index=${sampleIndex}`,
                  `processed_csi_${result.config_id.slice(0, 8)}.csv`
                )
              }
            >
              <Download className="w-4 h-4" />
              Export Processed CSV
            </Button>
          ) : undefined
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Configuration Panel */}
        <Card className="lg:col-span-4">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Sliders className="w-4 h-4 text-ws-cyan" />
              Pipeline Configuration
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <Label htmlFor="sp-dataset">CSI Dataset</Label>
              <Select
                id="sp-dataset"
                value={datasetId}
                onChange={(e) => {
                  setDatasetId(e.target.value)
                  setSampleIndex(0)
                  setSubcarrierIndex(0)
                }}
              >
                {datasets.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name} ({d.dimensions.join('×')})
                  </option>
                ))}
              </Select>
            </div>

            <div>
              <Label htmlFor="sp-cfg-name">Configuration Label (saved for reproducibility)</Label>
              <Input
                id="sp-cfg-name"
                value={configName}
                onChange={(e) => setConfigName(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="sp-sample">Sample Index</Label>
                <Input
                  id="sp-sample"
                  type="number"
                  min={0}
                  max={Math.max(0, (selectedDataset?.sample_count || 1) - 1)}
                  value={sampleIndex}
                  onChange={(e) => setSampleIndex(Number(e.target.value) || 0)}
                />
              </div>
              <div>
                <Label htmlFor="sp-sub">Subcarrier Index</Label>
                <Input
                  id="sp-sub"
                  type="number"
                  min={0}
                  max={Math.max(0, (selectedDataset?.num_subcarriers || 1) - 1)}
                  value={subcarrierIndex}
                  onChange={(e) => setSubcarrierIndex(Number(e.target.value) || 0)}
                />
              </div>
            </div>

            <div>
              <Label htmlFor="sp-filter">Temporal Denoising Filter</Label>
              <Select
                id="sp-filter"
                value={filterType}
                onChange={(e) => setFilterType(e.target.value as typeof filterType)}
              >
                <option value="none">None (Raw Amplitude)</option>
                <option value="moving_average">Moving Average Filter</option>
                <option value="median">Median Filter (Impulse Removal)</option>
                <option value="butterworth">Butterworth Low-Pass Filter</option>
              </Select>
            </div>

            {filterType === 'moving_average' && (
              <div>
                <Label htmlFor="sp-ma">Moving Average Window Size</Label>
                <Input
                  id="sp-ma"
                  type="number"
                  min={2}
                  max={31}
                  value={windowSizeFilter}
                  onChange={(e) => setWindowSizeFilter(Number(e.target.value) || 5)}
                />
              </div>
            )}

            {filterType === 'median' && (
              <div>
                <Label htmlFor="sp-med">Median Kernel Size (odd)</Label>
                <Input
                  id="sp-med"
                  type="number"
                  min={3}
                  max={31}
                  step={2}
                  value={kernelSize}
                  onChange={(e) => setKernelSize(Number(e.target.value) || 5)}
                />
              </div>
            )}

            {filterType === 'butterworth' && (
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <Label htmlFor="sp-cut">Cutoff (Hz)</Label>
                  <Input
                    id="sp-cut"
                    type="number"
                    min={1}
                    max={45}
                    value={cutoffHz}
                    onChange={(e) => setCutoffHz(Number(e.target.value) || 10)}
                  />
                </div>
                <div>
                  <Label htmlFor="sp-fs">Fs (Hz)</Label>
                  <Input
                    id="sp-fs"
                    type="number"
                    min={10}
                    max={1000}
                    value={samplingRateHz}
                    onChange={(e) => setSamplingRateHz(Number(e.target.value) || 100)}
                  />
                </div>
                <div>
                  <Label htmlFor="sp-ord">Order</Label>
                  <Input
                    id="sp-ord"
                    type="number"
                    min={1}
                    max={6}
                    value={order}
                    onChange={(e) => setOrder(Number(e.target.value) || 4)}
                  />
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="sp-out">Outlier Handling</Label>
                <Select
                  id="sp-out"
                  value={outlierMethod}
                  onChange={(e) => setOutlierMethod(e.target.value as typeof outlierMethod)}
                >
                  <option value="none">None</option>
                  <option value="iqr">IQR Fence Clipping</option>
                  <option value="zscore">Z-Score Clipping</option>
                </Select>
              </div>
              <div>
                <Label htmlFor="sp-out-th">Threshold</Label>
                <Input
                  id="sp-out-th"
                  type="number"
                  step={0.5}
                  min={1}
                  max={10}
                  value={outlierThreshold}
                  onChange={(e) => setOutlierThreshold(Number(e.target.value) || 3)}
                />
              </div>
            </div>

            <div>
              <Label htmlFor="sp-norm">Signal Normalisation</Label>
              <Select
                id="sp-norm"
                value={normalization}
                onChange={(e) => setNormalization(e.target.value as typeof normalization)}
              >
                <option value="none">None</option>
                <option value="zscore">Z-Score Standardisation</option>
                <option value="minmax">Min-Max [0, 1]</option>
                <option value="robust">Robust (Median / IQR)</option>
              </Select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="sp-win">Sliding Window</Label>
                <Input
                  id="sp-win"
                  type="number"
                  min={8}
                  max={256}
                  value={segWindow}
                  onChange={(e) => setSegWindow(Number(e.target.value) || 32)}
                />
              </div>
              <div>
                <Label htmlFor="sp-ov">Overlap (%)</Label>
                <Input
                  id="sp-ov"
                  type="number"
                  min={0}
                  max={90}
                  value={overlapPercent}
                  onChange={(e) => setOverlapPercent(Number(e.target.value) || 50)}
                />
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs text-ws-muted cursor-pointer">
              <input
                type="checkbox"
                checked={extractPhase}
                onChange={(e) => setExtractPhase(e.target.checked)}
                className="rounded border-ws-border bg-ws-bg2"
              />
              Process CSI phase (unwrap + linear SFO/CFO sanitization) if available
            </label>

            <Button
              className="w-full"
              onClick={() => runMutation.mutate()}
              disabled={!datasetId || runMutation.isPending}
            >
              <Play className="w-4 h-4" />
              {runMutation.isPending ? 'Processing Signal...' : 'Run Processing Pipeline'}
            </Button>
          </CardContent>
        </Card>

        {/* Results Workspace */}
        <div className="lg:col-span-8 space-y-6">
          {!result ? (
            <EmptyState
              icon={<Waves className="w-6 h-6" />}
              title="Ready to analyse CSI signals"
              description="Configure your filter, outlier handling, normalisation, and sliding-window parameters on the left, then click Run Processing Pipeline to compare raw and processed signals."
            />
          ) : (
            <>
              <Card>
                <CardHeader>
                  <CardTitle>Raw vs Processed CSI Amplitude (Subcarrier #{result.subcarrier_index})</CardTitle>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <Badge variant="accent">Filter: {result.config.filter_type}</Badge>
                    <Badge variant="cyan">Norm: {result.config.normalization}</Badge>
                    <Badge variant="outline">
                      Segments: {result.segments_count} ({result.segment_shape.join('×')})
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent>
                  <SignalChart
                    data={combinedChartData}
                    series={[
                      { key: 'raw', name: 'Raw CSI Amplitude', color: '#94A3B8', dashed: true },
                      { key: 'processed', name: 'Processed Signal', color: '#06B6D4' },
                    ]}
                    height={280}
                    xLabel="Time Step"
                    yLabel="Amplitude"
                  />
                </CardContent>
              </Card>

              {result.phase_signal && (
                <Card>
                  <CardHeader>
                    <CardTitle>Phase Processing (Raw vs Linearly Sanitized)</CardTitle>
                    <Badge variant="cyan">Unwrapped + Slope Removed</Badge>
                  </CardHeader>
                  <CardContent>
                    <SignalChart
                      data={result.phase_signal}
                      series={[
                        { key: 'raw', name: 'Raw Phase (rad)', color: '#F59E0B', dashed: true },
                        { key: 'processed', name: 'Sanitized Phase (rad)', color: '#3B82F6' },
                      ]}
                      height={220}
                      xLabel="Time Step"
                      yLabel="Phase (rad)"
                    />
                  </CardContent>
                </Card>
              )}

              {/* Quantitative Signal Statistics Comparison */}
              <Card>
                <CardHeader>
                  <CardTitle>Signal Statistics Comparison</CardTitle>
                  <span className="text-xs font-mono text-ws-muted">
                    Config ID: {result.config_id.slice(0, 8)}
                  </span>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {(
                      [
                        ['Mean', 'mean'],
                        ['Std Dev', 'std'],
                        ['Variance', 'variance'],
                        ['RMS', 'rms'],
                        ['Signal Energy', 'energy'],
                        ['Spectral Entropy', 'spectral_entropy'],
                      ] as const
                    ).map(([label, key]) => (
                      <div
                        key={key}
                        className="rounded-lg bg-ws-bg2 border border-ws-border p-3.5"
                      >
                        <p className="text-[11px] text-ws-muted">{label}</p>
                        <p className="text-base font-bold font-mono text-ws-cyan mt-1">
                          {result.processed_stats[key].toFixed(4)}
                        </p>
                        <p className="text-[11px] font-mono text-ws-muted mt-0.5">
                          Raw: {result.raw_stats[key].toFixed(4)}
                        </p>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>

              {/* Extracted ML Feature Vector Preview */}
              {result.extracted_features && (
                <Card>
                  <CardHeader>
                    <CardTitle>
                      Extracted Window Features ({Object.keys(result.extracted_features).length})
                    </CardTitle>
                    <Badge variant="outline">Input for Traditional ML & Anomaly Detector</Badge>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2 max-h-64 overflow-y-auto">
                      {Object.entries(result.extracted_features).map(([k, v]) => (
                        <div
                          key={k}
                          className="rounded-md bg-ws-bg2/80 border border-ws-border/70 px-2.5 py-2 flex flex-col"
                        >
                          <span className="text-[10px] text-ws-muted truncate" title={k}>
                            {k}
                          </span>
                          <span className="text-xs font-mono text-ws-text mt-0.5">
                            {Number(v).toFixed(4)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  )
}
