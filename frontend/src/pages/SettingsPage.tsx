import React, { useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { User as UserIcon, Shield, Bell, Server, Info, Save, CheckCircle2 } from 'lucide-react'
import { apiFetch, getApiBaseUrl } from '@/lib/api'
import { useAuth } from '@/context/AuthContext'
import { useToast } from '@/context/ToastContext'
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

export function SettingsPage() {
  const { user, refreshUser } = useAuth()
  const { toast } = useToast()

  const prefs = (user?.preferences || {}) as Record<string, unknown>
  const [fullName, setFullName] = useState(user?.full_name || '')
  const [theme, setTheme] = useState<string>((prefs.theme as string) || 'dark')
  const [notifyAnomalies, setNotifyAnomalies] = useState<boolean>(
    prefs.notify_anomalies !== undefined ? Boolean(prefs.notify_anomalies) : true
  )
  const [notifyTraining, setNotifyTraining] = useState<boolean>(
    prefs.notify_training !== undefined ? Boolean(prefs.notify_training) : true
  )
  const [retentionDays, setRetentionDays] = useState<number>(
    Number(prefs.data_retention_days) || 90
  )
  const [apiUrl, setApiUrl] = useState(getApiBaseUrl())

  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')

  const { data: health, refetch: checkHealth } = useQuery({
    queryKey: ['api-health'],
    queryFn: () =>
      apiFetch<{ status: string; version: string; database: string; timestamp: string }>(
        '/api/health'
      ),
  })

  const profileMutation = useMutation({
    mutationFn: () =>
      apiFetch('/api/auth/me', {
        method: 'PATCH',
        body: JSON.stringify({
          full_name: fullName.trim(),
          preferences: {
            theme,
            notify_anomalies: notifyAnomalies,
            notify_training: notifyTraining,
            data_retention_days: retentionDays,
          },
        }),
      }),
    onSuccess: async () => {
      document.documentElement.classList.toggle('light', theme === 'light')
      await refreshUser()
      toast({ title: 'Settings saved', variant: 'success' })
    },
    onError: (err) => {
      toast({
        title: 'Failed to save settings',
        description: err instanceof Error ? err.message : 'Error',
        variant: 'error',
      })
    },
  })

  const passwordMutation = useMutation({
    mutationFn: () =>
      apiFetch('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({
          current_password: currentPassword,
          new_password: newPassword,
        }),
      }),
    onSuccess: () => {
      setCurrentPassword('')
      setNewPassword('')
      toast({ title: 'Password updated', description: 'Stored securely with PBKDF2-SHA256.', variant: 'success' })
    },
    onError: (err) => {
      toast({
        title: 'Password update failed',
        description: err instanceof Error ? err.message : 'Error',
        variant: 'error',
      })
    },
  })

  const saveApiUrl = () => {
    if (apiUrl.trim()) localStorage.setItem('wisense_api_url', apiUrl.trim())
    else localStorage.removeItem('wisense_api_url')
    checkHealth()
    toast({ title: 'API endpoint updated', description: apiUrl.trim() || 'Using same-origin proxy', variant: 'info' })
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Settings & Security"
        description="Manage researcher profile, notifications, API connection, data retention, and account security."
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Profile & Preferences */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <UserIcon className="w-4 h-4 text-ws-cyan" />
              Profile, Theme & Notifications
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <Label htmlFor="set-email">Account Email</Label>
              <Input id="set-email" value={user?.email || ''} disabled />
            </div>
            <div>
              <Label htmlFor="set-name">Display Name</Label>
              <Input
                id="set-name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="set-theme">Application Theme</Label>
                <Select id="set-theme" value={theme} onChange={(e) => setTheme(e.target.value)}>
                  <option value="dark">Dark Research Navy (Default)</option>
                  <option value="light">Light High-Contrast</option>
                </Select>
              </div>
              <div>
                <Label htmlFor="set-ret">Data Retention (Days)</Label>
                <Input
                  id="set-ret"
                  type="number"
                  min={7}
                  max={3650}
                  value={retentionDays}
                  onChange={(e) => setRetentionDays(Number(e.target.value) || 90)}
                />
              </div>
            </div>
            <div className="space-y-2 pt-1">
              <p className="text-xs font-medium text-ws-muted flex items-center gap-1.5">
                <Bell className="w-3.5 h-3.5" /> Notification Preferences
              </p>
              <label className="flex items-center gap-2 text-xs text-ws-text cursor-pointer">
                <input
                  type="checkbox"
                  checked={notifyAnomalies}
                  onChange={(e) => setNotifyAnomalies(e.target.checked)}
                />
                Show toast alerts for unknown activities and CSI anomalies
              </label>
              <label className="flex items-center gap-2 text-xs text-ws-text cursor-pointer">
                <input
                  type="checkbox"
                  checked={notifyTraining}
                  onChange={(e) => setNotifyTraining(e.target.checked)}
                />
                Notify when background model training jobs finish
              </label>
            </div>
            <Button onClick={() => profileMutation.mutate()} disabled={profileMutation.isPending}>
              <Save className="w-4 h-4" />
              {profileMutation.isPending ? 'Saving...' : 'Save Preferences'}
            </Button>
          </CardContent>
        </Card>

        {/* Security */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Shield className="w-4 h-4 text-ws-accent" />
              Account Security
            </CardTitle>
            <Badge variant="success">PBKDF2-SHA256 + JWT</Badge>
          </CardHeader>
          <CardContent className="space-y-4">
            <form
              onSubmit={(e) => {
                e.preventDefault()
                if (newPassword.length < 8) {
                  toast({ title: 'Password must be at least 8 characters', variant: 'warning' })
                  return
                }
                passwordMutation.mutate()
              }}
              className="space-y-4"
            >
              <div>
                <Label htmlFor="cur-pw">Current Password</Label>
                <Input
                  id="cur-pw"
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  required
                />
              </div>
              <div>
                <Label htmlFor="new-pw">New Password (min 8 characters)</Label>
                <Input
                  id="new-pw"
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                />
              </div>
              <Button type="submit" variant="secondary" disabled={passwordMutation.isPending}>
                Update Password
              </Button>
            </form>
            <p className="text-[11px] text-ws-muted pt-2 border-t border-ws-border/60">
              Passwords are salted per-user and hashed with 260,000 iterations of PBKDF2-SHA256. Plain-text passwords are never stored.
            </p>
          </CardContent>
        </Card>

        {/* API Configuration */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Server className="w-4 h-4 text-ws-cyan" />
              API Configuration
            </CardTitle>
            <Badge variant={health?.status === 'ok' ? 'success' : 'warning'}>
              <CheckCircle2 className="w-3 h-3" />
              {health?.status || 'checking'}
            </Badge>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <Label htmlFor="api-url">Backend API Base URL (leave blank for Vite proxy)</Label>
              <Input
                id="api-url"
                value={apiUrl}
                onChange={(e) => setApiUrl(e.target.value)}
                placeholder="http://localhost:8000"
              />
            </div>
            <div className="flex items-center gap-2.5">
              <Button variant="secondary" onClick={saveApiUrl}>
                Apply & Test Connection
              </Button>
              <a
                href={`${getApiBaseUrl() || 'http://localhost:8000'}/docs`}
                target="_blank"
                rel="noreferrer"
                className="text-xs text-ws-cyan hover:underline"
              >
                Open FastAPI Swagger Docs →
              </a>
            </div>
          </CardContent>
        </Card>

        {/* About WiSense */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Info className="w-4 h-4 text-ws-cyan" />
              About WiSense
            </CardTitle>
            <Badge variant="cyan">v{health?.version || '1.0.0'}</Badge>
          </CardHeader>
          <CardContent className="space-y-2.5 text-xs text-ws-muted leading-relaxed">
            <p className="text-ws-text font-semibold">
              WiSense — Intelligence Beyond Vision
            </p>
            <p>
              Modular Wi-Fi Channel State Information (CSI) Human Activity Recognition and Wireless
              Sensing Research Platform built with React, TypeScript, FastAPI, PostgreSQL, Scikit-learn,
              PyTorch, and SHAP.
            </p>
            <div className="grid grid-cols-2 gap-2 pt-2 font-mono text-[11px]">
              <div className="rounded-lg bg-ws-bg2 p-2.5 border border-ws-border">
                <span className="text-ws-muted block">Software Version</span>
                <span className="text-ws-text">{health?.version || '1.0.0'}</span>
              </div>
              <div className="rounded-lg bg-ws-bg2 p-2.5 border border-ws-border">
                <span className="text-ws-muted block">Database Status</span>
                <span className="text-ws-success">{health?.database || 'connected'}</span>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
