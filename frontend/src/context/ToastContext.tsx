import React, { createContext, useCallback, useContext, useState } from 'react'
import { CheckCircle2, AlertTriangle, XCircle, Info, X } from 'lucide-react'

export type ToastVariant = 'success' | 'error' | 'warning' | 'info'

interface Toast {
  id: string
  title: string
  description?: string
  variant: ToastVariant
}

interface ToastContextValue {
  toast: (t: Omit<Toast, 'id'>) => void
}

const ToastContext = createContext<ToastContextValue | null>(null)

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([])

  const remove = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id))
  }, [])

  const toast = useCallback(
    (t: Omit<Toast, 'id'>) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
      setToasts((prev) => [...prev.slice(-4), { ...t, id }])
      setTimeout(() => remove(id), 4800)
    },
    [remove]
  )

  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      <div
        aria-live="polite"
        className="fixed bottom-4 right-4 z-50 flex flex-col gap-2.5 max-w-sm w-full pointer-events-none px-4 sm:px-0"
      >
        {toasts.map((t) => {
          const Icon =
            t.variant === 'success'
              ? CheckCircle2
              : t.variant === 'error'
                ? XCircle
                : t.variant === 'warning'
                  ? AlertTriangle
                  : Info
          const borderColor =
            t.variant === 'success'
              ? 'border-ws-success/40'
              : t.variant === 'error'
                ? 'border-ws-danger/40'
                : t.variant === 'warning'
                  ? 'border-ws-warning/40'
                  : 'border-ws-accent/40'
          const iconColor =
            t.variant === 'success'
              ? 'text-ws-success'
              : t.variant === 'error'
                ? 'text-ws-danger'
                : t.variant === 'warning'
                  ? 'text-ws-warning'
                  : 'text-ws-accent'
          return (
            <div
              key={t.id}
              role="status"
              className={`pointer-events-auto flex items-start gap-3 rounded-xl bg-ws-card/95 backdrop-blur-md border ${borderColor} p-3.5 shadow-2xl text-sm`}
            >
              <Icon className={`w-5 h-5 mt-0.5 shrink-0 ${iconColor}`} />
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-ws-text">{t.title}</p>
                {t.description && (
                  <p className="text-xs text-ws-muted mt-0.5 break-words">{t.description}</p>
                )}
              </div>
              <button
                onClick={() => remove(t.id)}
                aria-label="Dismiss notification"
                className="text-ws-muted hover:text-ws-text p-0.5 rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )
        })}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast() {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error('useToast must be used within ToastProvider')
  return ctx
}
