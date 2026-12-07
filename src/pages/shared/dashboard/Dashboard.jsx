import React, { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  ArrowRight,
  CheckCircle2,
  PauseCircle,
  PencilLine,
  PhoneOff,
  RefreshCw,
  RotateCcw,
  Upload,
  UserPlus,
  XCircle,
} from 'lucide-react'
import { useReport } from '../../../hooks/useReport'
import { useAuth } from '../../../hooks/useAuth'
import CampaignSelect from '../../../components/reports/CampaignSelect'
import { leadLink, normalizeRole } from '../../../components/reports/reportHelpers'
import { LEAD_STATUSES, STATUS } from '../../../components/reports/leadStatus'
import {
  DateInput,
  EmptyState,
  ErrorState,
  PageHeader,
  Panel,
  SelectInput,
  SkeletonBlock,
  StatCardsSkeleton,
  formatDate,
  formatNumber,
  formatPercent,
  roleLabel,
} from '../../../components/reports/ReportUI'

// =========================================
// Role-wise home dashboard - charts only, plain words.
// Lead statuses use the same names and colours as the sidebar
// and the Leads page: New, Pending, Complete, Rejected, Holding,
// Not Connected (see components/reports/leadStatus.js).
//
// Data: GET /api/dashboard + GET /api/performance/trend,
// both with the filter bar's dates / campaign / person / role.
// =========================================

// Colours for things that are NOT a lead status, picked so they
// never look like one. (Every set checked for colour-blind
// readers; every chart also names each colour in its legend.)
const COLORS = {
  imported: '#db2777',
  assigned: '#7c3aed',
  updated: '#0284c7',
  working: '#0284c7',
  notWorking: '#db2777',
  inactive: '#cbd5e1',
  people: '#7c3aed',
  empty: '#e2e8f0',
}

const ROLE_COLORS = { manager: '#7c3aed', tl: '#0284c7', tc: '#db2777' }
const CAMPAIGN_COLORS = ['#6d28d9', '#38bdf8', '#db2777', '#854d0e', '#111827']

const AXIS_TICK = { fontSize: 11, fill: '#6b7280' }

const ALL_STATUS_KEYS = LEAD_STATUSES.map((status) => status.key)

const percentOf = (value, total) => (total ? Math.round(((value || 0) / total) * 1000) / 10 : 0)

const sum = (items, key = 'value') => items.reduce((total, item) => total + (Number(item[key]) || 0), 0)

// { new, pending, ... } -> donut / legend slices, named like the sidebar
const statusSlices = (counts = {}, keys = ALL_STATUS_KEYS) =>
  keys.map((key) => ({
    key,
    label: STATUS[key].label,
    value: counts[key] || 0,
    color: STATUS[key].color,
  }))

// /api/dashboard myWork -> status counts
const myWorkCounts = (myWork = {}) => ({
  new: myWork.toDistribute,
  pending: myWork.toCall,
  complete: myWork.completed,
  reject: myWork.rejected,
  holding: myWork.followUp,
  notConnected: myWork.retry,
})

// ---------- filters ----------

const DATE_OPTIONS = [
  { value: '', label: 'Today' },
  { value: 'yesterday', label: 'Yesterday' },
  { value: 'last7days', label: 'Last 7 days' },
  { value: 'last30days', label: 'Last 30 days' },
  { value: 'thisMonth', label: 'This month' },
  { value: 'lastMonth', label: 'Last month' },
  { value: 'thisYear', label: 'This year' },
  { value: 'custom', label: 'Pick dates' },
]

const LEAD_DATE_OPTIONS = [
  { value: 'all', label: 'All leads' },
  { value: 'created', label: 'Imported in these dates' },
  { value: 'assigned', label: 'Assigned in these dates' },
]

const DEFAULT_FILTERS = {
  period: '',
  fromDate: '',
  toDate: '',
  campaignId: '',
  leadDate: 'all',
  userId: '',
  includeTeam: false,
  role: '',
}

const RANGE_WORDS = {
  '': 'today',
  yesterday: 'yesterday',
  last7days: 'in the last 7 days',
  last30days: 'in the last 30 days',
  thisMonth: 'this month',
  lastMonth: 'last month',
  thisYear: 'this year',
}

// "today", "in the last 7 days", "from 01 Nov 2026 to 30 Nov 2026"
const rangeWords = ({ period, fromDate, toDate }) =>
  period === 'custom' ? `from ${formatDate(fromDate)} to ${formatDate(toDate)}` : RANGE_WORDS[period] || 'today'

const rangeTitle = ({ period, fromDate, toDate }) =>
  period === 'custom'
    ? `${formatDate(fromDate)} – ${formatDate(toDate)}`
    : DATE_OPTIONS.find((option) => option.value === period)?.label || 'Today'

const DAY_MS = 24 * 60 * 60 * 1000

const windowDays = ({ period, fromDate, toDate }) => {
  const now = new Date()

  switch (period) {
    case 'last7days':
      return 7
    case 'last30days':
    case 'lastMonth':
      return 30
    case 'thisMonth':
      return now.getDate()
    case 'thisYear':
      return Math.ceil((now - new Date(now.getFullYear(), 0, 1)) / DAY_MS)
    case 'custom':
      return fromDate && toDate ? Math.round((new Date(toDate) - new Date(fromDate)) / DAY_MS) + 1 : 0
    default:
      return 1 // today / yesterday
  }
}

// Line charts need a few days: a 1-6 day window shows the
// last 30 days instead, long windows go week by week.
const chartWindow = (filters) => {
  const days = windowDays(filters)

  if (days < 7) {
    return { params: { period: 'last30days', groupBy: 'day' }, words: 'in the last 30 days', unit: 'day' }
  }

  const unit = days > 92 ? 'week' : 'day'

  return {
    params: {
      ...(filters.period === 'custom' ? { from: filters.fromDate, to: filters.toDate } : { period: filters.period }),
      groupBy: unit,
    },
    words: rangeWords(filters),
    unit,
  }
}

// ---------- tiles ----------

const TILES = [
  { key: 'imported', label: 'Imported', icon: Upload, color: COLORS.imported },
  { key: 'assigned', label: 'Assigned', icon: UserPlus, color: COLORS.assigned, trendKey: 'assigned' },
  { key: 'updated', label: 'Updated', icon: PencilLine, color: COLORS.updated, trendKey: 'updated' },
  { key: 'completed', status: 'complete', icon: CheckCircle2, trendKey: 'updatedComplete' },
  { key: 'rejected', status: 'reject', icon: XCircle, trendKey: 'updatedReject' },
  { key: 'holding', status: 'holding', icon: PauseCircle, trendKey: 'updatedHolding' },
  { key: 'notConnected', status: 'notConnected', icon: PhoneOff, trendKey: 'updatedNotConnected' },
].map((tile) => (tile.status ? { ...tile, label: STATUS[tile.status].label, color: STATUS[tile.status].color } : tile))

// "yesterday" / "the day before" / "the period before"
const previousName = (filters) => {
  if (!filters?.previousStart) return null
  if (filters.isDefault || filters.period === 'today') return 'yesterday'
  if (filters.period === 'yesterday') return 'the day before'
  return 'the period before'
}

// running = the window ends now (today, last 7 days...), not in the past
const compareText = (compare, previous, running) => {
  if (!compare || !previous) return ''
  const diff = Number(compare.change) || 0
  if (diff > 0) return `${formatNumber(diff)} more than ${previous}`
  if (diff < 0) return `${formatNumber(Math.abs(diff))} less than ${previous}`
  if (compare.current) return `same as ${previous}`
  return running ? 'none yet' : 'none'
}

// Older API ({ today, yesterday }) -> { current, previous }
const periodBlock = (data) =>
  data?.period ||
  Object.fromEntries(
    Object.entries(data?.today || {}).map(([key, value]) => [
      key,
      value && typeof value === 'object' ? { ...value, current: value.today, previous: value.yesterday } : value,
    ])
  )

// ---------- shared chart pieces ----------

const Dot = ({ color }) => <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: color }} />

const ChartTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null

  // Day name from the data point (sparklines have no x-axis);
  // skipped on donuts, where it would repeat the slice name
  const heading = payload[0]?.payload?.label ?? label
  const showHeading = heading && !(payload.length === 1 && payload[0].name === heading)

  return (
    <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs shadow-md">
      {showHeading && <p className="mb-0.5 font-semibold text-[var(--text)]">{heading}</p>}
      {payload.map((item) => (
        <p key={item.dataKey || item.name} className="flex items-center gap-1.5 text-[var(--muted)]">
          <Dot color={item.color || item.payload?.color} />
          {item.name}
          <b className="ml-auto pl-3 tabular-nums text-[var(--text)]">{formatNumber(item.value)}</b>
        </p>
      ))}
    </div>
  )
}

// Legend with the number (and share) next to each colour
const Legend = ({ items, total }) => (
  <ul className="w-full space-y-1.5">
    {items.map((item) => (
      <li key={item.key} className="flex items-center justify-between gap-2">
        <span className="flex min-w-0 items-center gap-2">
          <Dot color={item.color} />
          <span className="min-w-0">
            <span className="block truncate text-sm font-medium text-[var(--text)]">{item.label}</span>
            {item.hint && <span className="block truncate text-[0.7rem] text-[var(--muted)]">{item.hint}</span>}
          </span>
        </span>
        <span className="shrink-0 text-right tabular-nums">
          <b className="text-sm text-[var(--text)]">{formatNumber(item.value)}</b>
          {total > 0 && (
            <span className="ml-1 text-[0.7rem] text-[var(--muted)]">{formatPercent(percentOf(item.value, total))}</span>
          )}
        </span>
      </li>
    ))}
  </ul>
)

// Legend chips above line / area charts
const SeriesChips = ({ series, totals }) => (
  <div className="mb-2 flex flex-wrap gap-x-4 gap-y-1">
    {series.map((item) => (
      <span key={item.key} className="flex items-center gap-1.5 text-xs text-[var(--muted)]">
        <Dot color={item.color} />
        {item.label}
        {totals && <b className="tabular-nums text-[var(--text)]">{formatNumber(totals[item.key])}</b>}
      </span>
    ))}
  </div>
)

const EMPTY_SLICES = [{ key: 'empty', label: 'Nothing yet', value: 1, color: COLORS.empty }]

const Donut = ({ data, size = 168, thickness = 22, title, subtitle }) => {
  const hasData = data.some((slice) => slice.value > 0)
  const slices = hasData ? data.filter((slice) => slice.value > 0) : EMPTY_SLICES
  const small = size < 110

  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <PieChart width={size} height={size}>
        <Pie
          data={slices}
          dataKey="value"
          nameKey="label"
          cx="50%"
          cy="50%"
          innerRadius={size / 2 - thickness}
          outerRadius={size / 2 - 2}
          startAngle={90}
          endAngle={-270}
          paddingAngle={slices.length > 1 ? 2 : 0}
          cornerRadius={slices.length > 1 ? 4 : 0}
          stroke="none"
        >
          {slices.map((slice) => (
            <Cell key={slice.key} fill={slice.color} />
          ))}
        </Pie>
        {hasData && <Tooltip content={<ChartTooltip />} />}
      </PieChart>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-3 text-center">
        <span className={`${small ? 'text-sm' : 'text-2xl'} font-bold leading-tight tabular-nums text-[var(--text)]`}>{title}</span>
        {subtitle && <span className="text-[0.68rem] leading-tight text-[var(--muted)]">{subtitle}</span>}
      </div>
    </div>
  )
}

// Donut + legend side by side when the panel is wide,
// legend wraps under the donut when it is narrow
const DonutWithLegend = ({ items, title, subtitle, emptyText }) => {
  const total = sum(items)

  return (
    <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-4">
      <Donut data={items} title={title ?? formatNumber(total)} subtitle={subtitle} />
      <div className="min-w-[14rem] flex-1">
        {total === 0 && emptyText && <p className="mb-2 text-xs text-[var(--muted)]">{emptyText}</p>}
        <Legend items={items} total={total} />
      </div>
    </div>
  )
}

// Half circle "speedometer"
const Gauge = ({ value, color, size = 220 }) => {
  const clamped = Math.max(0, Math.min(100, Number(value) || 0))
  const height = size / 2 + 6
  const data = [
    { key: 'value', value: clamped, color },
    { key: 'rest', value: 100 - clamped, color: COLORS.empty },
  ]

  return (
    <div className="relative" style={{ width: size, height }}>
      <PieChart width={size} height={height}>
        <Pie
          data={data}
          dataKey="value"
          cx="50%"
          cy={size / 2}
          startAngle={180}
          endAngle={0}
          innerRadius={size / 2 - 24}
          outerRadius={size / 2 - 2}
          stroke="none"
          cornerRadius={clamped > 0 && clamped < 100 ? 6 : 0}
        >
          {data.map((slice) => (
            <Cell key={slice.key} fill={slice.color} />
          ))}
        </Pie>
      </PieChart>
      <p className="absolute inset-x-0 bottom-0 text-center text-3xl font-bold tabular-nums text-[var(--text)]">
        {formatPercent(clamped)}
      </p>
    </div>
  )
}

const Sparkline = ({ points, color, name }) => (
  <ResponsiveContainer width="100%" height="100%">
    <AreaChart data={points} margin={{ top: 3, right: 1, left: 1, bottom: 1 }}>
      <Tooltip cursor={false} content={<ChartTooltip />} />
      <Area
        type="monotone"
        dataKey="value"
        name={name}
        stroke={color}
        strokeWidth={2}
        fill={color}
        fillOpacity={0.12}
        dot={false}
        activeDot={{ r: 3 }}
      />
    </AreaChart>
  </ResponsiveContainer>
)

const TrendPanelBody = ({ trend, error, reload, children, height = 'h-72' }) => {
  if (error) return <ErrorState message={error} onRetry={reload} />
  if (!trend) return <SkeletonBlock className={height} />
  return children
}

// One line per series, shared by the daily charts
const LinesChart = ({ rows, series, height = 'h-60' }) => (
  <div className={height}>
    <ResponsiveContainer width="100%" height="100%">
      <LineChart data={rows} margin={{ top: 6, right: 8, left: -18, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#eef2f7" />
        <XAxis dataKey="label" tick={AXIS_TICK} tickLine={false} axisLine={false} minTickGap={24} />
        <YAxis allowDecimals={false} tick={AXIS_TICK} tickLine={false} axisLine={false} />
        <Tooltip content={<ChartTooltip />} />
        {series.map((item) => (
          <Line
            key={item.key}
            type="monotone"
            dataKey={item.key}
            name={item.label}
            stroke={item.color}
            strokeWidth={2}
            dot={false}
            activeDot={{ r: 4 }}
          />
        ))}
      </LineChart>
    </ResponsiveContainer>
  </div>
)

// ---------- filter bar ----------

const FilterBar = ({ filters, onChange, onReset, canViewTeam, options, changed }) => {
  const set = (key) => (value) => onChange({ [key]: value })

  const userOptions = useMemo(
    () => [
      { value: '', label: 'Everyone' },
      ...(options?.users || []).map((user) => ({
        value: user.userId,
        label: `${user.name}${user.isSelf ? ' (you)' : ''} · ${roleLabel(user.role)}${user.isActive ? '' : ' · inactive'}`,
      })),
    ],
    [options]
  )

  const roleOptions = useMemo(
    () => [
      { value: '', label: 'All roles' },
      ...(options?.roles || [])
        .filter((role) => ['manager', 'tl', 'tc'].includes(role.value))
        .map((role) => ({ value: role.value, label: `${role.label}s` })),
    ],
    [options]
  )

  return (
    <div className="grid grid-cols-2 items-end gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-2.5 shadow-sm sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
      <SelectInput
        label="Dates"
        value={filters.period}
        onChange={(period) => onChange({ period })}
        options={DATE_OPTIONS}
      />
      {filters.period === 'custom' && (
        <>
          <DateInput label="From" value={filters.fromDate} onChange={set('fromDate')} max={filters.toDate || undefined} />
          <DateInput label="To" value={filters.toDate} onChange={set('toDate')} min={filters.fromDate || undefined} />
        </>
      )}
      <CampaignSelect value={filters.campaignId} onChange={set('campaignId')} />
      <SelectInput
        label="Count leads"
        value={filters.leadDate}
        onChange={set('leadDate')}
        options={LEAD_DATE_OPTIONS}
      />
      {canViewTeam && (
        <>
          <SelectInput
            label="Person"
            value={filters.userId}
            onChange={(userId) => onChange({ userId, includeTeam: userId ? filters.includeTeam : false })}
            options={userOptions}
          />
          {filters.userId ? (
            <label className="flex h-9 items-center gap-2 text-sm font-medium text-[var(--text)]">
              <input
                type="checkbox"
                checked={filters.includeTeam}
                onChange={(event) => onChange({ includeTeam: event.target.checked })}
                className="h-4 w-4"
              />
              Include their team
            </label>
          ) : (
            <SelectInput label="Role" value={filters.role} onChange={set('role')} options={roleOptions} />
          )}
        </>
      )}
      {changed && (
        <button
          type="button"
          onClick={onReset}
          className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-[var(--border)] px-3 text-sm font-semibold text-[var(--text)] hover:bg-[var(--surface-alt)]"
        >
          <RotateCcw size={14} /> Reset
        </button>
      )}
    </div>
  )
}

// ---------- 1. tiles ----------

const Tile = ({ tile, compare, previous, running, points }) => {
  const Icon = tile.icon

  return (
    <div className="flex min-w-0 flex-col rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3">
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-semibold leading-tight text-[var(--muted)]">{tile.label}</p>
        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg" style={{ background: `${tile.color}1a`, color: tile.color }}>
          <Icon size={15} />
        </span>
      </div>
      <p className="mt-0.5 text-2xl font-bold tabular-nums text-[var(--text)]">{formatNumber(compare?.current)}</p>
      <p className="truncate text-[0.7rem] text-[var(--muted)]">{compareText(compare, previous, running)}</p>
      <div className="mt-1.5 h-9">
        {points ? <Sparkline points={points} color={tile.color} name={tile.label} /> : null}
      </div>
    </div>
  )
}

// ---------- 2. work every day ----------

const WORK_SERIES = [
  { key: 'assigned', label: 'Assigned', color: COLORS.assigned },
  { key: 'updated', label: 'Updated', color: COLORS.updated },
  { key: 'updatedComplete', label: STATUS.complete.label, color: STATUS.complete.color },
]

const WorkTrend = ({ trend, error, reload, chart }) => (
  <Panel title={`Work every ${chart.unit}`} subtitle={`Leads assigned, updated and set to Complete · ${chart.words}`}>
    <TrendPanelBody trend={trend} error={error} reload={reload}>
      <SeriesChips series={WORK_SERIES} totals={trend?.totals} />
      <div className="h-80">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={trend?.series || []} margin={{ top: 6, right: 8, left: -18, bottom: 0 }}>
            <defs>
              {WORK_SERIES.map((series) => (
                <linearGradient key={series.key} id={`work-${series.key}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={series.color} stopOpacity={0.24} />
                  <stop offset="100%" stopColor={series.color} stopOpacity={0} />
                </linearGradient>
              ))}
            </defs>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#eef2f7" />
            <XAxis dataKey="label" tick={AXIS_TICK} tickLine={false} axisLine={false} minTickGap={24} />
            <YAxis allowDecimals={false} tick={AXIS_TICK} tickLine={false} axisLine={false} />
            <Tooltip content={<ChartTooltip />} />
            {WORK_SERIES.map((series) => (
              <Area
                key={series.key}
                type="monotone"
                dataKey={series.key}
                name={series.label}
                stroke={series.color}
                strokeWidth={2}
                fill={`url(#work-${series.key})`}
                dot={false}
                activeDot={{ r: 4 }}
              />
            ))}
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </TrendPanelBody>
  </Panel>
)

// ---------- 3. leads by status ----------

const LeadsByStatus = ({ title, subtitle, counts, keys, emptyText }) => (
  <Panel title={title} subtitle={subtitle}>
    <DonutWithLegend subtitle="leads" emptyText={emptyText} items={statusSlices(counts, keys)} />
  </Panel>
)

// ---------- 4. status updates + complete rate ----------

// trend keys: updatedComplete, updatedReject, updatedHolding, updatedNotConnected
const UPDATE_SERIES = ['complete', 'reject', 'holding', 'notConnected'].map((key) => ({
  key: `updated${key[0].toUpperCase()}${key.slice(1)}`,
  label: STATUS[key].label,
  color: STATUS[key].color,
}))

const StatusUpdates = ({ trend, error, reload, chart }) => (
  <Panel title="Status updates" subtitle={`Leads set to each status ${chart.words}`}>
    <TrendPanelBody trend={trend} error={error} reload={reload} height="h-56">
      <DonutWithLegend
        subtitle="updates"
        emptyText={`No lead updated ${chart.words}.`}
        items={UPDATE_SERIES.map((item) => ({ ...item, value: trend?.totals?.[item.key] || 0 }))}
      />
    </TrendPanelBody>
  </Panel>
)

const CompleteRate = ({ trend, error, reload, chart }) => {
  const updated = trend?.totals?.updated || 0
  const complete = trend?.totals?.updatedComplete || 0
  const rejected = trend?.totals?.updatedReject || 0
  const rate = percentOf(complete, updated)

  return (
    <Panel title="Complete rate" subtitle={`Out of leads updated ${chart.words}, how many are Complete`}>
      <TrendPanelBody trend={trend} error={error} reload={reload} height="h-56">
        <div className="flex flex-col items-center gap-3">
          <Gauge value={rate} color={STATUS.complete.color} />
          <p className="text-center text-sm text-[var(--text)]">
            {updated ? (
              <>
                <b className="tabular-nums">{formatNumber(complete)}</b> of <b className="tabular-nums">{formatNumber(updated)}</b> updated leads are Complete
              </>
            ) : (
              `No lead updated ${chart.words}.`
            )}
          </p>
          <div className="grid w-full grid-cols-2 gap-2">
            {[
              ['complete', complete],
              ['reject', rejected],
            ].map(([key, value]) => (
              <div key={key} className="rounded-xl border border-[var(--border)] px-3 py-2">
                <p className="flex items-center gap-1.5 text-xs text-[var(--muted)]">
                  <Dot color={STATUS[key].color} /> {STATUS[key].label}
                </p>
                <p className="text-lg font-bold tabular-nums text-[var(--text)]">{formatNumber(value)}</p>
              </div>
            ))}
          </div>
        </div>
      </TrendPanelBody>
    </Panel>
  )
}

const StatusUpdatesDaily = ({ trend, error, reload, chart }) => (
  <Panel title={`Status updates every ${chart.unit}`} subtitle={`Leads set to each status · ${chart.words}`}>
    <TrendPanelBody trend={trend} error={error} reload={reload}>
      <SeriesChips series={UPDATE_SERIES} totals={trend?.totals} />
      <LinesChart rows={trend?.series || []} series={UPDATE_SERIES} />
    </TrendPanelBody>
  </Panel>
)

// ---------- 5. team ----------

const TeamAtWork = ({ team, words }) => {
  const working = team.workingToday || 0
  const notWorking = team.idleToday || 0
  const inactive = Math.max((team.total || 0) - working - notWorking, 0)

  return (
    <Panel title="Team at work" subtitle={`${formatNumber(team.total)} people · who updated a lead ${words}`}>
      <div className="space-y-3">
        <DonutWithLegend
          title={`${formatNumber(working)}/${formatNumber(team.total)}`}
          subtitle="working"
          items={[
            { key: 'working', label: 'Working', hint: 'updated at least one lead', value: working, color: COLORS.working },
            { key: 'notWorking', label: 'Not working', hint: 'no lead updated', value: notWorking, color: COLORS.notWorking },
            { key: 'inactive', label: 'Inactive', hint: 'inactive or not approved', value: inactive, color: COLORS.inactive },
          ]}
        />
        {(team.byRole || []).length > 0 && (
          <div className="grid grid-cols-3 gap-2 border-t border-[var(--border)] pt-3">
            {team.byRole.map((item) => (
              <div key={item.role} className="flex flex-col items-center gap-1 text-center">
                <Donut
                  size={76}
                  thickness={9}
                  data={[
                    { key: 'working', label: 'Working', value: item.workingToday, color: COLORS.working },
                    { key: 'rest', label: 'Not working', value: Math.max((item.total || 0) - item.workingToday, 0), color: COLORS.empty },
                  ]}
                  title={`${formatNumber(item.workingToday)}/${formatNumber(item.total)}`}
                />
                <span className="text-xs font-semibold text-[var(--text)]">{item.label}s</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </Panel>
  )
}

const RoleWork = ({ breakdown, chart }) => {
  const roles = breakdown.map((item) => ({
    key: item.role,
    label: `${item.name || roleLabel(item.role)}s`,
    color: ROLE_COLORS[item.role] || COLORS.people,
  }))

  const rows = (breakdown[0]?.series || []).map((point, index) => ({
    label: point.label,
    ...Object.fromEntries(breakdown.map((item) => [item.role, item.series[index]?.updated || 0])),
  }))

  const totals = Object.fromEntries(breakdown.map((item) => [item.role, item.totals?.updated || 0]))

  return (
    <Panel title="Leads updated by each role" subtitle={`Every ${chart.unit} · ${chart.words}`}>
      <SeriesChips series={roles} totals={totals} />
      <LinesChart rows={rows} series={roles} />
    </Panel>
  )
}

// ---------- 6. campaigns ----------

const CampaignShare = ({ campaigns }) => {
  const list = campaigns?.top || []
  const shown = list.slice(0, CAMPAIGN_COLORS.length)
  const otherTotal = sum(list.slice(CAMPAIGN_COLORS.length), 'total')

  const items = [
    ...shown.map((campaign, index) => ({
      key: campaign.campaignId,
      label: campaign.title,
      value: campaign.total || 0,
      color: CAMPAIGN_COLORS[index],
    })),
    otherTotal > 0 && { key: 'other', label: 'Other campaigns', value: otherTotal, color: COLORS.inactive },
  ].filter(Boolean)

  return (
    <Panel
      title="Leads in each campaign"
      subtitle={`${formatNumber(campaigns?.total)} campaigns · ${formatNumber(campaigns?.active)} running`}
    >
      <DonutWithLegend subtitle="leads" emptyText="No leads in any campaign." items={items} />
    </Panel>
  )
}

const CampaignStatus = ({ campaigns, role, wide = true }) => (
  <Panel title="Campaigns by status" subtitle="Leads in each campaign by status · click a campaign to open it">
    {(campaigns?.top || []).length === 0 ? (
      <EmptyState title="No campaigns" message="No leads for these filters." />
    ) : (
      <div className={`grid gap-2.5 sm:grid-cols-2 ${wide ? 'xl:grid-cols-3' : ''}`}>
        {campaigns.top.map((campaign) => {
          const slices = statusSlices(campaign.byStatus)

          return (
            <Link
              key={campaign.campaignId}
              to={leadLink(role, campaign.campaignId)}
              className="group flex items-center gap-3 rounded-xl border border-[var(--border)] p-3 transition hover:border-[var(--primary)] hover:shadow-sm"
            >
              <Donut
                size={92}
                thickness={11}
                data={slices}
                title={formatPercent(percentOf(campaign.byStatus?.complete, campaign.total))}
                subtitle="Complete"
              />
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1 truncate text-sm font-semibold capitalize text-[var(--text)]">
                  <span className="truncate">{campaign.title}</span>
                  <ArrowRight size={13} className="shrink-0 text-[var(--muted)] transition group-hover:translate-x-0.5 group-hover:text-[var(--primary)]" />
                </p>
                <p className="mb-1 text-xs text-[var(--muted)]">
                  {formatNumber(campaign.total)} leads · {formatNumber(campaign.updatedInPeriod ?? campaign.updatedToday)} updated
                </p>
                <ul className="space-y-0.5 text-[0.7rem] text-[var(--muted)]">
                  {slices.map((slice) => (
                    <li key={slice.key} className="flex items-center gap-1.5">
                      <Dot color={slice.color} /> {slice.label}
                      <b className="ml-auto tabular-nums text-[var(--text)]">{formatNumber(slice.value)}</b>
                    </li>
                  ))}
                </ul>
              </div>
            </Link>
          )
        })}
      </div>
    )}
  </Panel>
)

// ---------- 7. needs attention (rings, no lists) ----------

const ATTENTION_TEXT = {
  stale: {
    title: (settings) => `Pending for ${settings.staleDays ?? 2}+ days`,
    text: () => 'Assigned to a telecaller, still Pending',
    base: 'leads',
    color: STATUS.pending.color,
    action: 'Open leads',
    to: (role) => (role === 'tc' ? '/sales-management' : '/leads'),
  },
  followUp: {
    title: () => 'Holding / Not Connected - call again',
    text: (settings) => `Not updated for ${settings.followUpDays ?? 1}+ day${(settings.followUpDays ?? 1) === 1 ? '' : 's'}`,
    base: 'leads',
    color: STATUS.holding.color,
    action: 'See calls due',
    to: () => '/overdue',
  },
  toDistribute: {
    title: () => 'With managers / TLs',
    text: () => 'Not assigned to telecallers yet',
    base: 'leads',
    color: STATUS.new.color,
    action: 'Assign leads',
    to: () => '/leads',
  },
  unassigned: {
    title: () => 'Not assigned to anyone',
    text: () => 'In the pool, nobody has them yet',
    base: 'leads',
    color: STATUS.new.color,
    action: 'Assign leads',
    to: () => '/leads',
  },
  idle: {
    title: () => 'Not working',
    text: (settings, words) => `Team members who updated no lead ${words}`,
    base: 'team',
    color: COLORS.people,
    action: 'See team work',
    to: () => '/performance',
  },
  approvals: {
    title: () => 'Waiting for approval',
    text: () => 'New users who cannot log in yet',
    base: 'team',
    color: COLORS.people,
    action: 'Review',
    to: () => '/user-approval',
  },
}

const AttentionCard = ({ item, settings, role, leadTotal, teamTotal, words }) => {
  const meta = ATTENTION_TEXT[item.type] || {
    title: () => item.label,
    text: () => '',
    base: 'leads',
    color: COLORS.people,
    action: 'Open',
    to: () => '/leads',
  }
  const title = meta.title(settings)
  const base = meta.base === 'team' ? teamTotal : leadTotal
  const share = percentOf(item.count, base)
  const clear = !item.count

  return (
    <div className="flex items-center gap-3 rounded-xl border border-[var(--border)] p-3">
      <Donut
        size={70}
        thickness={8}
        data={[
          { key: 'count', label: title, value: item.count || 0, color: meta.color },
          { key: 'rest', label: 'Rest', value: Math.max((base || 0) - (item.count || 0), 0), color: COLORS.empty },
        ]}
        title={clear ? '0' : share < 1 ? '<1%' : formatPercent(share, 0)}
      />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-[var(--text)]">{title}</p>
        <p className="text-xl font-bold leading-tight tabular-nums text-[var(--text)]">
          {formatNumber(item.count)}
          <span className="ml-1 text-xs font-medium text-[var(--muted)]">
            {meta.base === 'team' ? (item.count === 1 ? 'person' : 'people') : item.count === 1 ? 'lead' : 'leads'}
          </span>
        </p>
        <p className="text-[0.7rem] leading-snug text-[var(--muted)]">
          {clear ? 'All clear!' : meta.text(settings, words)}
        </p>
        {!clear && (
          <Link to={meta.to(role)} className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-[var(--primary)] hover:underline">
            {meta.action} <ArrowRight size={12} />
          </Link>
        )}
      </div>
    </div>
  )
}

// ---------- page ----------

const Dashboard = () => {
  const { role: authRole } = useAuth()
  const viewerRole = normalizeRole(authRole)
  const [filters, setFilters] = useState(DEFAULT_FILTERS)

  const updateFilters = (patch) => setFilters((current) => ({ ...current, ...patch }))
  const changed = JSON.stringify(filters) !== JSON.stringify(DEFAULT_FILTERS)

  // People / roles the viewer may filter by (not for telecallers)
  const canViewTeam = viewerRole !== 'tc'
  const { data: filterData } = useReport('/performance/filters', {}, { enabled: canViewTeam })
  const options = filterData?.options

  const customIncomplete = filters.period === 'custom' && (!filters.fromDate || !filters.toDate)

  const commonParams = {
    campaignId: filters.campaignId,
    ...(canViewTeam && filters.userId
      ? { userId: filters.userId, includeTeam: filters.includeTeam ? 'true' : '' }
      : {}),
    ...(canViewTeam && !filters.userId && filters.role ? { role: filters.role } : {}),
  }

  const { data, loading, error, reload } = useReport(
    '/dashboard',
    {
      ...(filters.period === 'custom' ? { from: filters.fromDate, to: filters.toDate } : { period: filters.period }),
      leadDate: filters.leadDate === 'all' ? '' : filters.leadDate,
      ...commonParams,
    },
    { enabled: !customIncomplete }
  )

  // One trend call feeds every line chart, the donuts and the tile sparklines
  const chart = chartWindow(filters)
  const {
    data: trend,
    loading: trendLoading,
    error: trendError,
    reload: reloadTrend,
  } = useReport(
    '/performance/trend',
    { ...chart.params, ...commonParams, splitBy: canViewTeam ? 'role' : undefined },
    { enabled: !customIncomplete }
  )

  const refresh = () => {
    reload()
    reloadTrend()
  }

  const role = normalizeRole(data?.viewer?.role || authRole)
  const widgets = new Set(data?.widgets || [])
  const snapshot = widgets.has('snapshot') ? data?.snapshot : null
  const myWork = widgets.has('myWork') ? data?.myWork : null
  const team = widgets.has('team') ? data?.team : null
  const numbers = periodBlock(data)
  const previous = previousName(data?.filters || { isDefault: true, previousStart: true })
  const words = rangeWords(filters)
  // the API cuts a running window at "now" (= generatedAt)
  const running = !data?.filters || data.filters.isDefault || data.filters.end === data.generatedAt

  // Admins don't call leads - show managers / TLs / telecallers
  const breakdown = (trend?.breakdown || []).filter((item) => item.role && item.role !== 'admin')
  const sparkPoints = (trend?.series || []).slice(-14)

  const leadTotal = snapshot?.total || myWork?.total || 0
  const teamTotal = team?.total || 0
  const attentionItems = data?.attention?.items || []

  const leadsWord =
    filters.leadDate === 'created'
      ? `Leads imported ${words}`
      : filters.leadDate === 'assigned'
        ? `Leads assigned ${words}`
        : 'All leads right now · same numbers as the Leads page'

  const myLeads = myWork && (
    <LeadsByStatus
      title={role === 'tc' ? 'My leads by status' : 'My own leads by status'}
      subtitle={`I updated ${formatNumber(myWork.doneInPeriod ?? myWork.doneToday)} ${words} · ${formatNumber(
        myWork.completedInPeriod ?? myWork.completedToday
      )} set to Complete`}
      counts={myWorkCounts(myWork)}
      keys={role === 'tc' ? ALL_STATUS_KEYS.filter((key) => key !== 'new') : ALL_STATUS_KEYS}
      emptyText="No leads with you for these filters."
    />
  )

  return (
    <div className="space-y-3">
      <PageHeader
        title="Dashboard"
        subtitle={
          data?.viewer
            ? `Hi ${data.viewer.name} (${data.viewer.roleLabel || roleLabel(data.viewer.role)}), here is how your leads are doing`
            : 'How your leads are doing'
        }
        actions={
          <button
            type="button"
            onClick={refresh}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-sm font-semibold text-[var(--text)] shadow-sm hover:bg-[var(--surface-alt)]"
          >
            <RefreshCw size={14} className={loading || trendLoading ? 'animate-spin' : ''} /> Refresh
          </button>
        }
      />

      <FilterBar
        filters={filters}
        onChange={updateFilters}
        onReset={() => setFilters(DEFAULT_FILTERS)}
        canViewTeam={canViewTeam}
        options={options}
        changed={changed}
      />

      {customIncomplete ? (
        <EmptyState title="Pick both dates" message="Choose a From and a To date to see the numbers." />
      ) : error && !data ? (
        <ErrorState message={error} onRetry={reload} />
      ) : !data ? (
        <div className="space-y-3">
          <StatCardsSkeleton count={4} />
          <div className="grid gap-3 lg:grid-cols-3">
            <SkeletonBlock className="h-72 lg:col-span-2" />
            <SkeletonBlock className="h-72" />
          </div>
        </div>
      ) : (
        <div className={`space-y-3 transition-opacity ${loading ? 'opacity-60' : ''}`} aria-busy={loading}>
          {error && <ErrorState message={error} onRetry={reload} />}

          {/* 1. NUMBERS FOR THE CHOSEN DATES */}
          <Panel
            title={rangeTitle(filters)}
            subtitle={`Leads imported, assigned, updated and set to each status${
              data.filters?.compareTo ? ` · compared with ${data.filters.compareTo}` : ''
            } · the small line shows each ${chart.unit}`}
          >
            {/* one row on wide screens, however many tiles the role has */}
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4 xl:grid-flow-col xl:grid-cols-none xl:auto-cols-fr">
              {TILES.filter((tile) => numbers?.[tile.key]).map((tile) => (
                <Tile
                  key={tile.key}
                  tile={tile}
                  compare={numbers[tile.key]}
                  previous={previous}
                  running={running}
                  points={
                    tile.trendKey && sparkPoints.length
                      ? sparkPoints.map((point) => ({ label: point.label, value: point[tile.trendKey] || 0 }))
                      : null
                  }
                />
              ))}
            </div>
          </Panel>

          {/* 2. WORK EVERY DAY + LEADS BY STATUS */}
          <div className="grid gap-3 xl:grid-cols-3">
            <div className="xl:col-span-2">
              <WorkTrend trend={trend} error={trendError} reload={reloadTrend} chart={chart} />
            </div>
            {snapshot ? (
              <LeadsByStatus
                title="Leads by status"
                subtitle={leadsWord}
                counts={snapshot.byStatus}
                emptyText="No leads for these filters."
              />
            ) : (
              myLeads || <CampaignShare campaigns={data.campaigns} />
            )}
          </div>

          {/* 3. STATUS UPDATES + COMPLETE RATE + TEAM / CAMPAIGNS */}
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            <StatusUpdates trend={trend} error={trendError} reload={reloadTrend} chart={chart} />
            <CompleteRate trend={trend} error={trendError} reload={reloadTrend} chart={chart} />
            {team ? <TeamAtWork team={team} words={words} /> : <CampaignShare campaigns={data.campaigns} />}
          </div>

          {/* 4. STATUS UPDATES EVERY DAY + WORK BY ROLE */}
          <div className={`grid gap-3 ${breakdown.length > 1 ? 'xl:grid-cols-2' : ''}`}>
            <StatusUpdatesDaily trend={trend} error={trendError} reload={reloadTrend} chart={chart} />
            {breakdown.length > 1 && <RoleWork breakdown={breakdown} chart={chart} />}
          </div>

          {/* 5. CAMPAIGNS (+ my own leads for managers / TLs) */}
          {snapshot && myWork ? (
            <>
              <div className="grid gap-3 md:grid-cols-2">
                {myLeads}
                <CampaignShare campaigns={data.campaigns} />
              </div>
              <CampaignStatus campaigns={data.campaigns} role={role} />
            </>
          ) : snapshot ? (
            <div className="grid gap-3 xl:grid-cols-3">
              <CampaignShare campaigns={data.campaigns} />
              <div className="xl:col-span-2">
                <CampaignStatus campaigns={data.campaigns} role={role} wide={false} />
              </div>
            </div>
          ) : (
            <CampaignStatus campaigns={data.campaigns} role={role} />
          )}

          {/* 6. NEEDS ATTENTION */}
          {attentionItems.length > 0 && (
            <Panel title="Needs your attention" subtitle="Things to fix first · the ring shows how big the problem is">
              <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
                {attentionItems.map((item) => (
                  <AttentionCard
                    key={item.type}
                    item={item}
                    settings={data.attention?.settings || {}}
                    role={role}
                    leadTotal={leadTotal}
                    teamTotal={teamTotal}
                    words={words}
                  />
                ))}
              </div>
            </Panel>
          )}
        </div>
      )}
    </div>
  )
}

export default Dashboard
