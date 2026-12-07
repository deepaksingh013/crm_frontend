import React, { useEffect, useMemo, useState } from 'react'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { CheckCircle2, Inbox, PencilLine, PhoneCall, RefreshCw, Search, Target, TrendingUp, Trophy, XCircle } from 'lucide-react'
import { useReport } from '../../../hooks/useReport'
import { useAuth } from '../../../hooks/useAuth'
import { PERIOD_OPTIONS, normalizeRole, periodParams } from '../../../components/reports/reportHelpers'
import {
  DateInput,
  EmptyState,
  ErrorState,
  PageHeader,
  Pager,
  Panel,
  SegmentedTabs,
  SelectInput,
  SkeletonBlock,
  StatCard,
  StatCardsSkeleton,
  formatNumber,
  formatPercent,
  roleLabel,
  statusColor,
  statusLabel,
} from '../../../components/reports/ReportUI'

// =========================================
// Performance tracker (GET /api/performance/*)
// =========================================

const STATUS_KEYS = ['new', 'pending', 'complete', 'reject', 'holding', 'notConnected']

// Same names as the sidebar / Leads page ("reject" -> "Rejected")
const STATUS_NAMES = Object.fromEntries(STATUS_KEYS.map((key) => [key, statusLabel(key)]))

const SORT_LABELS = {
  complete: 'Complete',
  total: 'Total leads',
  conversionRate: 'Conversion rate',
  connectRate: 'Connect rate',
  workRate: 'Work rate',
  rejectionRate: 'Rejection rate',
  attempted: 'Attempted',
  connected: 'Connected',
  leadsUpdated: 'Leads updated',
  name: 'Name',
}

const formatRange = (filters) => {
  if (!filters?.start && !filters?.end) return 'All time'

  const format = (value) =>
    new Date(value).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: filters.tz || 'Asia/Kolkata' })

  // `end` is exclusive: show the day before it
  const end = filters.end ? new Date(new Date(filters.end).getTime() - 1) : null

  return `${filters.start ? format(filters.start) : '…'} – ${end ? format(end) : 'today'}`
}

const RateCell = ({ value }) => (
  <div className="flex items-center gap-2">
    <div className="h-1.5 w-14 overflow-hidden rounded-full bg-[var(--surface-alt)]">
      <div className="h-full rounded-full bg-[var(--primary)]" style={{ width: `${Math.min(Number(value) || 0, 100)}%` }} />
    </div>
    <span className="tabular-nums">{formatPercent(value)}</span>
  </div>
)

// ---------- leaderboard ----------

const Leaderboard = ({ baseParams, canViewTeam, sortOptions, onFocusUser }) => {
  const [view, setView] = useState('individual')
  const [sortBy, setSortBy] = useState('complete')
  const [order, setOrder] = useState('desc')
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [page, setPage] = useState(1)

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), 350)
    return () => clearTimeout(timer)
  }, [search])

  const paramsKey = JSON.stringify(baseParams)

  useEffect(() => setPage(1), [paramsKey, view, sortBy, order, debouncedSearch])

  const { data, loading, error, reload } = useReport('/performance/users', {
    ...baseParams,
    view,
    sortBy,
    order,
    search: debouncedSearch,
    page,
    limit: 15,
  })

  const rows = data?.data || []
  const isTeamView = view === 'team'

  return (
    <Panel
      title="Leaderboard"
      subtitle={isTeamView ? 'Each person plus everyone under them' : 'Each person’s own leads'}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          {canViewTeam && (
            <SegmentedTabs
              value={view}
              onChange={setView}
              tabs={[
                { value: 'individual', label: 'Individual' },
                { value: 'team', label: 'With team' },
              ]}
            />
          )}
          <div className="relative">
            <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--muted)]" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search name / email"
              className="h-8 w-40 rounded-md border border-[var(--border)] bg-[var(--surface-alt)] pl-8 pr-2 text-xs outline-none focus:border-[var(--primary)]"
            />
          </div>
          <select value={sortBy} onChange={(event) => setSortBy(event.target.value)} className="h-8 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 text-xs">
            {sortOptions.map((option) => (
              <option key={option} value={option}>
                Sort: {SORT_LABELS[option] || STATUS_NAMES[option] || option}
              </option>
            ))}
          </select>
          <select value={order} onChange={(event) => setOrder(event.target.value)} className="h-8 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 text-xs">
            <option value="desc">High → low</option>
            <option value="asc">Low → high</option>
          </select>
        </div>
      }
    >
      {error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : (
        <div className="space-y-2">
          <div className="app-table-card">
            <div className="overflow-x-auto">
              <table className="app-table min-w-[60rem]">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Person</th>
                    {isTeamView && <th>Team</th>}
                    <th>Leads</th>
                    <th>Complete</th>
                    <th>Conversion</th>
                    <th>Attempted</th>
                    <th>Connect rate</th>
                    <th>Rejected</th>
                    <th>Holding</th>
                    <th>Not Connected</th>
                    <th>New + Pending</th>
                    <th>Updated</th>
                    {onFocusUser && <th>Action</th>}
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    Array.from({ length: 6 }).map((_, index) => (
                      <tr key={index} className="app-table-skeleton">
                        {Array.from({ length: 12 }).map((__, cell) => (
                          <td key={cell}>
                            <span className="lead-skeleton block h-3.5 w-12 rounded" />
                          </td>
                        ))}
                      </tr>
                    ))
                  ) : rows.length === 0 ? (
                    <tr>
                      <td colSpan={14} className="py-8 text-center text-sm text-[var(--muted)]">
                        No people match these filters.
                      </td>
                    </tr>
                  ) : (
                    rows.map((row) => (
                      <tr key={row.userId}>
                        <td className="font-semibold tabular-nums text-[var(--muted)]">
                          {row.rank <= 3 ? <Trophy size={14} className={row.rank === 1 ? 'text-amber-500' : row.rank === 2 ? 'text-slate-400' : 'text-orange-400'} /> : row.rank}
                        </td>
                        <td>
                          <p className="whitespace-nowrap font-semibold text-[var(--text)]">
                            {row.name}
                            {row.isSelf && <span className="ml-1.5 rounded bg-blue-50 px-1 text-[0.65rem] font-bold text-[var(--primary)]">YOU</span>}
                            {!row.isActive && <span className="ml-1.5 rounded bg-slate-100 px-1 text-[0.65rem] font-bold text-slate-500">INACTIVE</span>}
                          </p>
                          <p className="text-xs text-[var(--muted)]">{roleLabel(row.role)}</p>
                        </td>
                        {isTeamView && <td className="tabular-nums">{formatNumber(row.teamSize)}</td>}
                        <td className="tabular-nums font-semibold">{formatNumber(row.total)}</td>
                        <td className="tabular-nums text-emerald-600">{formatNumber(row.complete)}</td>
                        <td>
                          <RateCell value={row.conversionRate} />
                        </td>
                        <td className="tabular-nums">{formatNumber(row.attempted)}</td>
                        <td className="tabular-nums">{formatPercent(row.connectRate)}</td>
                        <td className="tabular-nums text-red-600">{formatNumber(row.reject)}</td>
                        <td className="tabular-nums text-orange-600">{formatNumber(row.holding)}</td>
                        <td className="tabular-nums text-slate-500">{formatNumber(row.notConnected)}</td>
                        <td className="tabular-nums text-amber-600">{formatNumber(row.untouched)}</td>
                        <td className="tabular-nums">{formatNumber(row.activity?.leadsUpdated)}</td>
                        {onFocusUser && (
                          <td>
                            <button type="button" onClick={() => onFocusUser(row.userId)} className="app-table-btn">
                              Focus
                            </button>
                          </td>
                        )}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
          <Pager page={data?.pagination?.page || page} totalPages={data?.pagination?.totalPages} total={data?.pagination?.total} onChange={setPage} />
        </div>
      )}
    </Panel>
  )
}

// ---------- page ----------

const PerformanceTracker = () => {
  const { role: authRole } = useAuth()

  const [period, setPeriod] = useState('last30days')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [campaignId, setCampaignId] = useState('')
  const [userId, setUserId] = useState('')
  const [includeTeam, setIncludeTeam] = useState(false)
  const [roleFilter, setRoleFilter] = useState('')
  const [groupBy, setGroupBy] = useState('day')

  const filtersReq = useReport('/performance/filters')
  const options = filtersReq.data?.options
  const canViewTeam = filtersReq.data ? filtersReq.data.canViewTeam : normalizeRole(authRole) !== 'tc'

  const customIncomplete = period === 'custom' && (!fromDate || !toDate)

  const baseParams = useMemo(
    () => ({
      ...periodParams(period, fromDate, toDate),
      campaignId,
      ...(canViewTeam && userId ? { userId, includeTeam: includeTeam ? 'true' : '' } : {}),
      ...(canViewTeam && !userId && roleFilter ? { role: roleFilter } : {}),
    }),
    [period, fromDate, toDate, campaignId, userId, includeTeam, roleFilter, canViewTeam]
  )

  const summary = useReport('/performance/summary', baseParams, { enabled: !customIncomplete })
  const trend = useReport('/performance/trend', { ...baseParams, groupBy }, { enabled: !customIncomplete })
  const campaigns = useReport('/performance/campaigns', baseParams, { enabled: !customIncomplete })

  const kpis = summary.data?.kpis
  const activity = summary.data?.activity

  const userOptions = useMemo(
    () => [
      { value: '', label: 'Whole team' },
      ...(options?.users || []).map((user) => ({
        value: user.userId,
        label: `${user.name}${user.isSelf ? ' (you)' : ''} · ${roleLabel(user.role)}${user.isActive ? '' : ' · inactive'}`,
      })),
    ],
    [options]
  )

  const statusPie = useMemo(
    () => (summary.data?.charts?.statusDistribution || [])
        .filter((item) => item.value > 0)
        .map((item) => ({ ...item, label: statusLabel(item.key) })),
    [summary.data]
  )

  const roleBars = useMemo(
    () =>
      (summary.data?.charts?.roleBreakdown || []).map((item) => ({
        name: item.label,
        ...Object.fromEntries(STATUS_KEYS.map((key) => [STATUS_NAMES[key], item[key] || 0])),
      })),
    [summary.data]
  )

  const campaignBars = useMemo(
    () =>
      (campaigns.data?.data || []).slice(0, 10).map((item) => ({
        name: item.title,
        Complete: item.complete,
        Rejected: item.reject,
        Holding: item.holding,
        'Not Connected': item.notConnected,
        'New + Pending': item.untouched,
      })),
    [campaigns.data]
  )

  const reloadAll = () => {
    summary.reload()
    trend.reload()
    campaigns.reload()
  }

  const anyLoading = summary.loading || trend.loading || campaigns.loading

  return (
    <div className="space-y-3">
      <PageHeader
        title="Performance Tracker"
        subtitle={summary.data ? formatRange(summary.data.filters) : 'Team and individual performance'}
        actions={
          <button
            type="button"
            onClick={reloadAll}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-sm font-semibold text-[var(--text)] shadow-sm hover:bg-[var(--surface-alt)]"
          >
            <RefreshCw size={14} className={anyLoading ? 'animate-spin' : ''} /> Refresh
          </button>
        }
      />

      {/* FILTER BAR */}
      <div className="grid grid-cols-2 gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-2.5 shadow-sm sm:grid-cols-3 lg:grid-cols-6">
        <SelectInput label="Period" value={period} onChange={setPeriod} options={PERIOD_OPTIONS} />
        {period === 'custom' && (
          <>
            <DateInput label="From" value={fromDate} onChange={setFromDate} max={toDate || undefined} />
            <DateInput label="To" value={toDate} onChange={setToDate} min={fromDate || undefined} />
          </>
        )}
        <SelectInput
          label="Campaign"
          value={campaignId}
          onChange={setCampaignId}
          options={[
            { value: '', label: 'All campaigns' },
            ...(options?.campaigns || []).map((campaign) => ({ value: campaign.campaignId, label: campaign.title })),
          ]}
        />
        {canViewTeam && (
          <>
            <SelectInput label="Person" value={userId} onChange={setUserId} options={userOptions} />
            {userId ? (
              <label className="flex items-end gap-2 pb-2 text-xs font-medium text-[var(--text)]">
                <input type="checkbox" checked={includeTeam} onChange={(event) => setIncludeTeam(event.target.checked)} className="h-4 w-4" />
                Include their team
              </label>
            ) : (
              <SelectInput
                label="Role"
                value={roleFilter}
                onChange={setRoleFilter}
                options={[{ value: '', label: 'All roles' }, ...(options?.roles || [])]}
              />
            )}
          </>
        )}
      </div>

      {customIncomplete ? (
        <EmptyState title="Pick both dates" message="Choose a From and To date to see the custom range." />
      ) : summary.error && !summary.data ? (
        <ErrorState message={summary.error} onRetry={summary.reload} />
      ) : (
        <>
          {/* KPI CARDS */}
          {!kpis ? (
            <StatCardsSkeleton count={8} />
          ) : (
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 xl:grid-cols-8">
              <StatCard label="Leads" value={formatNumber(kpis.total)} icon={Inbox} tone="blue" hint="assigned in range" />
              <StatCard label="Complete" value={formatNumber(kpis.complete)} icon={CheckCircle2} tone="green" hint={`${formatPercent(kpis.conversionRate)} conversion`} />
              <StatCard label="Attempted" value={formatNumber(kpis.attempted)} icon={PhoneCall} tone="violet" hint={`${formatPercent(kpis.workRate)} work rate`} />
              <StatCard label="Connected" value={formatNumber(kpis.connected)} icon={Target} tone="blue" hint={`${formatPercent(kpis.connectRate)} connect rate`} />
              <StatCard label="Rejected" value={formatNumber(kpis.reject)} icon={XCircle} tone="red" hint={`${formatPercent(kpis.rejectionRate)} of leads`} />
              <StatCard label="New + Pending" value={formatNumber(kpis.untouched)} icon={Inbox} tone="amber" hint="not worked yet" />
              <StatCard label="Leads updated" value={formatNumber(activity?.leadsUpdated)} icon={PencilLine} tone="slate" hint={`${formatNumber(activity?.complete)} closed`} />
              {summary.data?.unassigned !== null && summary.data?.unassigned !== undefined ? (
                <StatCard label="Unassigned pool" value={formatNumber(summary.data.unassigned)} icon={Inbox} tone="slate" hint="not given to anyone" />
              ) : (
                <StatCard label="People" value={formatNumber(summary.data?.scope?.userCount)} icon={TrendingUp} tone="slate" hint="in this view" />
              )}
            </div>
          )}

          {/* TREND + STATUS */}
          <div className="grid gap-3 xl:grid-cols-3">
            <Panel
              title="Trend"
              subtitle={trend.data ? formatRange(trend.data.filters) : 'Leads assigned and updated over time'}
              className="xl:col-span-2"
              actions={
                <SegmentedTabs
                  value={groupBy}
                  onChange={setGroupBy}
                  tabs={[
                    { value: 'day', label: 'Day' },
                    { value: 'week', label: 'Week' },
                    { value: 'month', label: 'Month' },
                  ]}
                />
              }
            >
              {trend.error ? (
                <ErrorState message={trend.error} onRetry={trend.reload} />
              ) : !trend.data ? (
                <SkeletonBlock className="h-64" />
              ) : (
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={trend.data.series} margin={{ top: 6, right: 8, left: -18, bottom: 0 }}>
                      <defs>
                        <linearGradient id="perfAssigned" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#0b38ff" stopOpacity={0.25} />
                          <stop offset="100%" stopColor="#0b38ff" stopOpacity={0} />
                        </linearGradient>
                        <linearGradient id="perfUpdated" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#8b5cf6" stopOpacity={0.2} />
                          <stop offset="100%" stopColor="#8b5cf6" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                      <XAxis dataKey="label" tick={{ fontSize: 11 }} minTickGap={16} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                      <Area type="monotone" dataKey="assigned" name="Assigned" stroke="#0b38ff" fill="url(#perfAssigned)" strokeWidth={2} />
                      <Area type="monotone" dataKey="updated" name="Updated" stroke="#8b5cf6" fill="url(#perfUpdated)" strokeWidth={2} />
                      <Area type="monotone" dataKey="updatedComplete" name="Complete" stroke={statusColor('complete')} fill="none" strokeWidth={2} />
                      <Area type="monotone" dataKey="updatedReject" name="Rejected" stroke={statusColor('reject')} fill="none" strokeWidth={1.5} />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Panel>

            <Panel title="Status split" subtitle="Where the leads stand now">
              {!summary.data ? (
                <SkeletonBlock className="h-64" />
              ) : statusPie.length === 0 ? (
                <EmptyState title="No leads in this range" />
              ) : (
                <div className="flex flex-col items-center gap-2">
                  <div className="h-44 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie data={statusPie} dataKey="value" nameKey="label" innerRadius="55%" outerRadius="90%" paddingAngle={1}>
                          {statusPie.map((item) => (
                            <Cell key={item.key} fill={statusColor(item.key)} />
                          ))}
                        </Pie>
                        <Tooltip formatter={(value, name, entry) => [`${formatNumber(value)} (${formatPercent(entry.payload.percentage)})`, name]} />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <ul className="grid w-full grid-cols-2 gap-x-3 gap-y-1 text-xs">
                    {statusPie.map((item) => (
                      <li key={item.key} className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 text-[var(--muted)]">
                          <span className="h-2.5 w-2.5 rounded-sm" style={{ background: statusColor(item.key) }} />
                          {item.label}
                        </span>
                        <span className="font-semibold tabular-nums">{formatPercent(item.percentage)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </Panel>
          </div>

          {/* ROLE BREAKDOWN + TOP PERFORMERS */}
          {canViewTeam && (
            <div className="grid gap-3 xl:grid-cols-3">
              <Panel title="By role" subtitle="Lead status per role" className="xl:col-span-2">
                {!summary.data ? (
                  <SkeletonBlock className="h-56" />
                ) : roleBars.length === 0 ? (
                  <EmptyState title="No data" />
                ) : (
                  <div className="h-56">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={roleBars} margin={{ top: 6, right: 8, left: -18, bottom: 0 }} maxBarSize={56}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                        <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                        <Tooltip />
                        <Legend wrapperStyle={{ fontSize: 11 }} />
                        {STATUS_KEYS.map((key, index) => (
                          <Bar
                            key={key}
                            dataKey={STATUS_NAMES[key]}
                            stackId="status"
                            fill={statusColor(key)}
                            radius={index === STATUS_KEYS.length - 1 ? [3, 3, 0, 0] : undefined}
                          />
                        ))}
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </Panel>

              <Panel title="Top performers" subtitle="Most completed leads">
                {!summary.data ? (
                  <SkeletonBlock className="h-56" />
                ) : (summary.data.topPerformers || []).length === 0 ? (
                  <EmptyState title="No completions yet" />
                ) : (
                  <ol className="space-y-2">
                    {summary.data.topPerformers.map((person, index) => (
                      <li key={person.userId} className="flex items-center gap-2.5">
                        <span
                          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                            index === 0 ? 'bg-amber-100 text-amber-700' : index === 1 ? 'bg-slate-100 text-slate-600' : 'bg-orange-50 text-orange-600'
                          }`}
                        >
                          {index + 1}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-[var(--text)]">{person.name}</p>
                          <p className="text-xs text-[var(--muted)]">
                            {roleLabel(person.role)} · {formatNumber(person.total)} leads
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="text-sm font-bold tabular-nums text-emerald-600">{formatNumber(person.complete)}</p>
                          <p className="text-[0.7rem] text-[var(--muted)]">{formatPercent(person.conversionRate)}</p>
                        </div>
                      </li>
                    ))}
                  </ol>
                )}
              </Panel>
            </div>
          )}

          {/* LEADERBOARD */}
          <Leaderboard
            baseParams={baseParams}
            canViewTeam={canViewTeam}
            sortOptions={(options?.sortBy || Object.keys(SORT_LABELS)).filter(Boolean)}
            onFocusUser={canViewTeam ? setUserId : null}
          />

          {/* CAMPAIGNS */}
          <Panel title="Campaign performance" subtitle={`${formatNumber(campaigns.data?.count)} campaigns with activity`}>
            {campaigns.error ? (
              <ErrorState message={campaigns.error} onRetry={campaigns.reload} />
            ) : !campaigns.data ? (
              <SkeletonBlock className="h-56" />
            ) : campaigns.data.data.length === 0 ? (
              <EmptyState title="No campaign activity" message="No leads were assigned or updated in this range." />
            ) : (
              <div className="grid gap-3 xl:grid-cols-5">
                <div className="h-64 xl:col-span-2">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={campaignBars} layout="vertical" margin={{ top: 4, right: 8, left: 8, bottom: 0 }} maxBarSize={28}>
                      <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e2e8f0" />
                      <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                      <YAxis type="category" dataKey="name" width={110} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="Complete" stackId="c" fill={statusColor('complete')} />
                      <Bar dataKey="Rejected" stackId="c" fill={statusColor('reject')} />
                      <Bar dataKey="Holding" stackId="c" fill={statusColor('holding')} />
                      <Bar dataKey="Not Connected" stackId="c" fill={statusColor('notConnected')} />
                      <Bar dataKey="New + Pending" stackId="c" fill={statusColor('pending')} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <div className="app-table-card xl:col-span-3">
                  <div className="overflow-x-auto">
                    <table className="app-table min-w-[36rem]">
                      <thead>
                        <tr>
                          <th>Campaign</th>
                          <th>Leads</th>
                          <th>Complete</th>
                          <th>Conversion</th>
                          <th>Work rate</th>
                          <th>Updated</th>
                        </tr>
                      </thead>
                      <tbody>
                        {campaigns.data.data.map((row) => (
                          <tr key={row.campaignId}>
                            <td>
                              <span className="font-semibold capitalize text-[var(--text)]">{row.title}</span>
                              {!row.isActive && <span className="ml-1.5 text-[0.65rem] font-bold text-slate-400">INACTIVE</span>}
                            </td>
                            <td className="tabular-nums">{formatNumber(row.total)}</td>
                            <td className="tabular-nums text-emerald-600">{formatNumber(row.complete)}</td>
                            <td>
                              <RateCell value={row.conversionRate} />
                            </td>
                            <td className="tabular-nums">{formatPercent(row.workRate)}</td>
                            <td className="tabular-nums">{formatNumber(row.activity?.leadsUpdated)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}
          </Panel>
        </>
      )}
    </div>
  )
}

export default PerformanceTracker
