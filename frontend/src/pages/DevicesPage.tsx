import React, { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Cpu, Plus, RefreshCw, Trash2, WifiOff, Terminal, CheckCircle2 } from 'lucide-react'
import { apiFetch } from '@/lib/api'
import type { DeviceRecord } from '@/lib/types'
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
import { useToast } from '@/context/ToastContext'
import { formatDate } from '@/lib/utils'

export function DevicesPage() {
  const queryClient = useQueryClient()
  const { toast } = useToast()

  const { data: devices = [] } = useQuery({
    queryKey: ['devices'],
    queryFn: () => apiFetch<DeviceRecord[]>('/api/devices'),
  })

  const [name, setName] = useState('')
  const [deviceId, setDeviceId] = useState('')
  const [deviceType, setDeviceType] = useState<'esp32_csi' | 'esp32_s3_csi' | 'intel_5300' | 'nexmon_csi'>('esp32_csi')
  const [transport, setTransport] = useState<'usb_serial' | 'wifi_socket' | 'websocket_bridge'>('usb_serial')
  const [portOrHost, setPortOrHost] = useState('COM3')
  const [baudOrPort, setBaudOrPort] = useState('921600')
  const [deleteTarget, setDeleteTarget] = useState<DeviceRecord | null>(null)
  const [probeOutput, setProbeOutput] = useState<string | null>(null)

  const createMutation = useMutation({
    mutationFn: () => {
      const config =
        transport === 'usb_serial'
          ? { port: portOrHost.trim(), baud_rate: Number(baudOrPort) || 921600 }
          : transport === 'wifi_socket'
            ? { host: portOrHost.trim(), port: Number(baudOrPort) || 5500 }
            : { bridge_url: portOrHost.trim() || 'ws://localhost:8000/ws/live' }
      return apiFetch<DeviceRecord>('/api/devices', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          device_identifier: deviceId.trim(),
          device_type: deviceType,
          transport,
          config,
        }),
      })
    },
    onSuccess: (dev) => {
      queryClient.invalidateQueries({ queryKey: ['devices'] })
      setName('')
      setDeviceId('')
      toast({
        title: 'CSI receiver registered',
        description: `${dev.name} added in honest disconnected state until hardware responds.`,
        variant: 'success',
      })
    },
    onError: (err) => {
      toast({
        title: 'Registration failed',
        description: err instanceof Error ? err.message : 'Error',
        variant: 'error',
      })
    },
  })

  const probeMutation = useMutation({
    mutationFn: (id: string) =>
      apiFetch<{ connected: boolean; status: string; message: string }>(`/api/devices/${id}/probe`, {
        method: 'POST',
      }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['devices'] })
      queryClient.invalidateQueries({ queryKey: ['events'] })
      setProbeOutput(res.message)
      toast({
        title: res.connected ? 'Device reachable' : 'Device disconnected',
        description: res.message,
        variant: res.connected ? 'success' : 'warning',
      })
    },
  })

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/devices/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['devices'] })
      setDeleteTarget(null)
      toast({ title: 'Device removed', variant: 'info' })
    },
  })

  return (
    <div className="space-y-6">
      <PageHeader
        title="Device Management"
        description="Configure hardware CSI receiver adapters (ESP32, ESP32-S3, Intel 5300, Nexmon). Never fabricates a connected device."
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Plus className="w-4 h-4 text-ws-cyan" />
              Register Hardware Receiver
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={(e) => {
                e.preventDefault()
                if (!name.trim() || !deviceId.trim()) {
                  toast({ title: 'Name and identifier are required', variant: 'warning' })
                  return
                }
                createMutation.mutate()
              }}
              className="space-y-4"
            >
              <div>
                <Label htmlFor="dev-name">Device Name</Label>
                <Input
                  id="dev-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Lab Room A — ESP32-S3 Receiver"
                  required
                />
              </div>
              <div>
                <Label htmlFor="dev-id">Device Identifier / MAC</Label>
                <Input
                  id="dev-id"
                  value={deviceId}
                  onChange={(e) => setDeviceId(e.target.value)}
                  placeholder="e.g. ESP32-CSI-01 or AA:BB:CC:DD:EE:FF"
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label htmlFor="dev-type">Hardware Type</Label>
                  <Select
                    id="dev-type"
                    value={deviceType}
                    onChange={(e) => setDeviceType(e.target.value as typeof deviceType)}
                  >
                    <option value="esp32_csi">ESP32 (esp-csi)</option>
                    <option value="esp32_s3_csi">ESP32-S3 (esp-csi)</option>
                    <option value="intel_5300">Intel 5300 NIC</option>
                    <option value="nexmon_csi">Nexmon CSI (RPi)</option>
                  </Select>
                </div>
                <div>
                  <Label htmlFor="dev-trans">Transport Adapter</Label>
                  <Select
                    id="dev-trans"
                    value={transport}
                    onChange={(e) => {
                      const next = e.target.value as typeof transport
                      setTransport(next)
                      if (next === 'usb_serial') {
                        setPortOrHost('COM3')
                        setBaudOrPort('921600')
                      } else if (next === 'wifi_socket') {
                        setPortOrHost('192.168.1.50')
                        setBaudOrPort('5500')
                      } else {
                        setPortOrHost('ws://localhost:8000/ws/live')
                        setBaudOrPort('')
                      }
                    }}
                  >
                    <option value="usb_serial">USB Serial</option>
                    <option value="wifi_socket">Wi-Fi Socket (TCP/UDP)</option>
                    <option value="websocket_bridge">WebSocket Bridge</option>
                  </Select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label htmlFor="dev-addr">
                    {transport === 'usb_serial'
                      ? 'Serial Port'
                      : transport === 'wifi_socket'
                        ? 'Receiver IP / Host'
                        : 'Bridge URL'}
                  </Label>
                  <Input
                    id="dev-addr"
                    value={portOrHost}
                    onChange={(e) => setPortOrHost(e.target.value)}
                  />
                </div>
                {transport !== 'websocket_bridge' && (
                  <div>
                    <Label htmlFor="dev-port">
                      {transport === 'usb_serial' ? 'Baud Rate' : 'TCP/UDP Port'}
                    </Label>
                    <Input
                      id="dev-port"
                      value={baudOrPort}
                      onChange={(e) => setBaudOrPort(e.target.value)}
                    />
                  </div>
                )}
              </div>

              <Button type="submit" className="w-full" disabled={createMutation.isPending}>
                <Cpu className="w-4 h-4" />
                {createMutation.isPending ? 'Registering...' : 'Register Receiver'}
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* ESP32 Integration Blueprint */}
        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Terminal className="w-4 h-4 text-ws-cyan" />
              ESP32 CSI Hardware Integration Guide
            </CardTitle>
            <Badge variant="outline">Adapter Interface Ready</Badge>
          </CardHeader>
          <CardContent className="space-y-4 text-xs text-ws-muted leading-relaxed">
            <p>
              WiSense implements a pluggable <code className="text-ws-cyan">DeviceAdapter</code>{' '}
              architecture supporting <strong className="text-ws-text">USB Serial</strong>,{' '}
              <strong className="text-ws-text">Wi-Fi Socket</strong>, and{' '}
              <strong className="text-ws-text">WebSocket Bridge</strong> transports. No physical ESP32
              receiver is simulated or falsely shown as online.
            </p>
            <div className="rounded-lg bg-ws-bg border border-ws-border p-3.5 font-mono text-[11px] text-slate-300 space-y-1.5">
              <p className="text-ws-cyan"># Expected Espressif esp-csi packet format (parsed by parse_esp32_csi_line):</p>
              <p>CSI_DATA,STA,AA:BB:CC:DD:EE:FF,-48,11,...,[i0,q0,i1,q1,...,i63,q63]</p>
              <p className="text-ws-muted pt-1">
                Amplitude = sqrt(I² + Q²) · Phase = atan2(Q, I)
              </p>
            </div>
            <ol className="list-decimal pl-5 space-y-1.5">
              <li>Flash an ESP32 or ESP32-S3 with Espressif&apos;s official <code className="text-ws-text">esp-csi</code> firmware (csi_recv example).</li>
              <li>Connect the board over USB Serial (921600 baud) or point its UDP/TCP forwarder to the WiSense backend host.</li>
              <li>Register the receiver on the left, click <strong className="text-ws-text">Probe Connection</strong>, and open <strong className="text-ws-text">Live Monitoring</strong>.</li>
            </ol>
            {probeOutput && (
              <div className="rounded-lg bg-ws-warning/10 border border-ws-warning/30 p-3 text-amber-200">
                <strong>Last Hardware Probe Result:</strong> {probeOutput}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Registered Devices List */}
      <Card>
        <CardHeader>
          <CardTitle>Registered CSI Receivers ({devices.length})</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {devices.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={<WifiOff className="w-6 h-6" />}
                title="No hardware CSI receivers registered"
                description="Register an ESP32 / ESP32-S3 receiver above to configure serial, socket, or WebSocket bridge parameters."
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-ws-bg2/60 text-ws-muted border-b border-ws-border">
                  <tr>
                    <th className="px-4 py-3 text-left">Device</th>
                    <th className="px-4 py-3 text-left">Type / Transport</th>
                    <th className="px-4 py-3 text-left">Configuration</th>
                    <th className="px-4 py-3 text-left">Status</th>
                    <th className="px-4 py-3 text-right">Packets</th>
                    <th className="px-4 py-3 text-left">Last Packet</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ws-border/60">
                  {devices.map((d) => (
                    <tr key={d.id} className="hover:bg-ws-bg2/40">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-ws-text">{d.name}</p>
                        <p className="font-mono text-[10px] text-ws-muted">{d.device_identifier}</p>
                      </td>
                      <td className="px-4 py-3 font-mono text-ws-muted">
                        {d.device_type} · {d.transport}
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] text-slate-300">
                        {JSON.stringify(d.config)}
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={d.status === 'connected' ? 'success' : 'warning'}>
                          {d.status === 'connected' ? (
                            <CheckCircle2 className="w-3 h-3" />
                          ) : (
                            <WifiOff className="w-3 h-3" />
                          )}
                          {d.status}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right font-mono">{d.packet_count}</td>
                      <td className="px-4 py-3 text-ws-muted">{formatDate(d.last_packet_at)}</td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex gap-1.5">
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => probeMutation.mutate(d.id)}
                            disabled={probeMutation.isPending}
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                            Probe
                          </Button>
                          <Button
                            variant="danger"
                            size="sm"
                            aria-label={`Delete ${d.name}`}
                            onClick={() => setDeleteTarget(d)}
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
        title="Remove CSI Device"
        description={`Remove registered receiver "${deleteTarget?.name}"?`}
        confirmLabel="Remove"
        loading={deleteMutation.isPending}
        onConfirm={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  )
}
