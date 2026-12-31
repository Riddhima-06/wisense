import React, { useState } from 'react'
import { Link, useNavigate, useLocation } from 'react-router-dom'
import { Lock, Mail, User, ArrowRight, AlertCircle } from 'lucide-react'
import { WiSenseLogo } from '@/components/layout/WiSenseLogo'
import { Button, Card, CardContent, Input, Label } from '@/components/ui'
import { useAuth } from '@/context/AuthContext'
import { useToast } from '@/context/ToastContext'

export function LoginPage() {
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [email, setEmail] = useState('researcher@wisense.dev')
  const [password, setPassword] = useState('WiSenseResearch2026!')
  const [fullName, setFullName] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const { login, register } = useAuth()
  const { toast } = useToast()
  const navigate = useNavigate()
  const location = useLocation()
  const from = (location.state as { from?: string } | null)?.from || '/dashboard'

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!email.trim() || !password.trim()) {
      setError('Email and password are required.')
      return
    }
    if (mode === 'register') {
      if (!fullName.trim()) {
        setError('Full name is required to create an account.')
        return
      }
      if (password.length < 8) {
        setError('Password must be at least 8 characters long.')
        return
      }
    }
    setSubmitting(true)
    try {
      if (mode === 'login') {
        await login(email.trim(), password)
        toast({ title: 'Signed in', description: 'Welcome back to WiSense.', variant: 'success' })
      } else {
        await register(email.trim(), password, fullName.trim())
        toast({ title: 'Account created', description: 'Signed in to WiSense.', variant: 'success' })
      }
      navigate(from, { replace: true })
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Authentication failed'
      setError(msg)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="min-h-screen bg-ws-bg signal-grid-bg flex flex-col items-center justify-center p-4">
      <div className="mb-8">
        <Link to="/">
          <WiSenseLogo size="lg" showTagline />
        </Link>
      </div>
      <Card className="w-full max-w-md shadow-2xl">
        <CardContent className="p-6 sm:p-7">
          <div className="flex rounded-lg bg-ws-bg2 p-1 border border-ws-border mb-6">
            <button
              type="button"
              onClick={() => {
                setMode('login')
                setError(null)
              }}
              className={`flex-1 py-2 text-xs font-semibold rounded-md transition-colors ${
                mode === 'login' ? 'bg-ws-accent text-white' : 'text-ws-muted hover:text-ws-text'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register')
                setError(null)
              }}
              className={`flex-1 py-2 text-xs font-semibold rounded-md transition-colors ${
                mode === 'register' ? 'bg-ws-accent text-white' : 'text-ws-muted hover:text-ws-text'
              }`}
            >
              Create Account
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            {mode === 'register' && (
              <div>
                <Label htmlFor="full-name">Full Name</Label>
                <div className="relative">
                  <User className="w-4 h-4 text-ws-muted absolute left-3 top-1/2 -translate-y-1/2" />
                  <Input
                    id="full-name"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Dr. Ada Lovelace"
                    className="pl-9"
                    required
                  />
                </div>
              </div>
            )}

            <div>
              <Label htmlFor="email">Email Address</Label>
              <div className="relative">
                <Mail className="w-4 h-4 text-ws-muted absolute left-3 top-1/2 -translate-y-1/2" />
                <Input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="researcher@wisense.dev"
                  className="pl-9"
                  required
                />
              </div>
            </div>

            <div>
              <Label htmlFor="password">Password</Label>
              <div className="relative">
                <Lock className="w-4 h-4 text-ws-muted absolute left-3 top-1/2 -translate-y-1/2" />
                <Input
                  id="password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                  className="pl-9"
                  required
                />
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg bg-ws-danger/10 border border-ws-danger/30 p-3 text-xs text-red-300"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <Button type="submit" className="w-full" size="lg" disabled={submitting}>
              {submitting
                ? 'Authenticating...'
                : mode === 'login'
                  ? 'Sign In to Workspace'
                  : 'Create Researcher Account'}
              <ArrowRight className="w-4 h-4" />
            </Button>
          </form>

          {mode === 'login' && (
            <div className="mt-5 rounded-lg bg-ws-bg2/90 border border-ws-border p-3 text-[11px] text-ws-muted">
              <p className="font-semibold text-ws-text mb-1">Local Development Credentials</p>
              <p>
                Default bootstrap researcher account (hashed with PBKDF2-SHA256 in DB):{' '}
                <code className="text-ws-cyan">researcher@wisense.dev</code> /{' '}
                <code className="text-ws-cyan">WiSenseResearch2026!</code>
              </p>
            </div>
          )}
        </CardContent>
      </Card>
      <Link to="/" className="mt-6 text-xs text-ws-muted hover:text-ws-text">
        ← Back to WiSense overview
      </Link>
    </div>
  )
}
