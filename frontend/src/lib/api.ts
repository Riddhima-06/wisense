const DEFAULT_API_BASE = import.meta.env.VITE_API_BASE_URL || ''

export function getApiBaseUrl(): string {
  const stored = localStorage.getItem('wisense_api_url')
  if (stored && stored.trim()) return stored.replace(/\/+$/, '')
  return DEFAULT_API_BASE.replace(/\/+$/, '')
}

export function getWsBaseUrl(): string {
  const api = getApiBaseUrl()
  if (api.startsWith('https://')) return api.replace('https://', 'wss://')
  if (api.startsWith('http://')) return api.replace('http://', 'ws://')
  const envWs = import.meta.env.VITE_WS_BASE_URL
  if (envWs) return envWs.replace(/\/+$/, '')
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
  return `${proto}//${window.location.host}`
}

export function getAuthToken(): string | null {
  return localStorage.getItem('wisense_token')
}

export function setAuthToken(token: string | null): void {
  if (token) localStorage.setItem('wisense_token', token)
  else localStorage.removeItem('wisense_token')
}

export class ApiError extends Error {
  status: number
  detail: string

  constructor(status: number, detail: string) {
    super(detail)
    this.status = status
    this.detail = detail
  }
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const token = getAuthToken()
  const headers = new Headers(options.headers || {})
  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`)
  }

  const url = `${getApiBaseUrl()}${path}`
  const res = await fetch(url, { ...options, headers })

  if (!res.ok) {
    let detail =
      res.status >= 500
        ? `Backend error (HTTP ${res.status}). Ensure the FastAPI server is running on port 8000 and DATABASE_URL is reachable.`
        : `Request failed with status ${res.status}`
    try {
      const data = await res.json()
      if (typeof data?.detail === 'string') detail = data.detail
      else if (Array.isArray(data?.detail)) {
        detail = data.detail.map((e: { msg?: string }) => e.msg || JSON.stringify(e)).join('; ')
      }
    } catch {
      // ignore non-json error bodies (e.g. Vite proxy ECONNREFUSED 500)
    }
    throw new ApiError(res.status, detail)
  }

  if (res.status === 204) return undefined as T
  const contentType = res.headers.get('content-type') || ''
  if (contentType.includes('application/json')) {
    return (await res.json()) as T
  }
  return (await res.text()) as unknown as T
}

export async function apiDownload(path: string, filename: string): Promise<void> {
  const token = getAuthToken()
  const headers: Record<string, string> = {}
  if (token) headers.Authorization = `Bearer ${token}`
  const res = await fetch(`${getApiBaseUrl()}${path}`, { headers })
  if (!res.ok) {
    throw new ApiError(res.status, `Download failed (${res.status})`)
  }
  const blob = await res.blob()
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}
