// =========================================
// Lead statuses - one name and one colour each, on every page
// (sidebar, lead tables, badges, dashboard, reports, charts).
//
// value -> what the API stores ("Reject")
// label -> what people see    ("Rejected")
// key   -> camelCase key used by the report APIs ("notConnected")
//
// The six colours stay apart for colour-blind readers too
// (checked pair by pair), but always show the name next to
// the colour - never colour alone.
// =========================================

export const LEAD_STATUSES = [
  { value: 'New', key: 'new', label: 'New', color: '#1e40af', badge: 'bg-blue-50 text-blue-800' },
  { value: 'Pending', key: 'pending', label: 'Pending', color: '#facc15', badge: 'bg-amber-50 text-amber-800' },
  { value: 'Complete', key: 'complete', label: 'Complete', color: '#10b981', badge: 'bg-emerald-50 text-emerald-700' },
  { value: 'Reject', key: 'reject', label: 'Rejected', color: '#b91c1c', badge: 'bg-red-50 text-red-700' },
  { value: 'Holding', key: 'holding', label: 'Holding', color: '#f97316', badge: 'bg-orange-50 text-orange-700' },
  { value: 'Not Connected', key: 'notConnected', label: 'Not Connected', color: '#64748b', badge: 'bg-slate-100 text-slate-700' },
]

const normalize = (status) =>
  String(status || '')
    .toLowerCase()
    .replace(/[\s_-]+/g, '')

// Every spelling used by the API, routes and older screens
const BY_NAME = new Map()

LEAD_STATUSES.forEach((status) => {
  ;[status.value, status.key, status.label].forEach((name) => BY_NAME.set(normalize(name), status))
})

BY_NAME.set('completed', BY_NAME.get('complete'))
BY_NAME.set('connected', BY_NAME.get('complete'))
BY_NAME.set('hold', BY_NAME.get('holding'))

// "Reject" / "reject" / "rejected" -> the Rejected entry
export const findStatus = (status) => BY_NAME.get(normalize(status)) || null

export const statusLabel = (status) => findStatus(status)?.label || status || '—'

export const statusColor = (status) => findStatus(status)?.color || '#94a3b8'

export const statusBadgeClass = (status) => findStatus(status)?.badge || 'bg-slate-100 text-slate-700'

// { value, key, label, color } for a status, by any of its names
export const STATUS = Object.fromEntries(LEAD_STATUSES.map((status) => [status.key, status]))
