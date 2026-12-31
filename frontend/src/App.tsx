import React from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { useAuth } from '@/context/AuthContext'
import { AppShell } from '@/components/layout/AppShell'
import { LandingPage } from '@/pages/LandingPage'
import { LoginPage } from '@/pages/LoginPage'
import { DashboardPage } from '@/pages/DashboardPage'
import { LiveMonitoringPage } from '@/pages/LiveMonitoringPage'
import { DatasetLabPage } from '@/pages/DatasetLabPage'
import { DatasetDetailPage } from '@/pages/DatasetDetailPage'
import { SignalProcessingPage } from '@/pages/SignalProcessingPage'
import { ModelLabPage } from '@/pages/ModelLabPage'
import { AnalyticsPage } from '@/pages/AnalyticsPage'
import { ActivityPage } from '@/pages/ActivityPage'
import { EventsPage } from '@/pages/EventsPage'
import { ExperimentsPage } from '@/pages/ExperimentsPage'
import { ExperimentDetailPage } from '@/pages/ExperimentDetailPage'
import { DevicesPage } from '@/pages/DevicesPage'
import { SettingsPage } from '@/pages/SettingsPage'
import { Skeleton } from '@/components/ui'

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isLoading } = useAuth()
  const location = useLocation()

  if (isLoading) {
    return (
      <div className="min-h-screen bg-ws-bg flex items-center justify-center p-8">
        <div className="w-full max-w-md space-y-3">
          <Skeleton className="h-8 w-40 mx-auto" />
          <Skeleton className="h-4 w-64 mx-auto" />
        </div>
      </div>
    )
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />
  }

  return <>{children}</>
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route
        element={
          <ProtectedRoute>
            <AppShell />
          </ProtectedRoute>
        }
      >
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/monitoring" element={<LiveMonitoringPage />} />
        <Route path="/datasets" element={<DatasetLabPage />} />
        <Route path="/datasets/:id" element={<DatasetDetailPage />} />
        <Route path="/signal-processing" element={<SignalProcessingPage />} />
        <Route path="/models" element={<ModelLabPage />} />
        <Route path="/analytics" element={<AnalyticsPage />} />
        <Route path="/activity" element={<ActivityPage />} />
        <Route path="/events" element={<EventsPage />} />
        <Route path="/experiments" element={<ExperimentsPage />} />
        <Route path="/experiments/:id" element={<ExperimentDetailPage />} />
        <Route path="/devices" element={<DevicesPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Route>
    </Routes>
  )
}
