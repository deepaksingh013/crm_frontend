import React, { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Area, AreaChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  PauseCircle,
  PencilLine,
  Phone,
  PhoneOff,
  RefreshCw,
  RotateCcw,
  Share2,
  Upload,
  UserPlus,
  Users,
  XCircle,
} from 'lucide-react'
import { useReport } from '../../../hooks/useReport'
import { useAuth } from '../../../hooks/useAuth'
import CampaignSelect from '../../../components/reports/CampaignSelect'
import { leadLink, normalizeRole } from '../../../components/reports/reportHelpers'
import {
  Delta,
  EmptyState,
  ErrorState,
  PageHeader,
  Pager,
  Panel,
  SkeletonBlock,
  StatCard,
  StatCardsSkeleton,
  StatusBadge,
  formatNumber,
  formatPercent,
  formatRelative,
  roleLabel,
} from '../../../components/reports/ReportUI'

// =========================================
// Role-wise home dashboard (GET /api/dashboard + lists)
// =========================================

// Where the leads are right now, in 3 easy stages.
// Each stage lists the buckets from /api/dashboard `snapshot`.
const LEAD_STAGES = [
  {
    key: 'open',
    label: 'Open',
    hint: 'not worked yet',
    color: '#f59e0b',
    parts: [
      { key: 'unassigned', label: 'Unassigned', hint: 'not given to anyone yet' },
      { key: 'toDistribute', label: 'To distribute', hint: 'with a manager / TL, not passed to a telecaller' },
      { key: 'toCall', label: 'To call', hint: 'with a telecaller, not called yet' },
    ],
  },
  {
    key: 'inProgress',
    label: 'In progress',
    hint: 'called, needs another call',
    color: '#3b82f6',
    parts: [
      { key: 'followUp', label: 'Follow-up', hint: 'on hold, call back later' },
      { key: 'retry', label: 'Retry', hint: 'not connected, try again' },
    ],
  },
  {
    key: 'closed',
    label: 'Closed',
    hint: 'final result',
    color: '#10b981',
    parts: [
      { key: 'completed', label: 'Completed', hint: 'converted', color: '#10b981' },
      { key: 'rejected', label: 'Rejected', hint: 'not interested', color: '#ef4444' },
    ],
  },
]

const percentOf = (value, total) => (total ? Math.round(((value || 0) / total) * 1000) / 10 : 0)

const TODAY_CARDS = [
  { key: 'imported', label: 'Imported', icon: Upload, tone: 'violet' },
  { key: 'assigned', label: 'Assigned', icon: UserPlus, tone: 'blue' },
  { key: 'updated', label: 'Updated', icon: PencilLine, tone: 'slate' },
  { key: 'completed', label: 'Completed', icon: CheckCircle2, tone: 'green' },
  { key: 'rejected', label: 'Rejected', icon: XCircle, tone: 'red', invert: true },
  { key: 'holding', label: 'Holding', icon: PauseCircle, tone: 'orange' },
  { key: 'notConnected', label: 'Not connected', icon: PhoneOff, tone: 'slate', invert: true },
]

const MY_WORK_CARDS = [
  { key: 'toDistribute', label: 'To distribute', icon: Share2, tone: 'blue', hint: 'pass to your team' },
  { key: 'toCall', label: 'To call', icon: Phone, tone: 'amber', hint: 'not called yet' },
  { key: 'followUp', label: 'Follow-up', icon: PauseCircle, tone: 'orange', hint: 'on hold, call back' },
  { key: 'retry', label: 'Retry', icon: RotateCcw, tone: 'slate', hint: 'not connected' },
  { key: 'completed', label: 'Completed', icon: CheckCircle2, tone: 'green' },
  { key: 'doneToday', label: 'Done today', icon: Clock, tone: 'violet' },
]

const compareHint = (compare) => {
  if (!compare) return null
  if (!compare.change) return compare.today ? 'same as yesterday' : 'none yet'
  return `vs ${formatNumber(compare.yesterday)} yesterday`
}

// Daily lines on the "Last 30 days" chart (from /api/performance/trend)
const TREND_SERIES = [
  { key: 'assigned', label: 'Leads given out', color: '#0b38ff' },
  { key: 'updated', label: 'Leads worked', color: '#8b5cf6' },
  { key: 'updatedComplete', label: 'Completed', color: '#10b981' },
]

const LeadName = ({ name, mobile }) => (
  <div className="min-w-0">
    <p className="truncate font-semibold text-[var(--text)]">{name || '—'}</p>
    {mobile && <p className="text-xs tabular-nums text-[var(--muted)]">{mobile}</p>}
  </div>
)

const OpenLink = ({ to }) =>
  to ? (
    <Link to={to} className="app-table-btn">
      Open
    </Link>
  ) : null

// ---------- attention list (lead / user rows) ----------

const AttentionList = ({ type, label, role, campaignId }) => {
  const [page, setPage] = useState(1)

  useEffect(() => setPage(1), [type, campaignId])

  const { data, loading, error, reload } = useReport('/dashboard/attention', { type, campaignId, page, limit: 10 })
  const rows = data?.data || []

  if (error) return <ErrorState message={error} onRetry={reload} />

  const isUserList = type === 'idle' || type === 'approvals'

  return (
    <div className="space-y-2">
      <p className="text-xs font-semibold text-[var(--muted)]">{label}</p>
      <div className="app-table-card">
        <div className="overflow-x-auto">
          <table className="app-table min-w-[40rem]">
            <thead>
              {isUserList ? (
                <tr>
                  <th>Name</th>
                  <th>Role</th>
                  <th>{type === 'idle' ? 'Open leads' : 'Reports to'}</th>
                  <th>{type === 'idle' ? 'Last activity' : 'Waiting'}</th>
                  {type === 'approvals' && <th>Action</th>}
                </tr>
              ) : (
                <tr>
                  <th>Lead</th>
                  <th>Campaign</th>
                  <th>Held by</th>
                  <th>Status</th>
                  <th>Waiting</th>
                  <th>Action</th>
                </tr>
              )}
            </thead>
            <tbody>
              {loading ? (
                Array.from({ length: 4 }).map((_, index) => (
                  <tr key={index} className="app-table-skeleton">
                    {Array.from({ length: isUserList ? 4 : 6 }).map((__, cell) => (
                      <td key={cell}>
                        <span className="lead-skeleton block h-3.5 w-20 rounded" />
                      </td>
                    ))}
                  </tr>
                ))
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-sm text-[var(--muted)]">
                    Nothing here. All clear!
                  </td>
                </tr>
              ) : isUserList ? (
                rows.map((row) => (
                  <tr key={row.userId}>
                    <td>
                      <p className="font-semibold text-[var(--text)]">{row.name}</p>
                      <p className="text-xs text-[var(--muted)]">{row.email}</p>
                    </td>
                    <td>{roleLabel(row.role)}</td>
                    <td>
                      {type === 'idle'
                        ? formatNumber(row.openLeads)
                        : row.teamLeader?.name || row.manager?.name || '—'}
                    </td>
                    <td className="whitespace-nowrap text-[var(--muted)]">
                      {type === 'idle'
                        ? row.lastActivityAt
                          ? formatRelative(row.lastActivityAt)
                          : 'Never'
                        : `${formatNumber(row.waitingDays)} days`}
                    </td>
                    {type === 'approvals' && (
                      <td>
                        <Link to="/user-approval" className="app-table-btn">
                          Review
                        </Link>
                      </td>
                    )}
                  </tr>
                ))
              ) : (
                rows.map((row) => (
                  <tr key={row.leadId}>
                    <td>
                      <LeadName name={row.name} mobile={row.mobile} />
                    </td>
                    <td className="max-w-[12rem] truncate">{row.campaign?.title || '—'}</td>
                    <td className="whitespace-nowrap">{row.assignedTo?.name || 'Unassigned'}</td>
                    <td>
                      <StatusBadge status={row.status} />
                    </td>
                    <td className="whitespace-nowrap text-[var(--muted)]">
                      {row.waitingDays === null || row.waitingDays === undefined ? '—' : `${row.waitingDays} days`}
                    </td>
                    <td>
                      <OpenLink to={leadLink(role, row.campaign?.campaignId, row.status)} />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
      <Pager
        page={data?.pagination?.page || page}
        totalPages={data?.pagination?.totalPages}
        total={data?.pagination?.total}
        onChange={setPage}
      />
    </div>
  )
}

// ---------- donut / ring (no bars) ----------

const EMPTY_SLICES = [{ key: 'empty', label: 'No data', value: 1, color: '#e2e8f0' }]

const Donut = ({ data, size = 168, thickness = 20, title, subtitle }) => {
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
        {hasData && <Tooltip formatter={(value, name) => [formatNumber(value), name]} />}
      </PieChart>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-2 text-center">
        <span className={`${small ? 'text-sm' : 'text-2xl'} font-bold leading-tight tabular-nums text-[var(--text)]`}>{title}</span>
        {subtitle && <span className="text-[0.68rem] leading-tight text-[var(--muted)]">{subtitle}</span>}
      </div>
    </div>
  )
}

const Dot = ({ color }) => <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: color }} />

// ---------- last 30 days (area chart) ----------

const ActivityTrend = ({ campaignId }) => {
  const { data, error, reload } = useReport('/performance/trend', { period: 'last30days', groupBy: 'day', campaignId })

  return (
    <Panel title="Last 30 days" subtitle="Leads given out, worked and completed each day">
      {error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : !data ? (
        <SkeletonBlock className="h-80" />
      ) : (
        <>
          <div className="mb-3 grid grid-cols-3 gap-2">
            {TREND_SERIES.map((series) => (
              <div key={series.key} className="rounded-xl px-3 py-2" style={{ background: `${series.color}12` }}>
                <p className="flex items-center gap-1.5 text-xs font-medium text-[var(--muted)]">
                  <Dot color={series.color} /> {series.label}
                </p>
                <p className="mt-0.5 text-xl font-bold tabular-nums" style={{ color: series.color }}>
                  {formatNumber(data.totals?.[series.key])}
                </p>
              </div>
            ))}
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.series || []} margin={{ top: 6, right: 8, left: -18, bottom: 0 }}>
                <defs>
                  {TREND_SERIES.map((series) => (
                    <linearGradient key={series.key} id={`dash-${series.key}`} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={series.color} stopOpacity={0.28} />
                      <stop offset="100%" stopColor={series.color} stopOpacity={0} />
                    </linearGradient>
                  ))}
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#eef2f7" />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#6b7280' }} tickLine={false} axisLine={false} minTickGap={24} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#6b7280' }} tickLine={false} axisLine={false} />
                <Tooltip formatter={(value, name) => [formatNumber(value), name]} />
                {TREND_SERIES.map((series) => (
                  <Area
                    key={series.key}
                    type="monotone"
                    dataKey={series.key}
                    name={series.label}
                    stroke={series.color}
                    strokeWidth={2.5}
                    fill={`url(#dash-${series.key})`}
                    dot={false}
                    activeDot={{ r: 4 }}
                  />
                ))}
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </>
      )}
    </Panel>
  )
}

// ---------- where the leads are (donut by stage) ----------

const LeadSnapshot = ({ snapshot }) => {
  const total = snapshot.total || 0
  const stages = LEAD_STAGES.map((stage) => ({ key: stage.key, label: stage.label, value: snapshot[stage.key] || 0, color: stage.color }))

  return (
    <div className="flex flex-col items-center gap-4">
      <Donut data={stages} title={formatNumber(total)} subtitle="total leads" />
      <ul className="w-full space-y-2">
        {LEAD_STAGES.map((stage) => {
          const parts = stage.parts.filter((part) => snapshot[part.key] !== undefined)
          return (
            <li key={stage.key} className="rounded-xl border border-[var(--border)] px-3 py-2">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-sm font-semibold text-[var(--text)]">
                  <Dot color={stage.color} /> {stage.label}
                  <span className="text-xs font-normal text-[var(--muted)]">{stage.hint}</span>
                </span>
                <span className="text-sm font-bold tabular-nums text-[var(--text)]">
                  {formatNumber(snapshot[stage.key])}
                  <span className="ml-1 text-xs font-medium text-[var(--muted)]">{formatPercent(percentOf(snapshot[stage.key], total))}</span>
                </span>
              </div>
              <p className="mt-0.5 text-[0.7rem] text-[var(--muted)]">
                {parts.map((part) => `${part.label} ${formatNumber(snapshot[part.key])}`).join(' · ')}
              </p>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

// ---------- team today (donut + one ring per role) ----------

const TeamToday = ({ team }) => {
  const other = Math.max((team.total || 0) - team.workingToday - team.idleToday, 0)

  const slices = [
    { key: 'working', label: 'Working', hint: 'updated a lead today', value: team.workingToday, color: '#10b981' },
    { key: 'idle', label: 'Idle', hint: 'active, no update yet', value: team.idleToday, color: '#f59e0b' },
    { key: 'other', label: 'Inactive', hint: 'inactive or not approved', value: other, color: '#cbd5e1' },
  ]

  return (
    <div className="space-y-4">
      <div className="flex flex-col items-center gap-4 sm:flex-row">
        <Donut data={slices} size={156} thickness={18} title={`${formatNumber(team.workingToday)}/${formatNumber(team.total)}`} subtitle="working today" />
        <ul className="w-full space-y-2">
          {[...slices, { key: 'approval', label: 'Pending approval', hint: 'cannot log in yet', value: team.pendingApproval, color: '#ef4444' }].map((item) => (
            <li key={item.key} className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border)] px-3 py-1.5">
              <span className="flex min-w-0 items-center gap-2">
                <Dot color={item.color} />
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-[var(--text)]">{item.label}</span>
                  <span className="block truncate text-[0.7rem] text-[var(--muted)]">{item.hint}</span>
                </span>
              </span>
              <span className="text-lg font-bold tabular-nums text-[var(--text)]">{formatNumber(item.value)}</span>
            </li>
          ))}
        </ul>
      </div>

      {(team.byRole || []).length > 0 && (
        <div className="grid grid-cols-3 gap-2 border-t border-[var(--border)] pt-3">
          {team.byRole.map((item) => (
            <div key={item.role} className="flex flex-col items-center gap-1">
              <Donut
                size={84}
                thickness={10}
                data={[
                  { key: 'working', label: 'Working', value: item.workingToday, color: '#10b981' },
                  { key: 'rest', label: 'Not working', value: Math.max((item.total || 0) - item.workingToday, 0), color: '#e2e8f0' },
                ]}
                title={`${formatNumber(item.workingToday)}/${formatNumber(item.total)}`}
              />
              <span className="text-xs font-semibold text-[var(--text)]">{item.label}s</span>
              <span className="text-[0.68rem] text-[var(--muted)]">working today</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

// ---------- campaigns (one "% done" ring each) ----------

const CampaignsPanel = ({ campaigns, role, compact = false }) => (
  <Panel title="Campaigns" subtitle={`${formatNumber(campaigns?.total)} campaigns · ${formatNumber(campaigns?.active)} active · how much is done`}>
    {(campaigns?.top || []).length === 0 ? (
      <EmptyState title="No campaigns" message="No leads in your scope yet." />
    ) : (
      <div className={`grid gap-2.5 ${compact ? '' : 'sm:grid-cols-2'}`}>
        {campaigns.top.map((campaign) => {
          const done = percentOf(campaign.closed, campaign.total)
          return (
            <Link
              key={campaign.campaignId}
              to={leadLink(role, campaign.campaignId)}
              className="flex items-center gap-3 rounded-xl border border-[var(--border)] p-3 transition hover:border-[var(--primary)] hover:shadow-sm"
            >
              <Donut
                size={88}
                thickness={10}
                data={[
                  { key: 'closed', label: 'Closed', value: campaign.closed, color: '#10b981' },
                  { key: 'inProgress', label: 'In progress', value: campaign.inProgress, color: '#3b82f6' },
                  { key: 'open', label: 'Open', value: campaign.open, color: '#fcd34d' },
                ]}
                title={formatPercent(done)}
                subtitle="done"
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold capitalize text-[var(--text)]">{campaign.title}</p>
                <p className="text-xs text-[var(--muted)]">
                  {formatNumber(campaign.total)} leads · {formatNumber(campaign.updatedToday)} updated today
                </p>
                <ul className="mt-1.5 space-y-0.5 text-[0.7rem] text-[var(--muted)]">
                  <li className="flex items-center gap-1.5"><Dot color="#fcd34d" /> Open <b className="ml-auto tabular-nums text-[var(--text)]">{formatNumber(campaign.open)}</b></li>
                  <li className="flex items-center gap-1.5"><Dot color="#3b82f6" /> In progress <b className="ml-auto tabular-nums text-[var(--text)]">{formatNumber(campaign.inProgress)}</b></li>
                  <li className="flex items-center gap-1.5"><Dot color="#10b981" /> Closed <b className="ml-auto tabular-nums text-[var(--text)]">{formatNumber(campaign.closed)}</b></li>
                  {campaign.unassigned !== undefined && (
                    <li className="flex items-center gap-1.5"><Dot color="#cbd5e1" /> Unassigned <b className="ml-auto tabular-nums text-[var(--text)]">{formatNumber(campaign.unassigned)}</b></li>
                  )}
                </ul>
              </div>
            </Link>
          )
        })}
      </div>
    )}
  </Panel>
)

// ---------- page ----------

const Dashboard = () => {
  const { role: authRole } = useAuth()
  const [campaignId, setCampaignId] = useState('')
  const [attentionType, setAttentionType] = useState(null)

  const { data, loading, error, reload } = useReport('/dashboard', { campaignId })

  const role = normalizeRole(data?.viewer?.role || authRole)
  const widgets = new Set(data?.widgets || [])
  const attentionItems = useMemo(() => data?.attention?.items || [], [data])

  // Open the first attention list that has something in it
  useEffect(() => {
    if (!attentionItems.length) return
    if (attentionType && attentionItems.some((item) => item.type === attentionType)) return
    const firstWithCount = attentionItems.find((item) => item.count > 0)
    setAttentionType(firstWithCount ? firstWithCount.type : attentionItems[0].type)
  }, [attentionItems, attentionType])

  const selectedAttention = attentionItems.find((item) => item.type === attentionType)

  return (
    <div className="space-y-3">
      <PageHeader
        title="Dashboard"
        subtitle={
          data?.viewer
            ? `Welcome, ${data.viewer.name} · ${data.viewer.roleLabel || roleLabel(data.viewer.role)}`
            : 'Your work at a glance'
        }
        actions={
          <>
            <CampaignSelect value={campaignId} onChange={setCampaignId} label="" className="w-52" />
            <button
              type="button"
              onClick={reload}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-sm font-semibold text-[var(--text)] shadow-sm hover:bg-[var(--surface-alt)]"
            >
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Refresh
            </button>
          </>
        }
      />

      {error && !data ? (
        <ErrorState message={error} onRetry={reload} />
      ) : !data ? (
        <div className="space-y-3">
          <StatCardsSkeleton count={4} />
          <div className="grid gap-3 lg:grid-cols-2">
            <SkeletonBlock className="h-64" />
            <SkeletonBlock className="h-64" />
          </div>
        </div>
      ) : (
        <>
          {/* TODAY vs yesterday same time */}
          <Panel title="Today" subtitle={`Compared with ${data.today?.compareTo || 'yesterday'}`}>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7">
              {TODAY_CARDS.filter((card) => data.today?.[card.key]).map((card) => {
                const compare = data.today[card.key]
                return (
                  <StatCard
                    key={card.key}
                    label={card.label}
                    value={formatNumber(compare.today)}
                    icon={card.icon}
                    tone={card.tone}
                    delta={compare.change ? <Delta value={compare.change} invert={card.invert} /> : undefined}
                    hint={compareHint(compare)}
                  />
                )
              })}
            </div>
          </Panel>

          {/* MY WORK (manager / tl / tc) */}
          {widgets.has('myWork') && data.myWork && (
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-6">
              {MY_WORK_CARDS.filter((card) => card.key !== 'toDistribute' || role !== 'tc').map((card) => (
                <StatCard
                  key={card.key}
                  label={card.label}
                  value={formatNumber(data.myWork[card.key])}
                  icon={card.icon}
                  tone={card.tone}
                  hint={
                    card.key === 'doneToday'
                      ? `${formatNumber(data.myWork.completedToday)} completed`
                      : card.key === 'completed'
                        ? `of ${formatNumber(data.myWork.total)} you hold`
                        : card.hint
                  }
                />
              ))}
            </div>
          )}

          {/* LAST 30 DAYS + WHERE THE LEADS ARE */}
          <div className="grid gap-3 xl:grid-cols-3">
            <div className="xl:col-span-2">
              <ActivityTrend campaignId={campaignId} />
            </div>
            {widgets.has('snapshot') && data.snapshot ? (
              <Panel title="Where the leads are" subtitle="Every lead, grouped by stage">
                {!data.snapshot.total ? <EmptyState title="No leads yet" /> : <LeadSnapshot snapshot={data.snapshot} />}
              </Panel>
            ) : (
              <CampaignsPanel campaigns={data.campaigns} role={role} compact />
            )}
          </div>

          {/* TEAM + CAMPAIGNS (admin / manager / tl) */}
          {widgets.has('snapshot') && (
            <div className="grid gap-3 xl:grid-cols-2">
              {widgets.has('team') && data.team && (
                <Panel title="Team today" subtitle={`${formatNumber(data.team.total)} members`}>
                  <TeamToday team={data.team} />
                </Panel>
              )}
              <CampaignsPanel campaigns={data.campaigns} role={role} />
            </div>
          )}

          {/* NEEDS ATTENTION */}
          <Panel
            title="Needs attention"
            subtitle={`Stale after ${data.attention?.settings?.staleDays ?? 2} days · follow-up after ${data.attention?.settings?.followUpDays ?? 1} day`}
            actions={<AlertTriangle size={16} className="text-amber-500" />}
          >
            <div className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
              {attentionItems.map((item) => (
                <StatCard
                  key={item.type}
                  label={item.label}
                  value={formatNumber(item.count)}
                  tone={item.count > 0 ? 'amber' : 'slate'}
                  icon={item.type === 'idle' || item.type === 'approvals' ? Users : AlertTriangle}
                  onClick={() => setAttentionType(item.type)}
                  active={item.type === attentionType}
                />
              ))}
            </div>
            {selectedAttention && (
              <AttentionList type={selectedAttention.type} label={selectedAttention.label} role={role} campaignId={campaignId} />
            )}
          </Panel>

        </>
      )}
    </div>
  )
}

export default Dashboard
