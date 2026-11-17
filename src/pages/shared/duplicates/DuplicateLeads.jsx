import React, { useEffect, useMemo, useState } from 'react'
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { ArrowRightLeft, ChevronDown, ChevronRight, Copy, Layers, PhoneCall, RefreshCw, Search, Shuffle, Repeat, EyeOff, UserPlus } from 'lucide-react'
import { fetchReport, getReportErrorMessage, useReport } from '../../../hooks/useReport'
import { useAuth } from '../../../hooks/useAuth'
import CampaignSelect from '../../../components/reports/CampaignSelect'
import { PERIOD_OPTIONS, normalizeRole, periodParams } from '../../../components/reports/reportHelpers'
import { ASSIGNABLE_ROLES, AssignLeadsModal, TransferLeadsModal, canTransferLeads } from './DuplicateActionModals'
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
  StatusBadge,
  formatDate,
  formatNumber,
  formatPercent,
} from '../../../components/reports/ReportUI'

// =========================================
// Duplicate leads (GET /api/duplicates/*)
// Same number (last 10 digits) on more than one lead
// =========================================

const TOO_SLOW_HINT = 'Try picking a campaign or a shorter date range.'

const SummaryCards = ({ summary, showHidden }) => (
  <div className={`grid grid-cols-2 gap-2.5 sm:grid-cols-3 ${showHidden ? 'xl:grid-cols-6' : 'xl:grid-cols-5'}`}>
    <StatCard label="Duplicate numbers" value={formatNumber(summary.duplicateNumbers)} icon={Copy} tone="blue" />
    <StatCard label="Total copies" value={formatNumber(summary.totalCopies)} icon={Layers} tone="violet" />
    <StatCard label="Extra copies" value={formatNumber(summary.extraCopies)} icon={Repeat} tone="red" hint="removable if one kept" />
    <StatCard label="Across campaigns" value={formatNumber(summary.inDifferentCampaigns)} icon={Shuffle} tone="amber" />
    <StatCard label="Inside one campaign" value={formatNumber(summary.repeatedInSameCampaign)} icon={Copy} tone="orange" />
    {showHidden && <StatCard label="Outside your team" value={formatNumber(summary.hiddenLeads)} icon={EyeOff} tone="slate" hint="counted, not shown" />}
  </div>
)

// Copies of one number: pick some, then assign them or move them to another campaign
const CopiesTable = ({ leads, actions }) => {
  const [selectedIds, setSelectedIds] = useState([])

  // Forget selections that are gone after a reload
  useEffect(() => {
    setSelectedIds((current) => current.filter((id) => leads.some((lead) => lead.leadId === id)))
  }, [leads])

  const hasActions = actions.canAssign || actions.canTransfer
  const selectedLeads = leads.filter((lead) => selectedIds.includes(lead.leadId))
  const allSelected = leads.length > 0 && selectedIds.length === leads.length

  const toggle = (leadId) =>
    setSelectedIds((current) => (current.includes(leadId) ? current.filter((id) => id !== leadId) : [...current, leadId]))

  const transferButtonClass =
    'inline-flex items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-xs font-semibold text-[var(--text)] transition hover:border-[var(--primary)] hover:text-[var(--primary)]'

  return (
    <div className="space-y-2">
      {hasActions && selectedLeads.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-blue-100 bg-blue-50 px-3 py-2 text-xs">
          <span className="font-semibold text-blue-900">{selectedLeads.length} selected</span>
          {actions.canAssign && (
            <button type="button" onClick={() => actions.onAssign(selectedLeads)} className="app-table-btn">
              <UserPlus size={13} /> Assign selected
            </button>
          )}
          {actions.canTransfer && (
            <button type="button" onClick={() => actions.onTransfer(selectedLeads)} className={transferButtonClass}>
              <ArrowRightLeft size={13} /> Transfer selected
            </button>
          )}
          <button type="button" onClick={() => setSelectedIds([])} className="ml-auto font-semibold text-blue-700 hover:underline">
            Clear
          </button>
        </div>
      )}

      <div className="app-table-card">
        <div className="overflow-x-auto">
          <table className="app-table min-w-[52rem]">
            <thead>
              <tr>
                {hasActions && (
                  <th className="w-0">
                    <input
                      type="checkbox"
                      checked={allSelected}
                      onChange={() => setSelectedIds(allSelected ? [] : leads.map((lead) => lead.leadId))}
                      aria-label="Select all copies"
                      className="h-4 w-4"
                    />
                  </th>
                )}
                <th>Lead</th>
                <th>Number</th>
                <th>Campaign</th>
                <th>Status</th>
                <th>Held by</th>
                <th>Imported</th>
                {hasActions && <th>Action</th>}
              </tr>
            </thead>
            <tbody>
              {leads.length === 0 ? (
                <tr>
                  <td colSpan={hasActions ? 8 : 6} className="py-6 text-center text-sm text-[var(--muted)]">
                    No copies in your team.
                  </td>
                </tr>
              ) : (
                leads.map((lead) => (
                  <tr key={lead.leadId} className={selectedIds.includes(lead.leadId) ? 'bg-blue-50/60' : ''}>
                    {hasActions && (
                      <td className="w-0">
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(lead.leadId)}
                          onChange={() => toggle(lead.leadId)}
                          aria-label={`Select ${lead.name}`}
                          className="h-4 w-4"
                        />
                      </td>
                    )}
                    <td>
                      <p className="font-semibold text-[var(--text)]">
                        {lead.name}
                        {lead.isFirstCopy && <span className="ml-1.5 rounded bg-emerald-50 px-1 text-[0.65rem] font-bold text-emerald-700">FIRST</span>}
                      </p>
                      {lead.city && <p className="text-xs text-[var(--muted)]">{lead.city}</p>}
                    </td>
                    <td className="whitespace-nowrap tabular-nums">
                      {lead.mobile}
                      {lead.alternateNumber && <p className="text-xs text-[var(--muted)]">alt {lead.alternateNumber}</p>}
                      <p className="text-[0.7rem] text-[var(--muted)]">matched on {(lead.matchedOn || []).join(' + ') || '—'}</p>
                    </td>
                    <td className="max-w-[12rem] truncate capitalize">{lead.campaign?.title || '—'}</td>
                    <td>
                      <StatusBadge status={lead.status} />
                    </td>
                    <td className="whitespace-nowrap">{lead.assignedTo?.name || <span className="text-[var(--muted)]">Unassigned</span>}</td>
                    <td className="whitespace-nowrap text-[var(--muted)]">{formatDate(lead.importedAt)}</td>
                    {hasActions && (
                      <td>
                        <div className="flex items-center gap-1.5">
                          {actions.canAssign && (
                            <button type="button" onClick={() => actions.onAssign([lead])} className="app-table-btn">
                              <UserPlus size={13} /> Assign
                            </button>
                          )}
                          {actions.canTransfer && (
                            <button type="button" onClick={() => actions.onTransfer([lead])} className={transferButtonClass}>
                              <ArrowRightLeft size={13} /> Transfer
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}

const CampaignChips = ({ campaigns }) => (
  <div className="flex flex-wrap gap-1">
    {campaigns.map((campaign) => (
      <span key={campaign.campaignId} className="inline-flex items-center gap-1 rounded-full bg-[var(--surface-alt)] px-2 py-0.5 text-[0.7rem] text-[var(--text)]" title={`${campaign.leads} copies (${campaign.hiddenLeads} outside your team)`}>
        <span className="max-w-[9rem] truncate capitalize">{campaign.title || 'Deleted campaign'}</span>
        <span className="font-bold text-[var(--primary)]">×{campaign.leads}</span>
      </span>
    ))}
  </div>
)

// ---------- tab 1: duplicate numbers ----------

const DuplicateNumbers = ({ isAdmin, actions, refreshKey }) => {
  const [type, setType] = useState('all')
  const [matchOn, setMatchOn] = useState('all')
  const [sortBy, setSortBy] = useState('count')
  const [campaignId, setCampaignId] = useState('')
  const [period, setPeriod] = useState('')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [page, setPage] = useState(1)
  const [expanded, setExpanded] = useState(null)

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.replace(/\D/g, '')), 400)
    return () => clearTimeout(timer)
  }, [search])

  const customIncomplete = period === 'custom' && (!fromDate || !toDate)

  const params = {
    type,
    matchOn,
    sortBy,
    campaignId,
    search: debouncedSearch,
    ...periodParams(period, fromDate, toDate),
  }

  const paramsKey = JSON.stringify(params)

  useEffect(() => {
    setPage(1)
    setExpanded(null)
  }, [paramsKey])

  const { data, loading, error, reload } = useReport('/duplicates', { ...params, page, limit: 15 }, { enabled: !customIncomplete })
  const rows = data?.data || []

  // Reload after an assign / transfer
  useEffect(() => {
    if (refreshKey) reload()
  }, [refreshKey, reload])

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-2.5 shadow-sm sm:grid-cols-3 lg:grid-cols-6">
        <label className="flex min-w-0 flex-col gap-0.5">
          <span className="text-[0.7rem] font-semibold uppercase tracking-wide text-[var(--muted)]">Search number</span>
          <div className="relative">
            <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--muted)]" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Digits, without +91"
              className="h-9 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] pl-8 pr-2 text-sm outline-none focus:border-[var(--primary)]"
            />
          </div>
        </label>
        <SelectInput
          label="Where"
          value={type}
          onChange={setType}
          options={[
            { value: 'all', label: 'Anywhere' },
            { value: 'crossCampaign', label: 'Across campaigns' },
            { value: 'sameCampaign', label: 'Inside one campaign' },
          ]}
        />
        <SelectInput
          label="Match on"
          value={matchOn}
          onChange={setMatchOn}
          options={[
            { value: 'all', label: 'Mobile + alternate' },
            { value: 'mobile', label: 'Mobile only' },
          ]}
        />
        <CampaignSelect value={campaignId} onChange={setCampaignId} />
        <SelectInput
          label="Sort"
          value={sortBy}
          onChange={setSortBy}
          options={[
            { value: 'count', label: 'Most copies' },
            { value: 'campaigns', label: 'Most campaigns' },
            { value: 'latest', label: 'Latest import' },
            { value: 'oldest', label: 'Oldest import' },
            { value: 'number', label: 'Number' },
          ]}
        />
        <SelectInput label="Imported" value={period} onChange={setPeriod} options={PERIOD_OPTIONS} />
        {period === 'custom' && (
          <>
            <DateInput label="From" value={fromDate} onChange={setFromDate} max={toDate || undefined} />
            <DateInput label="To" value={toDate} onChange={setToDate} min={fromDate || undefined} />
          </>
        )}
      </div>

      {customIncomplete ? (
        <EmptyState title="Pick both dates" message="Choose a From and To date for the custom range." />
      ) : error ? (
        <ErrorState message={/too long/i.test(error) ? `${error}. ${TOO_SLOW_HINT}` : error} onRetry={reload} />
      ) : !data ? (
        <>
          <StatCardsSkeleton count={5} />
          <SkeletonBlock className="h-64" />
        </>
      ) : (
        <>
          <SummaryCards summary={data.summary} showHidden={!isAdmin} />

          <Panel title="Duplicate numbers" subtitle="Click a row to see every copy" actions={loading && <RefreshCw size={14} className="animate-spin text-[var(--muted)]" />}>
            {rows.length === 0 ? (
              <EmptyState title="No duplicates found" message="No number matches these filters." />
            ) : (
              <div className="space-y-2">
                <div className="app-table-card">
                  <div className="overflow-x-auto">
                    <table className="app-table min-w-[56rem]">
                      <thead>
                        <tr>
                          <th />
                          <th>Number</th>
                          <th>Copies</th>
                          <th>Campaigns</th>
                          <th>Where</th>
                          <th>Status of copies</th>
                          <th>Last import</th>
                        </tr>
                      </thead>
                      <tbody>
                        {rows.map((group) => {
                          const isOpen = expanded === group.number
                          return (
                            <React.Fragment key={group.number}>
                              <tr className="cursor-pointer" onClick={() => setExpanded(isOpen ? null : group.number)}>
                                <td className="w-0">{isOpen ? <ChevronDown size={15} /> : <ChevronRight size={15} />}</td>
                                <td>
                                  <p className="font-semibold tabular-nums text-[var(--text)]">{group.number}</p>
                                  {!group.validNumber && <p className="text-[0.7rem] text-amber-600">short / invalid number</p>}
                                  {group.formats?.length > 1 && <p className="text-[0.7rem] text-[var(--muted)]">{group.formats.length} formats</p>}
                                </td>
                                <td>
                                  <span className="app-table-count">{formatNumber(group.leadCount)}</span>
                                  {group.hiddenLeads > 0 && <p className="text-[0.7rem] text-[var(--muted)]">{group.hiddenLeads} outside team</p>}
                                </td>
                                <td className="min-w-[12rem]">
                                  <CampaignChips campaigns={group.campaigns || []} />
                                </td>
                                <td className="whitespace-nowrap text-xs">
                                  {group.inDifferentCampaigns && <span className="mr-1 rounded bg-amber-50 px-1.5 py-0.5 font-semibold text-amber-700">Cross</span>}
                                  {group.repeatedInSameCampaign && <span className="rounded bg-orange-50 px-1.5 py-0.5 font-semibold text-orange-700">Same</span>}
                                </td>
                                <td className="text-xs text-[var(--muted)]">
                                  {Object.entries(group.byStatus || {})
                                    .filter(([, count]) => count > 0)
                                    .map(([key, count]) => `${key === 'notConnected' ? 'Not conn.' : key[0].toUpperCase() + key.slice(1)} ${count}`)
                                    .join(' · ') || '—'}
                                </td>
                                <td className="whitespace-nowrap text-[var(--muted)]">{formatDate(group.lastImportedAt)}</td>
                              </tr>
                              {isOpen && (
                                <tr>
                                  <td colSpan={7} className="bg-[var(--surface-alt)] px-3 py-3">
                                    <CopiesTable leads={group.leads || []} actions={actions} />
                                    {group.moreLeads > 0 && (
                                      <p className="mt-1.5 text-xs text-[var(--muted)]">
                                        +{group.moreLeads} more copies — check this number in the “Check a number” tab.
                                      </p>
                                    )}
                                  </td>
                                </tr>
                              )}
                            </React.Fragment>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
                <Pager page={data.pagination?.page || page} totalPages={data.pagination?.totalPages} total={data.pagination?.total} onChange={setPage} />
              </div>
            )}
          </Panel>
        </>
      )}
    </div>
  )
}

// ---------- tab 2: campaign overlap ----------

const CampaignOverlap = ({ isAdmin }) => {
  const [matchOn, setMatchOn] = useState('all')
  const { data, loading, error, reload } = useReport('/duplicates/campaigns', { matchOn })

  const chartData = useMemo(() => {
    if (!data?.chart) return []
    const [unique, duplicate] = data.chart.series || []
    return (data.chart.labels || []).map((label, index) => ({
      name: label || 'Deleted campaign',
      Unique: Math.max(unique?.data?.[index] || 0, 0),
      Duplicate: duplicate?.data?.[index] || 0,
    }))
  }, [data])

  const maxShared = useMemo(() => Math.max(1, ...(data?.matrix?.values || []).flat()), [data])

  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <SegmentedTabs
          value={matchOn}
          onChange={setMatchOn}
          tabs={[
            { value: 'all', label: 'Mobile + alternate' },
            { value: 'mobile', label: 'Mobile only' },
          ]}
        />
      </div>

      {error ? (
        <ErrorState message={/too long/i.test(error) ? `${error}. ${TOO_SLOW_HINT}` : error} onRetry={reload} />
      ) : !data ? (
        <>
          <StatCardsSkeleton count={5} />
          <SkeletonBlock className="h-64" />
        </>
      ) : (
        <>
          <SummaryCards summary={data.summary} showHidden={!isAdmin} />

          <div className="grid gap-3 xl:grid-cols-5">
            <Panel title="Unique vs duplicate leads" subtitle="Per campaign" className="xl:col-span-3" actions={loading && <RefreshCw size={14} className="animate-spin text-[var(--muted)]" />}>
              {chartData.length === 0 ? (
                <EmptyState title="No campaigns" />
              ) : (
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData} margin={{ top: 6, right: 8, left: -12, bottom: 0 }} maxBarSize={56}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                      <XAxis dataKey="name" tick={{ fontSize: 11 }} interval={0} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                      <Bar dataKey="Unique" stackId="d" fill="#10b981" />
                      <Bar dataKey="Duplicate" stackId="d" fill="#ef4444" radius={[3, 3, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Panel>

            <Panel title="Shared numbers" subtitle="Campaign pairs with the same numbers" className="xl:col-span-2">
              {(data.pairs || []).length === 0 ? (
                <EmptyState title="No overlap" message="No two campaigns share a number." />
              ) : (
                <ul className="max-h-64 space-y-2 overflow-y-auto pr-1">
                  {data.pairs.map((pair) => (
                    <li key={`${pair.campaignA.campaignId}-${pair.campaignB.campaignId}`} className="rounded-lg border border-[var(--border)] px-2.5 py-2">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="min-w-0 truncate font-semibold capitalize">
                          {pair.campaignA.title || 'Deleted'} ↔ {pair.campaignB.title || 'Deleted'}
                        </span>
                        <span className="app-table-count shrink-0">{formatNumber(pair.sharedNumbers)}</span>
                      </div>
                      <p className="mt-0.5 text-[0.7rem] text-[var(--muted)]">
                        {formatNumber(pair.leadsInA)} leads in first · {formatNumber(pair.leadsInB)} in second
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          </div>

          <Panel title="By campaign" subtitle="Duplicate share of each campaign">
            <div className="app-table-card">
              <div className="overflow-x-auto">
                <table className="app-table min-w-[48rem]">
                  <thead>
                    <tr>
                      <th>Campaign</th>
                      <th>Leads</th>
                      <th>Unique</th>
                      <th>Duplicate</th>
                      <th>Cross</th>
                      <th>Same</th>
                      <th>Numbers</th>
                      <th>Duplicate rate</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(data.byCampaign || []).map((row) => (
                      <tr key={row.campaignId}>
                        <td>
                          <span className="font-semibold capitalize text-[var(--text)]">{row.title || 'Deleted campaign'}</span>
                          {row.isActive === false && <span className="ml-1.5 text-[0.65rem] font-bold text-slate-400">INACTIVE</span>}
                        </td>
                        <td className="tabular-nums">{formatNumber(row.totalLeads)}</td>
                        <td className="tabular-nums text-emerald-600">{formatNumber(Math.max(row.uniqueLeads, 0))}</td>
                        <td className="tabular-nums text-red-600">{formatNumber(row.duplicateLeads)}</td>
                        <td className="tabular-nums">{formatNumber(row.crossCampaignLeads)}</td>
                        <td className="tabular-nums">{formatNumber(row.sameCampaignLeads)}</td>
                        <td className="tabular-nums">{formatNumber(row.duplicateNumbers)}</td>
                        <td>
                          <div className="flex items-center gap-2">
                            <div className="h-1.5 w-16 overflow-hidden rounded-full bg-[var(--surface-alt)]">
                              <div className="h-full rounded-full bg-red-500" style={{ width: `${Math.min(row.duplicateRate || 0, 100)}%` }} />
                            </div>
                            <span className="tabular-nums">{formatPercent(row.duplicateRate)}</span>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </Panel>

          {data.matrix?.campaigns?.length > 1 && (
            <Panel title="Overlap matrix" subtitle={`Shared numbers between campaigns (diagonal = repeats inside a campaign)${data.matrix.truncated ? ' · first 25 campaigns' : ''}`}>
              <div className="overflow-x-auto">
                <table className="border-collapse text-xs">
                  <thead>
                    <tr>
                      <th className="p-1" />
                      {data.matrix.campaigns.map((campaign) => (
                        <th key={campaign.campaignId} className="max-w-[6rem] truncate p-1 text-left font-semibold capitalize text-[var(--muted)]" title={campaign.title}>
                          {campaign.title || 'Deleted'}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {data.matrix.campaigns.map((campaign, rowIndex) => (
                      <tr key={campaign.campaignId}>
                        <th className="max-w-[9rem] truncate p-1 text-left font-semibold capitalize text-[var(--muted)]" title={campaign.title}>
                          {campaign.title || 'Deleted'}
                        </th>
                        {data.matrix.values[rowIndex].map((value, columnIndex) => (
                          <td
                            key={columnIndex}
                            className="h-8 min-w-[3rem] border border-white text-center font-semibold tabular-nums"
                            style={{
                              background: value ? `rgba(239, 68, 68, ${0.12 + (value / maxShared) * 0.75})` : '#f8fafc',
                              color: value / maxShared > 0.5 ? '#fff' : '#0f1724',
                            }}
                            title={`${data.matrix.campaigns[rowIndex].title} × ${data.matrix.campaigns[columnIndex].title}: ${value}`}
                          >
                            {value || ''}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Panel>
          )}
        </>
      )}
    </div>
  )
}

// ---------- tab 3: check one number ----------

const NumberChecker = ({ actions, refreshKey }) => {
  const [input, setInput] = useState('')
  const [checkedDigits, setCheckedDigits] = useState('')
  const [result, setResult] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const digits = input.replace(/\D/g, '')

  const runCheck = async (value) => {
    setLoading(true)
    setError('')

    try {
      setResult(await fetchReport(`/duplicates/number/${encodeURIComponent(value)}`, { limit: 200 }))
      setCheckedDigits(value)
    } catch (err) {
      setResult(null)
      setError(getReportErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }

  const check = (event) => {
    event.preventDefault()

    if (digits.length < 4 || digits.length > 15) {
      setError('Enter 4 to 15 digits')
      return
    }

    runCheck(digits)
  }

  // Check the same number again after an assign / transfer
  useEffect(() => {
    if (refreshKey && checkedDigits) runCheck(checkedDigits)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshKey])

  return (
    <div className="space-y-3">
      <Panel title="Check a number" subtitle="See every lead with this number, in any campaign">
        <form onSubmit={check} className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <PhoneCall size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted)]" />
            <input
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder="Mobile number, e.g. 98765 43210"
              className="h-10 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] pl-9 pr-3 text-sm outline-none focus:border-[var(--primary)]"
            />
          </div>
          <button type="submit" disabled={loading} className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-[var(--primary)] px-5 text-sm font-semibold text-white hover:bg-[var(--primary-hover)] disabled:opacity-60">
            <Search size={15} /> {loading ? 'Checking...' : 'Check'}
          </button>
        </form>
        {error && <p className="mt-2 text-xs font-medium text-red-600">{error}</p>}
      </Panel>

      {result && (
        <>
          <div
            className={`rounded-xl border px-4 py-3 ${
              result.isDuplicate ? 'border-red-200 bg-red-50 text-red-800' : result.leadCount === 1 ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-slate-200 bg-slate-50 text-slate-700'
            }`}
          >
            <p className="text-sm font-semibold">
              {result.number} — {result.message}
            </p>
            <p className="mt-0.5 text-xs">
              {formatNumber(result.leadCount)} copies in {formatNumber(result.campaignCount)} campaigns
              {result.hiddenLeads > 0 ? ` · ${formatNumber(result.hiddenLeads)} outside your team` : ''}
              {result.formats?.length ? ` · stored as ${result.formats.join(', ')}` : ''}
            </p>
          </div>

          {(result.campaigns || []).length > 0 && <CampaignChips campaigns={result.campaigns} />}

          {result.leadCount > 0 && <CopiesTable leads={result.data || []} actions={actions} />}
        </>
      )}
    </div>
  )
}

// ---------- page ----------

const DuplicateLeads = () => {
  const { role: authRole } = useAuth()
  const role = normalizeRole(authRole)
  const isAdmin = role === 'admin'
  const [tab, setTab] = useState('numbers')
  const [action, setAction] = useState(null) // { type: 'assign' | 'transfer', leads }
  const [refreshKey, setRefreshKey] = useState(0)

  const actions = {
    canAssign: Boolean(ASSIGNABLE_ROLES[role]),
    canTransfer: canTransferLeads(role),
    onAssign: (leads) => setAction({ type: 'assign', leads }),
    onTransfer: (leads) => setAction({ type: 'transfer', leads }),
  }

  const closeAction = () => setAction(null)

  const finishAction = () => {
    setAction(null)
    setRefreshKey((key) => key + 1)
  }

  return (
    <div className="space-y-3">
      <PageHeader
        title="Duplicate Leads"
        subtitle="Same mobile number on more than one lead (matched on last 10 digits)"
        actions={
          <SegmentedTabs
            value={tab}
            onChange={setTab}
            tabs={[
              { value: 'numbers', label: 'Duplicate numbers' },
              { value: 'campaigns', label: 'Campaign overlap' },
              { value: 'check', label: 'Check a number' },
            ]}
          />
        }
      />

      {tab === 'numbers' && <DuplicateNumbers isAdmin={isAdmin} actions={actions} refreshKey={refreshKey} />}
      {tab === 'campaigns' && <CampaignOverlap isAdmin={isAdmin} />}
      {tab === 'check' && <NumberChecker actions={actions} refreshKey={refreshKey} />}

      <AssignLeadsModal
        open={action?.type === 'assign'}
        leads={action?.leads || []}
        role={role}
        onClose={closeAction}
        onDone={finishAction}
      />
      <TransferLeadsModal
        open={action?.type === 'transfer'}
        leads={action?.leads || []}
        onClose={closeAction}
        onDone={finishAction}
      />
    </div>
  )
}

export default DuplicateLeads
