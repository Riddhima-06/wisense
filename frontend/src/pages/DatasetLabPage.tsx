import React, { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Database,
  Upload,
  Download,
  Trash2,
  Eye,
  Search,
  Sparkles,
  FileSpreadsheet,
  CheckCircle2,
  Info,
} from 'lucide-react'
import { apiDownload, apiFetch } from '@/lib/api'
import type { Dataset } from '@/lib/types'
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
  Skeleton,
} from '@/components/ui'
import { useToast } from '@/context/ToastContext'
import { formatBytes, formatDate } from '@/lib/utils'

interface AdapterInfo {
  adapter_id: string
  display_name: string
  supported_extensions: string[]
  expected_schema: string
  status: string
}

export function DatasetLabPage() {
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const fileInputRef = useRef<HTMLInputElement>(null)

  const [search, setSearch] = useState('')
  const [adapterFilter, setAdapterFilter] = useState('')
  const [uploadName, setUploadName] = useState('')
  const [uploadDesc, setUploadDesc] = useState('')
  const [uploadAdapter, setUploadAdapter] = useState('ut_har')
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<Dataset | null>(null)

  const { data: datasets = [], isLoading } = useQuery({
    queryKey: ['datasets', search, adapterFilter],
    queryFn: () => {
      const params = new URLSearchParams()
      if (search.trim()) params.set('search', search.trim())
      if (adapterFilter) params.set('adapter_type', adapterFilter)
      const qs = params.toString()
      return apiFetch<Dataset[]>(`/api/datasets${qs ? `?${qs}` : ''}`)
    },
  })

  const { data: adapterData } = useQuery({
    queryKey: ['dataset-adapters'],
    queryFn: () => apiFetch<{ adapters: AdapterInfo[] }>('/api/datasets/adapters'),
  })

  const uploadMutation = useMutation({
    mutationFn: async () => {
      if (!selectedFile) throw new Error('Please choose a CSV, NPZ, or NPY CSI dataset file.')
      const form = new FormData()
      form.append('file', selectedFile)
      if (uploadName.trim()) form.append('name', uploadName.trim())
      if (uploadDesc.trim()) form.append('description', uploadDesc.trim())
      form.append('adapter_type', uploadAdapter)
      return apiFetch<Dataset>('/api/datasets/upload', { method: 'POST', body: form })
    },
    onSuccess: (ds) => {
      queryClient.invalidateQueries({ queryKey: ['datasets'] })
      queryClient.invalidateQueries({ queryKey: ['system-status'] })
      setSelectedFile(null)
      setUploadName('')
      setUploadDesc('')
      if (fileInputRef.current) fileInputRef.current.value = ''
      toast({
        title: 'Dataset uploaded & validated',
        description: `${ds.name} (${ds.sample_count} windows, shape ${ds.dimensions.join('×')})`,
        variant: 'success',
      })
    },
    onError: (err) => {
      toast({
        title: 'Upload failed',
        description: err instanceof Error ? err.message : 'Validation error',
        variant: 'error',
      })
    },
  })

  const loadDemoMutation = useMutation({
    mutationFn: () => apiFetch<Dataset>('/api/datasets/load-demo', { method: 'POST' }),
    onSuccess: (ds) => {
      queryClient.invalidateQueries({ queryKey: ['datasets'] })
      queryClient.invalidateQueries({ queryKey: ['system-status'] })
      toast({
        title: 'Demo UT-HAR sample loaded',
        description: `${ds.sample_count} synthetic UT-HAR windows (explicitly labelled DEMO) ready for signal processing and ML.`,
        variant: 'success',
      })
    },
    onError: (err) => {
      toast({
        title: 'Failed to generate demo sample',
        description: err instanceof Error ? err.message : 'Error',
        variant: 'error',
      })
    },
  })

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/datasets/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['datasets'] })
      queryClient.invalidateQueries({ queryKey: ['system-status'] })
      setDeleteTarget(null)
      toast({ title: 'Dataset deleted', variant: 'info' })
    },
    onError: (err) => {
      toast({
        title: 'Delete failed',
        description: err instanceof Error ? err.message : 'Could not delete dataset',
        variant: 'error',
      })
    },
  })

  const handleDownloadSample = async (type: 'ut_har_demo_npz' | 'ut_har_demo_csv') => {
    try {
      const ext = type.endsWith('csv') ? 'csv' : 'npz'
      await apiDownload(`/api/datasets/samples/${type}`, `ut_har_demo_sample.${ext}`)
      toast({ title: 'Sample file downloaded', description: `Saved ut_har_demo_sample.${ext}`, variant: 'success' })
    } catch (err) {
      toast({
        title: 'Download failed',
        description: err instanceof Error ? err.message : 'Error',
        variant: 'error',
      })
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dataset Lab"
        description="Upload, validate, explore, and manage Wi-Fi CSI datasets through modular dataset adapters."
        actions={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => handleDownloadSample('ut_har_demo_npz')}
            >
              <Download className="w-3.5 h-3.5" />
              Sample NPZ
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => handleDownloadSample('ut_har_demo_csv')}
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Sample CSV
            </Button>
            <Button
              variant="cyan"
              size="sm"
              onClick={() => loadDemoMutation.mutate()}
              disabled={loadDemoMutation.isPending}
            >
              <Sparkles className="w-3.5 h-3.5" />
              {loadDemoMutation.isPending ? 'Generating...' : 'Load UT-HAR Demo Sample'}
            </Button>
          </>
        }
      />

      {/* Upload Form + Adapter Registry */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Upload CSI Dataset</CardTitle>
            <Badge variant="outline">CSV · NPZ · NPY (safe allow_pickle=False)</Badge>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={(e) => {
                e.preventDefault()
                uploadMutation.mutate()
              }}
              className="space-y-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="ds-name">Dataset Name (optional)</Label>
                  <Input
                    id="ds-name"
                    value={uploadName}
                    onChange={(e) => setUploadName(e.target.value)}
                    placeholder="e.g. UT-HAR Lab Recording Session 1"
                  />
                </div>
                <div>
                  <Label htmlFor="ds-adapter">Dataset Adapter</Label>
                  <Select
                    id="ds-adapter"
                    value={uploadAdapter}
                    onChange={(e) => setUploadAdapter(e.target.value)}
                  >
                    {(adapterData?.adapters || [{ adapter_id: 'ut_har', display_name: 'UT-HAR (Ready)', status: 'ready' }]).map(
                      (a) => (
                        <option key={a.adapter_id} value={a.adapter_id}>
                          {a.display_name} [{a.status === 'ready' ? 'Active' : 'Future Interface'}]
                        </option>
                      )
                    )}
                  </Select>
                </div>
              </div>

              <div>
                <Label htmlFor="ds-desc">Description / Notes</Label>
                <Input
                  id="ds-desc"
                  value={uploadDesc}
                  onChange={(e) => setUploadDesc(e.target.value)}
                  placeholder="Environment, receiver hardware, TX/RX distance, or subject notes"
                />
              </div>

              <div>
                <Label htmlFor="ds-file">CSI File (.csv, .npz, .npy)</Label>
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                  <input
                    ref={fileInputRef}
                    id="ds-file"
                    type="file"
                    accept=".csv,.npz,.npy"
                    onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                    className="block w-full text-xs text-ws-muted file:mr-3 file:py-2 file:px-3.5 file:rounded-lg file:border file:border-ws-border file:text-xs file:font-medium file:bg-ws-bg2 file:text-ws-text hover:file:bg-slate-800 cursor-pointer"
                  />
                  <Button
                    type="submit"
                    disabled={!selectedFile || uploadMutation.isPending}
                    className="shrink-0"
                  >
                    <Upload className="w-4 h-4" />
                    {uploadMutation.isPending ? 'Validating...' : 'Upload & Validate'}
                  </Button>
                </div>
                {selectedFile && (
                  <p className="text-[11px] text-ws-cyan mt-1.5">
                    Selected: {selectedFile.name} ({formatBytes(selectedFile.size)})
                  </p>
                )}
              </div>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Supported Dataset Adapters</CardTitle>
            <Info className="w-4 h-4 text-ws-muted" />
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            {(adapterData?.adapters || []).map((a) => (
              <div
                key={a.adapter_id}
                className="rounded-lg bg-ws-bg2/80 border border-ws-border/80 p-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-ws-text">{a.adapter_id}</span>
                  <Badge variant={a.status === 'ready' ? 'success' : 'outline'}>
                    {a.status === 'ready' ? 'Active' : 'Interface'}
                  </Badge>
                </div>
                <p className="text-[11px] text-ws-muted mt-1 leading-relaxed">{a.expected_schema}</p>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      {/* Dataset Catalog */}
      <Card>
        <CardHeader className="flex-wrap">
          <CardTitle>Registered Datasets ({datasets.length})</CardTitle>
          <div className="flex items-center gap-2.5 flex-wrap">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-ws-muted absolute left-3 top-1/2 -translate-y-1/2" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search datasets..."
                className="pl-8 h-8 w-48 text-xs"
              />
            </div>
            <Select
              value={adapterFilter}
              onChange={(e) => setAdapterFilter(e.target.value)}
              className="h-8 w-36 text-xs"
              aria-label="Filter by adapter"
            >
              <option value="">All Adapters</option>
              <option value="ut_har">UT-HAR</option>
              <option value="wifi_wild">WiFi-Wild</option>
              <option value="widar_3">Widar 3.0</option>
              <option value="wiar">WiAR</option>
            </Select>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-6 space-y-3">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : datasets.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={<Database className="w-6 h-6" />}
                title="No CSI datasets uploaded yet"
                description="Upload a UT-HAR CSV/NPZ/NPY dataset above, or click 'Load UT-HAR Demo Sample' to test the complete signal processing and ML workflow immediately."
                action={
                  <Button variant="cyan" onClick={() => loadDemoMutation.mutate()}>
                    <Sparkles className="w-4 h-4" />
                    Load UT-HAR Demo Sample
                  </Button>
                }
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-ws-bg2/60 text-ws-muted border-b border-ws-border">
                  <tr>
                    <th className="px-4 py-3 text-left font-medium">Dataset</th>
                    <th className="px-4 py-3 text-left font-medium">Adapter / Format</th>
                    <th className="px-4 py-3 text-left font-medium">Dimensions (N×T×S)</th>
                    <th className="px-4 py-3 text-left font-medium">Activities</th>
                    <th className="px-4 py-3 text-left font-medium">Size</th>
                    <th className="px-4 py-3 text-left font-medium">Status</th>
                    <th className="px-4 py-3 text-left font-medium">Created</th>
                    <th className="px-4 py-3 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ws-border/60">
                  {datasets.map((ds) => (
                    <tr key={ds.id} className="hover:bg-ws-bg2/40">
                      <td className="px-4 py-3">
                        <Link
                          to={`/datasets/${ds.id}`}
                          className="font-semibold text-ws-text hover:text-ws-cyan block"
                        >
                          {ds.name}
                        </Link>
                        <div className="flex items-center gap-1.5 mt-1">
                          {ds.is_demo_sample && <Badge variant="warning">DEMO / SYNTHETIC</Badge>}
                          {ds.has_phase && <Badge variant="cyan">Phase</Badge>}
                          {ds.has_subject_ids && <Badge variant="accent">Subject IDs</Badge>}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono text-ws-muted">
                        {ds.adapter_type} · .{ds.file_format}
                      </td>
                      <td className="px-4 py-3 font-mono text-ws-text">
                        {ds.dimensions.join(' × ')}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1 max-w-xs">
                          {ds.activities.slice(0, 5).map((a) => (
                            <Badge key={a} variant="outline">
                              {a}
                            </Badge>
                          ))}
                          {ds.activities.length > 5 && (
                            <Badge variant="outline">+{ds.activities.length - 5}</Badge>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono text-ws-muted">
                        {formatBytes(ds.file_size_bytes)}
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant="success">
                          <CheckCircle2 className="w-3 h-3" />
                          {ds.status}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-ws-muted whitespace-nowrap">
                        {formatDate(ds.created_at)}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <Link to={`/datasets/${ds.id}`}>
                            <Button variant="secondary" size="sm">
                              <Eye className="w-3.5 h-3.5" />
                              Inspect
                            </Button>
                          </Link>
                          <Button
                            variant="danger"
                            size="sm"
                            aria-label={`Delete ${ds.name}`}
                            onClick={() => setDeleteTarget(ds)}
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

      <ConfirmDialog
        open={!!deleteTarget}
        title="Delete CSI Dataset"
        description={`Are you sure you want to permanently delete "${deleteTarget?.name}"? Associated trained models and experiments referencing this dataset will also be removed.`}
        confirmLabel="Delete Dataset"
        loading={deleteMutation.isPending}
        onConfirm={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  )
}
