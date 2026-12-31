import React from 'react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import App from '@/App'
import { AuthProvider } from '@/context/AuthContext'
import { ToastProvider } from '@/context/ToastContext'

function renderApp(initialRoute = '/') {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[initialRoute]}>
        <ToastProvider>
          <AuthProvider>
            <App />
          </AuthProvider>
        </ToastProvider>
      </MemoryRouter>
    </QueryClientProvider>
  )
}

describe('WiSense Frontend Navigation & Validation', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.restoreAllMocks()
  })

  it('renders the public Landing Page with hero heading and primary actions', () => {
    renderApp('/')
    expect(screen.getByText('Understand Human Activity Through Wi-Fi.')).toBeInTheDocument()
    expect(screen.getAllByText('Launch Dashboard').length).toBeGreaterThan(0)
    expect(screen.getByText('Explore Platform')).toBeInTheDocument()
    expect(screen.getByText('View Research')).toBeInTheDocument()
  })

  it('redirects unauthenticated users from protected /dashboard to /login', async () => {
    renderApp('/dashboard')
    await waitFor(() => {
      expect(screen.getByText('Sign In to Workspace')).toBeInTheDocument()
    })
  })

  it('validates registration form fields before sending request', async () => {
    renderApp('/login')
    fireEvent.click(screen.getByRole('button', { name: 'Create Account' }))

    const emailInput = screen.getByLabelText('Email Address')
    const pwInput = screen.getByLabelText('Password')
    fireEvent.change(emailInput, { target: { value: 'student@uni.edu' } })
    fireEvent.change(pwInput, { target: { value: 'short' } })

    fireEvent.click(screen.getByRole('button', { name: /Create Researcher Account/i }))
    expect(
      await screen.findByText('Full name is required to create an account.')
    ).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('Full Name'), { target: { value: 'Ada Researcher' } })
    fireEvent.click(screen.getByRole('button', { name: /Create Researcher Account/i }))
    expect(
      await screen.findByText('Password must be at least 8 characters long.')
    ).toBeInTheDocument()
  })

  it('renders authenticated workspace navigation and navigates to Dataset Lab', async () => {
    localStorage.setItem('wisense_token', 'fake-jwt-token')
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input)
      if (url.includes('/api/auth/me')) {
        return new Response(
          JSON.stringify({
            id: 'u1',
            email: 'researcher@wisense.dev',
            full_name: 'Dr. Alex Rivera',
            role: 'admin',
            preferences: {},
            created_at: new Date().toISOString(),
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      }
      if (url.includes('/api/datasets/adapters')) {
        return new Response(
          JSON.stringify({
            adapters: [
              {
                adapter_id: 'ut_har',
                display_name: 'UT-HAR',
                supported_extensions: ['.csv', '.npz', '.npy'],
                expected_schema: 'UT-HAR schema',
                status: 'ready',
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      }
      if (url.includes('/api/datasets')) {
        return new Response(JSON.stringify([]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      }
      return new Response(JSON.stringify([]), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    })

    renderApp('/datasets')
    expect(await screen.findByRole('heading', { name: 'Dataset Lab' })).toBeInTheDocument()
    expect(screen.getByText('Upload CSI Dataset')).toBeInTheDocument()
    expect(screen.getByText('Load UT-HAR Demo Sample')).toBeInTheDocument()
  })
})
