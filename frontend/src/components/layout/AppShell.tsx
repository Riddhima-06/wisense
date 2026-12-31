import React, { useMemo, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  LayoutDashboard,
  Radio,
  Database,
  Sliders,
  BrainCircuit,
  BarChart3,
  Activity,
  BellRing,
  FlaskConical,
  Cpu,
  Settings,
  Search,
  Menu,
  X,
  LogOut,
  ChevronRight,
  User as UserIcon,
  ExternalLink,
} from 'lucide-react'
import { WiSenseLogo } from './WiSenseLogo'
import { useAuth } from '@/context/AuthContext'
import { cn } from '@/lib/utils'

interface NavItem {
  label: string
  to: string
  icon: React.ComponentType<{ className?: string }>
  section: string
  keywords?: string[]
}

const NAV_ITEMS: NavItem[] = [
  { label: 'Dashboard', to: '/dashboard', icon: LayoutDashboard, section: 'Overview', keywords: ['home', 'summary', 'kpi'] },
  { label: 'Live Monitoring', to: '/monitoring', icon: Radio, section: 'Overview', keywords: ['websocket', 'stream', 'replay', 'csi'] },
  { label: 'Dataset Lab', to: '/datasets', icon: Database, section: 'Data & Signal', keywords: ['upload', 'ut-har', 'csv', 'npz'] },
  { label: 'Signal Processing', to: '/signal-processing', icon: Sliders, section: 'Data & Signal', keywords: ['filter', 'butterworth', 'amplitude', 'phase'] },
  { label: 'AI Model Lab', to: '/models', icon: BrainCircuit, section: 'Intelligence', keywords: ['train', 'svm', 'cnn', 'lstm', 'rf'] },
  { label: 'Model Performance', to: '/analytics', icon: BarChart3, section: 'Intelligence', keywords: ['metrics', 'confusion', 'shap', 'roc'] },
  { label: 'Activity Recognition', to: '/activity', icon: Activity, section: 'Intelligence', keywords: ['predict', 'unknown', 'anomaly'] },
  { label: 'Research Experiments', to: '/experiments', icon: FlaskConical, section: 'Research', keywords: ['runs', 'compare', 'report'] },
  { label: 'Event Centre', to: '/events', icon: BellRing, section: 'Operations', keywords: ['alerts', 'fall', 'anomaly'] },
  { label: 'Device Management', to: '/devices', icon: Cpu, section: 'Operations', keywords: ['esp32', 'hardware', 'serial'] },
  { label: 'Settings', to: '/settings', icon: Settings, section: 'System', keywords: ['profile', 'auth', 'api'] },
]

const ROUTE_TITLES: Record<string, string> = {
  dashboard: 'Dashboard',
  monitoring: 'Live Monitoring',
  datasets: 'Dataset Lab',
  'signal-processing': 'Signal Processing Studio',
  models: 'AI Model Lab',
  analytics: 'Model Performance',
  activity: 'Activity Recognition',
  events: 'Event Centre',
  experiments: 'Research Experiments',
  devices: 'Device Management',
  settings: 'Settings',
}

export function AppShell() {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [searchFocused, setSearchFocused] = useState(false)
  const [profileMenuOpen, setProfileMenuOpen] = useState(false)
  const location = useLocation()
  const navigate = useNavigate()
  const { user, logout } = useAuth()

  const breadcrumbs = useMemo(() => {
    const parts = location.pathname.split('/').filter(Boolean)
    return parts.map((part, idx) => {
      const path = '/' + parts.slice(0, idx + 1).join('/')
      const label = ROUTE_TITLES[part] || (part.length > 14 ? `${part.slice(0, 8)}…` : part)
      return { label, path }
    })
  }, [location.pathname])

  const searchMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return []
    return NAV_ITEMS.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.section.toLowerCase().includes(q) ||
        item.keywords?.some((k) => k.includes(q))
    )
  }, [searchQuery])

  const sections = useMemo(() => {
    const map = new Map<string, NavItem[]>()
    for (const item of NAV_ITEMS) {
      const list = map.get(item.section) || []
      list.push(item)
      map.set(item.section, list)
    }
    return Array.from(map.entries())
  }, [])

  const renderNav = (onSelect?: () => void) => (
    <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5" aria-label="Main navigation">
      {sections.map(([section, items]) => (
        <div key={section}>
          <p className="px-3 mb-2 text-[10px] font-semibold uppercase tracking-widest text-ws-muted/70">
            {section}
          </p>
          <div className="space-y-0.5">
            {items.map((item) => {
              const Icon = item.icon
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  onClick={onSelect}
                  className={({ isActive }) =>
                    cn(
                      'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-all',
                      isActive
                        ? 'bg-ws-accent/15 text-ws-text border border-ws-accent/30 shadow-sm'
                        : 'text-ws-muted hover:text-ws-text hover:bg-ws-card/70 border border-transparent'
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      <Icon
                        className={cn(
                          'w-4 h-4 shrink-0',
                          isActive ? 'text-ws-cyan' : 'text-ws-muted'
                        )}
                      />
                      <span className="truncate">{item.label}</span>
                      {isActive && (
                        <span className="ml-auto w-1.5 h-1.5 rounded-full bg-ws-cyan" />
                      )}
                    </>
                  )}
                </NavLink>
              )
            })}
          </div>
        </div>
      ))}
    </nav>
  )

  return (
    <div className="min-h-screen bg-ws-bg text-ws-text flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-ws-bg2 border-r border-ws-border/80 z-30">
        <div className="h-16 px-4 flex items-center justify-between border-b border-ws-border/80">
          <Link to="/" className="focus:outline-none">
            <WiSenseLogo size="sm" showTagline />
          </Link>
        </div>
        {renderNav()}
        <div className="p-3 border-t border-ws-border/80">
          <Link
            to="/"
            className="flex items-center justify-between rounded-lg px-3 py-2 text-xs text-ws-muted hover:text-ws-text hover:bg-ws-card/70 transition-colors"
          >
            <span>Public Landing Page</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </Link>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-sm"
            onClick={() => setSidebarOpen(false)}
          />
          <aside className="relative w-72 max-w-[85vw] bg-ws-bg2 border-r border-ws-border flex flex-col z-10">
            <div className="h-16 px-4 flex items-center justify-between border-b border-ws-border">
              <WiSenseLogo size="sm" />
              <button
                onClick={() => setSidebarOpen(false)}
                aria-label="Close navigation menu"
                className="p-1.5 rounded-lg text-ws-muted hover:text-ws-text"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {renderNav(() => setSidebarOpen(false))}
          </aside>
        </div>
      )}

      {/* Main Content Wrapper */}
      <div className="flex-1 flex flex-col lg:pl-64 min-w-0">
        {/* Top Navigation Bar */}
        <header className="sticky top-0 z-20 h-16 bg-ws-bg2/90 backdrop-blur-md border-b border-ws-border/80 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 rounded-lg text-ws-muted hover:text-ws-text hover:bg-ws-card"
            >
              <Menu className="w-5 h-5" />
            </button>
            {/* Breadcrumbs */}
            <nav aria-label="Breadcrumb" className="hidden sm:flex items-center gap-1.5 text-xs text-ws-muted truncate">
              <Link to="/dashboard" className="hover:text-ws-text transition-colors">
                WiSense
              </Link>
              {breadcrumbs.map((bc, idx) => (
                <React.Fragment key={bc.path}>
                  <ChevronRight className="w-3.5 h-3.5 text-ws-muted/50 shrink-0" />
                  {idx === breadcrumbs.length - 1 ? (
                    <span className="text-ws-text font-medium truncate">{bc.label}</span>
                  ) : (
                    <Link to={bc.path} className="hover:text-ws-text truncate">
                      {bc.label}
                    </Link>
                  )}
                </React.Fragment>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-3">
            {/* Global quick jump search */}
            <div className="relative w-44 sm:w-64">
              <Search className="w-4 h-4 text-ws-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
                placeholder="Search modules..."
                aria-label="Search WiSense modules"
                className="w-full h-9 rounded-lg bg-ws-bg border border-ws-border pl-9 pr-3 text-xs text-ws-text placeholder:text-ws-muted/60 focus:outline-none focus:border-ws-accent"
              />
              {searchFocused && searchMatches.length > 0 && (
                <div className="absolute right-0 mt-1.5 w-full rounded-xl bg-ws-card border border-ws-border shadow-2xl py-1.5 z-40">
                  {searchMatches.map((m) => {
                    const Icon = m.icon
                    return (
                      <button
                        key={m.to}
                        onMouseDown={() => {
                          navigate(m.to)
                          setSearchQuery('')
                        }}
                        className="w-full flex items-center gap-2.5 px-3 py-2 text-left text-xs text-ws-text hover:bg-ws-bg2"
                      >
                        <Icon className="w-3.5 h-3.5 text-ws-cyan" />
                        <span>{m.label}</span>
                        <span className="ml-auto text-[10px] text-ws-muted">{m.section}</span>
                      </button>
                    )
                  })}
                </div>
              )}
            </div>

            {/* User Profile Menu */}
            <div className="relative">
              <button
                onClick={() => setProfileMenuOpen((v) => !v)}
                className="flex items-center gap-2 rounded-lg border border-ws-border bg-ws-card px-2.5 py-1.5 text-xs hover:border-ws-accent/50 transition-colors"
                aria-label="User profile menu"
              >
                <div className="w-6 h-6 rounded-full bg-ws-accent/20 border border-ws-accent/40 flex items-center justify-center text-ws-cyan font-semibold">
                  {user?.full_name?.[0]?.toUpperCase() || <UserIcon className="w-3.5 h-3.5" />}
                </div>
                <span className="hidden md:inline max-w-[120px] truncate font-medium">
                  {user?.full_name || 'Researcher'}
                </span>
              </button>
              {profileMenuOpen && (
                <div
                  className="absolute right-0 mt-2 w-56 rounded-xl bg-ws-card border border-ws-border shadow-2xl py-1.5 z-40"
                  onMouseLeave={() => setProfileMenuOpen(false)}
                >
                  <div className="px-3.5 py-2 border-b border-ws-border/70">
                    <p className="text-xs font-semibold text-ws-text truncate">{user?.full_name}</p>
                    <p className="text-[11px] text-ws-muted truncate">{user?.email}</p>
                  </div>
                  <Link
                    to="/settings"
                    onClick={() => setProfileMenuOpen(false)}
                    className="flex items-center gap-2 px-3.5 py-2 text-xs text-ws-muted hover:text-ws-text hover:bg-ws-bg2"
                  >
                    <Settings className="w-3.5 h-3.5" />
                    Settings & Security
                  </Link>
                  <button
                    onClick={() => {
                      setProfileMenuOpen(false)
                      logout()
                      navigate('/login')
                    }}
                    className="w-full flex items-center gap-2 px-3.5 py-2 text-xs text-red-400 hover:bg-ws-bg2"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Sign Out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1520px] w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
