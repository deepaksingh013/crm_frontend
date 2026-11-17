// Small helpers shared by the report pages

export const normalizeRole = (role) => {
  const value = String(role || '').toLowerCase().trim()

  if (['tc', 'telecaller', 'tele caller', 'tele-caller', 'agent'].includes(value)) return 'tc'
  if (['tl', 'teamleader', 'team leader', 'team-leader'].includes(value)) return 'tl'

  return value
}

// Date presets accepted by /api/performance and /api/duplicates
// ('' = all time, 'custom' = send from / to instead of period)
export const PERIOD_OPTIONS = [
  { value: '', label: 'All time' },
  { value: 'today', label: 'Today' },
  { value: 'yesterday', label: 'Yesterday' },
  { value: 'last7days', label: 'Last 7 days' },
  { value: 'last30days', label: 'Last 30 days' },
  { value: 'thisMonth', label: 'This month' },
  { value: 'lastMonth', label: 'Last month' },
  { value: 'thisYear', label: 'This year' },
  { value: 'custom', label: 'Custom range' },
]

// { period, fromDate, toDate } from the filter bar -> API params
export const periodParams = (period, fromDate, toDate) =>
  period === 'custom' ? { from: fromDate, to: toDate } : { period }

// Sales management status segment for each lead status (telecaller pages)
const SALES_STATUS_BY_LEAD_STATUS = {
  Pending: 'pending',
  New: 'pending',
  Holding: 'hold',
  'Not Connected': 'notConnected',
  Complete: 'complete',
  Reject: 'rejected',
}

// Where a lead row should open:
// telecaller -> their sales management tab, everyone else -> campaign leads table
export const leadLink = (role, campaignId, status) => {
  if (!campaignId) return null

  if (normalizeRole(role) === 'tc') {
    const salesStatus = SALES_STATUS_BY_LEAD_STATUS[status] || 'pending'
    return `/sales-management/${encodeURIComponent(campaignId)}/${salesStatus}`
  }

  return `/leads/${campaignId}`
}
