import React, { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { AlarmClock, CalendarClock, CalendarDays, CalendarX2, PauseCircle, Percent, RefreshCw, Search, UserX } from 'lucide-react'
import { useReport } from '../../../hooks/useReport'
import { useAuth } from '../../../hooks/useAuth'
import CampaignSelect from '../../../components/reports/CampaignSelect'
import { leadLink, normalizeRole } from '../../../components/reports/reportHelpers'
import {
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
  formatDate,
  formatNumber,
  formatPercent,
  formatRelative,
  roleLabel,
} from '../../../components/reports/ReportUI'

// =========================================
// Overdue follow-ups (GET /api/overdue/*)
// Holding leads grouped by their hold (follow-up) date
// =========================================

const BUCKET_TABS = [
  { value: 'overdue', label: 'Overdue' },
  { value: 'dueToday', label: 'Due today' },
  { value: 'upcoming', label: 'Upcoming' },
  { value: 'noDate', label: 'No date' },
  { value: 'all', label: 'All holding' },
]

const AGING_OPTIONS = [
  { value: '', label: 'Any age' },
  { value: 'd1', label: '1 day late' },
  { value: 'd2_3', label: '2-3 days late' },
  { value: 'd4_7', label: '4-7 days late' },
  { value: 'd8_15', label: '8-15 days late' },
  { value: 'd16plus', label: '16+ days late' },
]

const AGING_COLORS = ['#fca5a5', '#f87171', '#ef4444', '#dc2626', '#991b1b']

const StateBadge = ({ lead }) => {
  if (lead.state === 'overdue') {
    return <span className="inline-flex whitespace-nowrap rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-semibold text-red-700">{lead.overdueDays}d overdue</span>
  }
  if (lead.state === 'dueToday') {
    return <span className="inline-flex whitespace-nowrap rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-700">Due today</span>
  }
  if (lead.state === 'upcoming') {
    return <span className="inline-flex whitespace-nowrap rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700">In {lead.dueInDays}d</span>
  }
  return <span className="inline-flex whitespace-nowrap rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600">No date</span>
}

// ---------- lead list ----------

const OverdueLeadList = ({ role, campaignId, userId, bucket, onBucketChange }) => {
  const [aging, setAging] = useState('')
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [order, setOrder] = useState('asc')
  const [page, setPage] = useState(1)

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), 350)
    return () => clearTimeout(timer)
  }, [search])

  // aging only works with the overdue bucket
  useEffect(() => {
    if (bucket !== 'overdue') setAging('')
  }, [bucket])

  useEffect(() => setPage(1), [bucket, aging, debouncedSearch, order, campaignId, userId])

  const { data, loading, error, reload } = useReport('/overdue/leads', {
    bucket,
    aging: bucket === 'overdue' ? aging : '',
    search: debouncedSearch,
    order,
    campaignId,
    userId,
    page,
    limit: 15,
  })

  const rows = data?.data || []

  return (
    <Panel
      title="Holding leads"
      subtitle={data?.today ? `Today is ${formatDate(data.today)}` : 'Follow-up list'}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--muted)]" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search name / mobile"
              className="h-8 w-44 rounded-md border border-[var(--border)] bg-[var(--surface-alt)] pl-8 pr-2 text-xs outline-none focus:border-[var(--primary)]"
            />
          </div>
          {bucket === 'overdue' && (
            <select value={aging} onChange={(event) => setAging(event.target.value)} className="h-8 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 text-xs">
              {AGING_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          )}
          <select value={order} onChange={(event) => setOrder(event.target.value)} className="h-8 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 text-xs">
            <option value="asc">{bucket === 'overdue' ? 'Most late first' : 'Soonest first'}</option>
            <option value="desc">{bucket === 'overdue' ? 'Least late first' : 'Latest first'}</option>
          </select>
        </div>
      }
    >
      <div className="mb-2.5">
        <SegmentedTabs value={bucket} onChange={onBucketChange} tabs={BUCKET_TABS.map((tab) => ({ ...tab, count: data?.tabs?.[tab.value] }))} />
      </div>

      {error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : (
        <div className="space-y-2">
          <div className="app-table-card">
            <div className="overflow-x-auto">
              <table className="app-table min-w-[52rem]">
                <thead>
                  <tr>
                    <th>Lead</th>
                    <th>Campaign</th>
                    <th>Held by</th>
                    <th>Hold date</th>
                    <th>State</th>
                    <th>Reason</th>
                    <th>Last update</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    Array.from({ length: 6 }).map((_, index) => (
                      <tr key={index} className="app-table-skeleton">
                        {Array.from({ length: 8 }).map((__, cell) => (
                          <td key={cell}>
                            <span className="lead-skeleton block h-3.5 w-20 rounded" />
                          </td>
                        ))}
                      </tr>
                    ))
                  ) : rows.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-sm text-[var(--muted)]">
                        {bucket === 'overdue' ? 'No overdue follow-ups. Great job!' : 'No leads in this list.'}
                      </td>
                    </tr>
                  ) : (
                    rows.map((lead) => (
                      <tr key={lead.leadId}>
                        <td>
                          <p className="truncate font-semibold text-[var(--text)]">{lead.name}</p>
                          <p className="text-xs tabular-nums text-[var(--muted)]">{lead.mobile}</p>
                        </td>
                        <td className="max-w-[12rem] truncate capitalize">{lead.campaign?.title || '—'}</td>
                        <td className="whitespace-nowrap">
                          {lead.assignedTo ? (
                            <>
                              <p className="font-medium">{lead.assignedTo.name}</p>
                              <p className="text-xs text-[var(--muted)]">{lead.assignedTo.roleLabel || roleLabel(lead.assignedTo.role)}</p>
                            </>
                          ) : (
                            <span className="text-[var(--muted)]">Unassigned</span>
                          )}
                        </td>
                        <td className="whitespace-nowrap tabular-nums">{lead.holdDate ? formatDate(lead.holdDate) : '—'}</td>
                        <td>
                          <StateBadge lead={lead} />
                        </td>
                        <td className="max-w-[14rem] truncate text-[var(--muted)]" title={lead.reason || ''}>
                          {lead.reason || '—'}
                        </td>
                        <td className="whitespace-nowrap text-[var(--muted)]">
                          {lead.lastUpdatedAt ? formatRelative(lead.lastUpdatedAt) : '—'}
                          {lead.lastUpdatedBy && <p className="text-xs">by {lead.lastUpdatedBy.name}</p>}
                        </td>
                        <td>
                          {leadLink(role, lead.campaign?.campaignId, 'Holding') && (
                            <Link to={leadLink(role, lead.campaign?.campaignId, 'Holding')} className="app-table-btn">
                              Open
                            </Link>
                          )}
                        </td>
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

// ---------- people table ----------

const OverdueUsers = ({ campaignId, onFocusUser }) => {
  const [roleFilter, setRoleFilter] = useState('')
  const [onlyOverdue, setOnlyOverdue] = useState(false)
  const [page, setPage] = useState(1)

  useEffect(() => setPage(1), [roleFilter, onlyOverdue, campaignId])

  const { data, loading, error, reload } = useReport('/overdue/users', {
    role: roleFilter,
    includeZero: onlyOverdue ? 'false' : '',
    campaignId,
    page,
    limit: 10,
  })

  const rows = data?.data || []

  return (
    <Panel
      title="By person"
      subtitle="Who has follow-ups pending"
      actions={
        <div className="flex items-center gap-2">
          <select value={roleFilter} onChange={(event) => setRoleFilter(event.target.value)} className="h-8 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 text-xs">
            <option value="">All roles</option>
            <option value="manager">Managers</option>
            <option value="tl">Team leaders</option>
            <option value="tc">Telecallers</option>
          </select>
          <label className="flex items-center gap-1.5 text-xs font-medium text-[var(--text)]">
            <input type="checkbox" checked={onlyOverdue} onChange={(event) => setOnlyOverdue(event.target.checked)} className="h-4 w-4" />
            Only with overdue
          </label>
        </div>
      }
    >
      {error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : (
        <div className="space-y-2">
          <div className="app-table-card">
            <div className="overflow-x-auto">
              <table className="app-table min-w-[44rem]">
                <thead>
                  <tr>
                    <th>Person</th>
                    <th>Reports to</th>
                    <th>Overdue</th>
                    <th>Due today</th>
                    <th>Upcoming</th>
                    <th>No date</th>
                    <th>Oldest</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    Array.from({ length: 5 }).map((_, index) => (
                      <tr key={index} className="app-table-skeleton">
                        {Array.from({ length: 8 }).map((__, cell) => (
                          <td key={cell}>
                            <span className="lead-skeleton block h-3.5 w-14 rounded" />
                          </td>
                        ))}
                      </tr>
                    ))
                  ) : rows.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-sm text-[var(--muted)]">
                        Nobody has holding leads.
                      </td>
                    </tr>
                  ) : (
                    rows.map((row) => (
                      <tr key={row.user.userId}>
                        <td>
                          <p className="whitespace-nowrap font-semibold text-[var(--text)]">
                            {row.user.name || '—'}
                            {row.user.isDeleted && <span className="ml-1.5 text-[0.65rem] font-bold text-slate-400">DELETED</span>}
                          </p>
                          <p className="text-xs text-[var(--muted)]">{row.user.roleLabel || roleLabel(row.user.role)}</p>
                        </td>
                        <td className="whitespace-nowrap text-[var(--muted)]">{row.teamLeader?.name || row.manager?.name || '—'}</td>
                        <td className={`tabular-nums font-semibold ${row.overdue ? 'text-red-600' : 'text-[var(--muted)]'}`}>{formatNumber(row.overdue)}</td>
                        <td className="tabular-nums text-amber-600">{formatNumber(row.dueToday)}</td>
                        <td className="tabular-nums">{formatNumber(row.upcoming)}</td>
                        <td className="tabular-nums text-[var(--muted)]">{formatNumber(row.noDate)}</td>
                        <td className="whitespace-nowrap text-[var(--muted)]">{row.oldestOverdueDays ? `${row.oldestOverdueDays} days` : '—'}</td>
                        <td>
                          <button type="button" onClick={() => onFocusUser(row.user.userId)} className="app-table-btn">
                            View leads
                          </button>
                        </td>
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

const OverdueLeads = () => {
  const { role: authRole } = useAuth()
  const [campaignId, setCampaignId] = useState('')
  const [userId, setUserId] = useState('')
  const [bucket, setBucket] = useState('overdue')

  const summary = useReport('/overdue/summary', { campaignId, userId })
  const data = summary.data
  const totals = data?.totals

  const role = normalizeRole(data?.viewer?.role || authRole)
  const isTc = role === 'tc'

  // People in scope for the "person" dropdown (non-TC)
  const people = useReport('/overdue/users', { limit: 200, sortBy: 'name' }, { enabled: !isTc })

  const personOptions = useMemo(
    () => [
      { value: '', label: 'Everyone' },
      ...(people.data?.data || []).map((row) => ({
        value: row.user.userId,
        label: `${row.user.name || 'Unknown'} · ${row.user.roleLabel || roleLabel(row.user.role)}`,
      })),
    ],
    [people.data]
  )

  const focusUser = (id) => {
    setUserId(id)
    setBucket('overdue')
  }

  return (
    <div className="space-y-3">
      <PageHeader
        title="Overdue Leads"
        subtitle={data?.today ? `Holding leads by follow-up date · today ${formatDate(data.today)}` : 'Holding leads by follow-up date'}
        actions={
          <>
            {!isTc && <SelectInput value={userId} onChange={setUserId} options={personOptions} className="w-52" />}
            <CampaignSelect value={campaignId} onChange={setCampaignId} label="" className="w-52" />
            <button
              type="button"
              onClick={summary.reload}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-sm font-semibold text-[var(--text)] shadow-sm hover:bg-[var(--surface-alt)]"
            >
              <RefreshCw size={14} className={summary.loading ? 'animate-spin' : ''} /> Refresh
            </button>
          </>
        }
      />

      {summary.error && !data ? (
        <ErrorState message={summary.error} onRetry={summary.reload} />
      ) : !totals ? (
        <>
          <StatCardsSkeleton count={6} />
          <div className="grid gap-3 lg:grid-cols-2">
            <SkeletonBlock className="h-56" />
            <SkeletonBlock className="h-56" />
          </div>
        </>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-6">
            <StatCard label="Overdue" value={formatNumber(totals.overdue)} icon={AlarmClock} tone="red" hint={totals.oldestOverdueDays ? `oldest ${totals.oldestOverdueDays} days` : 'none late'} onClick={() => setBucket('overdue')} active={bucket === 'overdue'} />
            <StatCard label="Due today" value={formatNumber(totals.dueToday)} icon={CalendarClock} tone="amber" onClick={() => setBucket('dueToday')} active={bucket === 'dueToday'} />
            <StatCard label="Upcoming" value={formatNumber(totals.upcoming)} icon={CalendarDays} tone="blue" hint={totals.nextHoldDate ? `next ${formatDate(totals.nextHoldDate)}` : undefined} onClick={() => setBucket('upcoming')} active={bucket === 'upcoming'} />
            <StatCard label="No hold date" value={formatNumber(totals.noDate)} icon={CalendarX2} tone="slate" onClick={() => setBucket('noDate')} active={bucket === 'noDate'} />
            <StatCard label="Total holding" value={formatNumber(totals.totalHolding)} icon={PauseCircle} tone="orange" onClick={() => setBucket('all')} active={bucket === 'all'} />
            <StatCard label="Overdue rate" value={formatPercent(totals.overdueRate)} icon={Percent} tone="red" hint={`${formatNumber(totals.usersWithOverdue)} people late`} />
          </div>

          {data.unassigned && data.unassigned.totalHolding > 0 && (
            <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
              <UserX size={14} />
              {formatNumber(data.unassigned.totalHolding)} holding leads are unassigned ({formatNumber(data.unassigned.overdue)} overdue).
            </div>
          )}

          <div className="grid gap-3 lg:grid-cols-2">
            <Panel title="How late" subtitle="Overdue leads by days past the hold date">
              {totals.overdue === 0 ? (
                <EmptyState title="Nothing overdue" />
              ) : (
                <div className="h-52">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.aging} margin={{ top: 6, right: 8, left: -20, bottom: 0 }} maxBarSize={48}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                      <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                      <Tooltip formatter={(value) => [formatNumber(value), 'Leads']} />
                      <Bar dataKey="count" radius={[4, 4, 0, 0]}>
                        {data.aging.map((item, index) => (
                          <Cell key={item.key} fill={AGING_COLORS[index] || '#ef4444'} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Panel>

            <Panel title="Next 7 days" subtitle="Follow-ups coming up">
              <div className="h-52">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.next7Days} margin={{ top: 6, right: 8, left: -20, bottom: 0 }} maxBarSize={48}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                    <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip formatter={(value) => [formatNumber(value), 'Follow-ups']} />
                    <Bar dataKey="count" radius={[4, 4, 0, 0]}>
                      {data.next7Days.map((item, index) => (
                        <Cell key={item.date} fill={index === 0 ? '#f59e0b' : '#3b82f6'} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Panel>
          </div>

          {Array.isArray(data.teams) && data.teams.length > 0 && (
            <Panel title={role === 'admin' ? 'By manager team' : 'By team leader'} subtitle="Follow-ups per team">
              <div className="app-table-card">
                <div className="overflow-x-auto">
                  <table className="app-table min-w-[40rem]">
                    <thead>
                      <tr>
                        <th>Team</th>
                        <th>Members</th>
                        <th>Overdue</th>
                        <th>Due today</th>
                        <th>Upcoming</th>
                        <th>No date</th>
                        <th>Total</th>
                        <th>Oldest</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.teams.map((team) => (
                        <tr key={team.leader?.userId || team.label}>
                          <td>
                            <p className="font-semibold text-[var(--text)]">{team.label}</p>
                            {team.leader && <p className="text-xs text-[var(--muted)]">{team.leader.roleLabel || roleLabel(team.leader.role)}</p>}
                          </td>
                          <td className="tabular-nums">{formatNumber(team.members)}</td>
                          <td className={`tabular-nums font-semibold ${team.overdue ? 'text-red-600' : 'text-[var(--muted)]'}`}>{formatNumber(team.overdue)}</td>
                          <td className="tabular-nums text-amber-600">{formatNumber(team.dueToday)}</td>
                          <td className="tabular-nums">{formatNumber(team.upcoming)}</td>
                          <td className="tabular-nums text-[var(--muted)]">{formatNumber(team.noDate)}</td>
                          <td className="tabular-nums">{formatNumber(team.totalHolding)}</td>
                          <td className="whitespace-nowrap text-[var(--muted)]">{team.oldestOverdueDays ? `${team.oldestOverdueDays} days` : '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </Panel>
          )}

          {!isTc && !userId && <OverdueUsers campaignId={campaignId} onFocusUser={focusUser} />}

          <OverdueLeadList role={role} campaignId={campaignId} userId={userId} bucket={bucket} onBucketChange={setBucket} />
        </>
      )}
    </div>
  )
}

export default OverdueLeads
