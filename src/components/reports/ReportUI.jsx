import React from 'react'
import { AlertCircle, ArrowDownRight, ArrowUpRight, Inbox, Minus, RefreshCw } from 'lucide-react'

// =========================================
// Shared building blocks for the report pages
// (Dashboard, Performance, Overdue, Duplicates)
// =========================================

// ---------- formatters ----------

export const formatNumber = (value) =>
  value === null || value === undefined || Number.isNaN(Number(value))
    ? '—'
    : Number(value).toLocaleString('en-IN')

export const formatPercent = (value, digits = 1) =>
  value === null || value === undefined || Number.isNaN(Number(value))
    ? '—'
    : `${Number(value).toFixed(digits).replace(/\.0+$/, '')}%`

export const formatDate = (value) => {
  if (!value) return '—'
  // Plain YYYY-MM-DD (hold dates, "today") is a calendar day: build it in local
  // time so it doesn't shift a day back in timezones behind UTC
  const dayMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value))
  const date = dayMatch
    ? new Date(Number(dayMatch[1]), Number(dayMatch[2]) - 1, Number(dayMatch[3]))
    : new Date(value)
  if (Number.isNaN(date.getTime())) return String(value)
  return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
}

export const formatDateTime = (value) => {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return String(value)
  return date.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export const formatRelative = (value) => {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return String(value)

  const minutes = Math.round((Date.now() - date.getTime()) / 60000)
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.round(hours / 24)
  if (days < 30) return `${days}d ago`
  return formatDate(value)
}

export const ROLE_LABELS = {
  admin: 'Admin',
  manager: 'Manager',
  tl: 'Team Leader',
  tc: 'Tele Caller',
}

export const roleLabel = (role) => ROLE_LABELS[String(role || '').toLowerCase()] || role || '—'

// ---------- lead status colours (badges + charts) ----------

export const STATUS_META = {
  New: { key: 'new', color: '#3b82f6', badge: 'bg-blue-50 text-blue-700' },
  Pending: { key: 'pending', color: '#f59e0b', badge: 'bg-amber-50 text-amber-700' },
  Complete: { key: 'complete', color: '#10b981', badge: 'bg-emerald-50 text-emerald-700' },
  Reject: { key: 'reject', color: '#ef4444', badge: 'bg-red-50 text-red-700' },
  Holding: { key: 'holding', color: '#f97316', badge: 'bg-orange-50 text-orange-700' },
  'Not Connected': { key: 'notConnected', color: '#64748b', badge: 'bg-slate-100 text-slate-700' },
}

// camelCase key -> display label ("notConnected" -> "Not Connected")
export const STATUS_LABEL_BY_KEY = Object.fromEntries(
  Object.entries(STATUS_META).map(([label, meta]) => [meta.key, label])
)

export const statusColor = (statusOrKey) =>
  STATUS_META[statusOrKey]?.color ||
  STATUS_META[STATUS_LABEL_BY_KEY[statusOrKey]]?.color ||
  '#94a3b8'

// Palette for series that are not lead statuses
export const CHART_COLORS = ['#0b38ff', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#06b6d4', '#f97316', '#64748b']

export const StatusBadge = ({ status }) => {
  const label = STATUS_LABEL_BY_KEY[status] || status
  const meta = STATUS_META[label]

  return (
    <span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${meta?.badge || 'bg-slate-100 text-slate-700'}`}>
      {label || '—'}
    </span>
  )
}

// ---------- layout ----------

export const PageHeader = ({ title, subtitle, actions }) => (
  <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
    <div className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-0.5">
      <h1 className="text-xl font-bold tracking-tight text-[var(--text)]">{title}</h1>
      {subtitle && <p className="text-xs text-[var(--muted)]">{subtitle}</p>}
    </div>
    {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
  </div>
)

export const Panel = ({ title, subtitle, actions, children, className = '', bodyClassName = '' }) => (
  <section className={`min-w-0 rounded-xl border border-[var(--border)] bg-[var(--surface)] shadow-sm ${className}`}>
    {(title || actions) && (
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] px-3.5 py-2.5">
        <div className="min-w-0">
          {title && <h2 className="text-sm font-semibold text-[var(--text)]">{title}</h2>}
          {subtitle && <p className="text-xs text-[var(--muted)]">{subtitle}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    )}
    <div className={`p-3.5 ${bodyClassName}`}>{children}</div>
  </section>
)

// Up / down change vs a previous value
export const Delta = ({ value, suffix = '', invert = false }) => {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return null

  const number = Number(value)
  const good = invert ? number < 0 : number > 0
  const Icon = number > 0 ? ArrowUpRight : number < 0 ? ArrowDownRight : Minus
  const tone = number === 0 ? 'text-slate-500' : good ? 'text-emerald-600' : 'text-red-600'

  return (
    <span className={`inline-flex items-center gap-0.5 text-xs font-semibold ${tone}`}>
      <Icon size={13} />
      {number > 0 ? '+' : ''}
      {formatNumber(number)}
      {suffix}
    </span>
  )
}

const TONES = {
  blue: 'bg-blue-50 text-blue-600',
  green: 'bg-emerald-50 text-emerald-600',
  amber: 'bg-amber-50 text-amber-600',
  red: 'bg-red-50 text-red-600',
  orange: 'bg-orange-50 text-orange-600',
  slate: 'bg-slate-100 text-slate-600',
  violet: 'bg-violet-50 text-violet-600',
}

export const StatCard = ({ label, value, hint, icon: Icon, tone = 'blue', delta, onClick, active = false }) => {
  const Wrapper = onClick ? 'button' : 'div'

  return (
    <Wrapper
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={`flex min-w-0 items-start justify-between gap-3 rounded-xl border bg-[var(--surface)] px-3.5 py-3 text-left shadow-sm transition ${
        active ? 'border-[var(--primary)] ring-1 ring-[var(--primary)]' : 'border-[var(--border)]'
      } ${onClick ? 'hover:border-[var(--primary)] hover:shadow-md' : ''}`}
    >
      <div className="min-w-0">
        <p className="truncate text-xs font-medium text-[var(--muted)]" title={typeof label === 'string' ? label : undefined}>{label}</p>
        <p className="mt-1 text-xl font-bold tabular-nums text-[var(--text)]">{value}</p>
        {(hint || delta !== undefined) && (
          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-[var(--muted)]">
            {delta}
            {hint && <span className="truncate">{hint}</span>}
          </div>
        )}
      </div>
      {Icon && (
        <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${TONES[tone] || TONES.blue}`}>
          <Icon size={16} />
        </span>
      )}
    </Wrapper>
  )
}

// ---------- states ----------

export const ErrorState = ({ message, onRetry }) => (
  <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-6 text-center">
    <AlertCircle size={20} className="text-red-500" />
    <p className="text-sm font-semibold text-red-700">Could not load data</p>
    {message && <p className="text-xs text-red-600">{message}</p>}
    {onRetry && (
      <button
        type="button"
        onClick={onRetry}
        className="mt-1 inline-flex items-center gap-1.5 rounded-md bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
      >
        <RefreshCw size={13} /> Try again
      </button>
    )}
  </div>
)

export const EmptyState = ({ title = 'No data', message }) => (
  <div className="flex flex-col items-center justify-center gap-1.5 px-4 py-8 text-center">
    <Inbox size={22} className="text-[var(--muted)]" />
    <p className="text-sm font-semibold text-[var(--text)]">{title}</p>
    {message && <p className="text-xs text-[var(--muted)]">{message}</p>}
  </div>
)

export const SkeletonBlock = ({ className = '' }) => <div className={`lead-skeleton rounded-lg ${className}`} />

export const StatCardsSkeleton = ({ count = 4 }) => (
  <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
    {Array.from({ length: count }).map((_, index) => (
      <SkeletonBlock key={index} className="h-[4.75rem]" />
    ))}
  </div>
)

// ---------- small controls ----------

export const SelectInput = ({ value, onChange, options, label, className = '', disabled = false }) => (
  <label className={`flex min-w-0 flex-col gap-0.5 ${className}`}>
    {label && <span className="text-[0.7rem] font-semibold uppercase tracking-wide text-[var(--muted)]">{label}</span>}
    <select
      value={value}
      disabled={disabled}
      onChange={(event) => onChange(event.target.value)}
      className="h-9 w-full min-w-0 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 text-sm text-[var(--text)] outline-none transition focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--primary)]/10 disabled:opacity-60"
    >
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  </label>
)

export const DateInput = ({ value, onChange, label, min, max }) => (
  <label className="flex min-w-0 flex-col gap-0.5">
    {label && <span className="text-[0.7rem] font-semibold uppercase tracking-wide text-[var(--muted)]">{label}</span>}
    <input
      type="date"
      value={value}
      min={min}
      max={max}
      onChange={(event) => onChange(event.target.value)}
      className="h-9 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 text-sm text-[var(--text)] outline-none transition focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--primary)]/10"
    />
  </label>
)

// Segmented tabs (same look as the lead table status tabs)
export const SegmentedTabs = ({ tabs, value, onChange }) => (
  <div className="flex max-w-full flex-wrap items-center gap-0.5 rounded-lg bg-[var(--surface-alt)] p-0.5">
    {tabs.map((tab) => (
      <button
        key={tab.value}
        type="button"
        onClick={() => onChange(tab.value)}
        className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition ${
          value === tab.value
            ? 'bg-[var(--surface)] text-[var(--primary)] shadow-sm ring-1 ring-[var(--border)]'
            : 'text-[var(--muted)] hover:text-[var(--text)]'
        }`}
      >
        {tab.label}
        {tab.count !== undefined && tab.count !== null && (
          <span className="rounded-full bg-blue-50 px-1.5 text-[0.7rem] font-bold text-[var(--primary)]">{formatNumber(tab.count)}</span>
        )}
      </button>
    ))}
  </div>
)

// Simple prev / next pager for report lists
export const Pager = ({ page, totalPages, total, onChange }) => {
  if (!totalPages || totalPages <= 1) {
    return total !== undefined ? <p className="text-xs text-[var(--muted)]">{formatNumber(total)} total</p> : null
  }

  return (
    <div className="flex items-center justify-between gap-2 text-xs text-[var(--muted)]">
      <span>{total !== undefined ? `${formatNumber(total)} total · ` : ''}Page {page} of {totalPages}</span>
      <div className="flex items-center gap-1">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onChange(page - 1)}
          className="h-8 rounded-md border border-[var(--border)] px-2.5 font-semibold text-[var(--text)] hover:bg-[var(--surface-alt)] disabled:opacity-40"
        >
          Prev
        </button>
        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onChange(page + 1)}
          className="h-8 rounded-md border border-[var(--border)] px-2.5 font-semibold text-[var(--text)] hover:bg-[var(--surface-alt)] disabled:opacity-40"
        >
          Next
        </button>
      </div>
    </div>
  )
}
