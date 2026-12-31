import React from 'react'
import { cn } from '@/lib/utils'

export function Card({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'rounded-xl bg-ws-card border border-ws-border/90 shadow-sm',
        className
      )}
      {...props}
    >
      {children}
    </div>
  )
}

export function CardHeader({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'flex items-center justify-between gap-3 px-5 py-4 border-b border-ws-border/70',
        className
      )}
      {...props}
    >
      {children}
    </div>
  )
}

export function CardTitle({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h3
      className={cn('text-sm font-semibold tracking-tight text-ws-text', className)}
      {...props}
    >
      {children}
    </h3>
  )
}

export function CardContent({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn('p-5', className)} {...props}>
      {children}
    </div>
  )
}

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger' | 'cyan'
  size?: 'sm' | 'md' | 'lg'
}

export function Button({
  variant = 'primary',
  size = 'md',
  className,
  ...props
}: ButtonProps) {
  const variants = {
    primary:
      'bg-ws-accent hover:bg-blue-500 text-white shadow-sm shadow-blue-500/20 disabled:opacity-50',
    cyan: 'bg-ws-cyan hover:bg-cyan-400 text-slate-950 font-semibold shadow-sm shadow-cyan-500/20 disabled:opacity-50',
    secondary:
      'bg-ws-bg2 hover:bg-slate-800 text-ws-text border border-ws-border disabled:opacity-50',
    outline:
      'bg-transparent hover:bg-ws-bg2 text-ws-text border border-ws-border disabled:opacity-50',
    ghost: 'bg-transparent hover:bg-ws-bg2/80 text-ws-muted hover:text-ws-text disabled:opacity-50',
    danger:
      'bg-ws-danger/15 hover:bg-ws-danger/25 text-red-400 border border-ws-danger/30 disabled:opacity-50',
  }
  const sizes = {
    sm: 'h-8 px-3 text-xs gap-1.5',
    md: 'h-9 px-4 text-sm gap-2',
    lg: 'h-11 px-6 text-sm gap-2',
  }
  return (
    <button
      className={cn(
        'inline-flex items-center justify-center rounded-lg font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-ws-accent/60 focus:ring-offset-1 focus:ring-offset-ws-bg disabled:cursor-not-allowed',
        variants[variant],
        sizes[size],
        className
      )}
      {...props}
    />
  )
}

interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: 'default' | 'accent' | 'cyan' | 'success' | 'warning' | 'danger' | 'outline'
}

export function Badge({ variant = 'default', className, ...props }: BadgeProps) {
  const styles = {
    default: 'bg-slate-800/90 text-slate-200 border-slate-700',
    accent: 'bg-ws-accent/15 text-blue-300 border-ws-accent/30',
    cyan: 'bg-ws-cyan/15 text-cyan-300 border-ws-cyan/30',
    success: 'bg-ws-success/15 text-emerald-300 border-ws-success/30',
    warning: 'bg-ws-warning/15 text-amber-300 border-ws-warning/30',
    danger: 'bg-ws-danger/15 text-red-300 border-ws-danger/30',
    outline: 'bg-transparent text-ws-muted border-ws-border',
  }
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium tracking-wide',
        styles[variant],
        className
      )}
      {...props}
    />
  )
}

export function Input({
  className,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn(
        'w-full h-9 rounded-lg bg-ws-bg2 border border-ws-border px-3 text-sm text-ws-text placeholder:text-ws-muted/60 focus:outline-none focus:border-ws-accent focus:ring-1 focus:ring-ws-accent/50 disabled:opacity-50',
        className
      )}
      {...props}
    />
  )
}

export function Select({
  className,
  children,
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={cn(
        'w-full h-9 rounded-lg bg-ws-bg2 border border-ws-border px-3 text-sm text-ws-text focus:outline-none focus:border-ws-accent focus:ring-1 focus:ring-ws-accent/50 disabled:opacity-50',
        className
      )}
      {...props}
    >
      {children}
    </select>
  )
}

export function Textarea({
  className,
  ...props
}: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={cn(
        'w-full rounded-lg bg-ws-bg2 border border-ws-border px-3 py-2 text-sm text-ws-text placeholder:text-ws-muted/60 focus:outline-none focus:border-ws-accent focus:ring-1 focus:ring-ws-accent/50 disabled:opacity-50',
        className
      )}
      {...props}
    />
  )
}

export function Label({
  className,
  ...props
}: React.LabelHTMLAttributes<HTMLLabelElement>) {
  return (
    <label
      className={cn('block text-xs font-medium text-ws-muted mb-1.5', className)}
      {...props}
    />
  )
}

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      className={cn('animate-pulse rounded-lg bg-slate-800/70', className)}
      aria-hidden="true"
    />
  )
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: React.ReactNode
  title: string
  description: string
  action?: React.ReactNode
}) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-12 px-6 rounded-xl border border-dashed border-ws-border bg-ws-bg2/40">
      <div className="w-12 h-12 rounded-xl bg-ws-card border border-ws-border flex items-center justify-center text-ws-cyan mb-4">
        {icon}
      </div>
      <h4 className="text-base font-semibold text-ws-text">{title}</h4>
      <p className="text-sm text-ws-muted max-w-md mt-1.5">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  variant = 'danger',
  loading = false,
  onConfirm,
  onCancel,
}: {
  open: boolean
  title: string
  description: string
  confirmLabel?: string
  variant?: 'danger' | 'primary'
  loading?: boolean
  onConfirm: () => void
  onCancel: () => void
}) {
  if (!open) return null
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-md rounded-xl bg-ws-card border border-ws-border p-6 shadow-2xl">
        <h3 className="text-base font-semibold text-ws-text">{title}</h3>
        <p className="text-sm text-ws-muted mt-2">{description}</p>
        <div className="flex justify-end gap-2.5 mt-6">
          <Button variant="outline" onClick={onCancel} disabled={loading}>
            Cancel
          </Button>
          <Button variant={variant} onClick={onConfirm} disabled={loading}>
            {loading ? 'Working...' : confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  )
}

export function PageHeader({
  title,
  description,
  badge,
  actions,
}: {
  title: string
  description?: string
  badge?: React.ReactNode
  actions?: React.ReactNode
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-5 border-b border-ws-border/70 mb-6">
      <div>
        <div className="flex items-center gap-2.5 flex-wrap">
          <h1 className="text-2xl font-bold tracking-tight text-ws-text">{title}</h1>
          {badge}
        </div>
        {description && <p className="text-sm text-ws-muted mt-1">{description}</p>}
      </div>
      {actions && <div className="flex items-center gap-2.5 flex-wrap">{actions}</div>}
    </div>
  )
}
