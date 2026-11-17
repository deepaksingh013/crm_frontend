import React, { useEffect, useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import { AlertTriangle, ArrowRightLeft, Check, Search, UserPlus } from 'lucide-react'
import Modal from '../../../components/modal/Modal'
import { getReportErrorMessage, postReport, useReport } from '../../../hooks/useReport'
import { formatNumber, roleLabel } from '../../../components/reports/ReportUI'

// =========================================
// Assign / transfer actions for duplicate lead copies
//   assign   -> POST /api/leads/assign { leadIds, assignedTo }
//   transfer -> POST /api/campaigns/:sourceId/leads/transfer { targetCampaignId, leadIds }
// =========================================

// Who each role may hand leads to (same rule as the backend)
export const ASSIGNABLE_ROLES = {
  admin: ['manager', 'tl', 'tc'],
  manager: ['tl', 'tc'],
  tl: ['tc'],
}

// The transfer API only allows admin
export const canTransferLeads = (role) => role === 'admin'

const SelectedLeadsNote = ({ leads }) => (
  <div className="rounded-lg border border-blue-100 bg-blue-50 px-3 py-2 text-xs text-blue-900">
    <p className="font-semibold">
      {formatNumber(leads.length)} {leads.length === 1 ? 'lead' : 'leads'} selected
    </p>
    <p className="mt-0.5 truncate text-blue-800">
      {leads
        .slice(0, 4)
        .map((lead) => `${lead.name} (${lead.campaign?.title || 'no campaign'})`)
        .join(', ')}
      {leads.length > 4 ? ` +${leads.length - 4} more` : ''}
    </p>
  </div>
)

// ---------- assign ----------

export const AssignLeadsModal = ({ open, leads, role, onClose, onDone }) => {
  const [search, setSearch] = useState('')
  const [userId, setUserId] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (open) {
      setSearch('')
      setUserId('')
    }
  }, [open])

  // Scope-aware people list (viewer + their team)
  const { data, loading, error } = useReport('/performance/filters', {}, { enabled: open })

  const users = useMemo(() => {
    const allowedRoles = ASSIGNABLE_ROLES[role] || []
    const text = search.trim().toLowerCase()
    return (data?.options?.users || [])
      .filter((user) => !user.isSelf && user.isActive && allowedRoles.includes(user.role))
      .filter((user) => !text || `${user.name} ${user.email} ${roleLabel(user.role)}`.toLowerCase().includes(text))
  }, [data, search, role])

  const submit = async () => {
    if (!userId) {
      toast.error('Choose who to assign to.')
      return
    }

    setSaving(true)

    try {
      const response = await postReport('/leads/assign', {
        leadIds: leads.map((lead) => lead.leadId),
        assignedTo: userId,
      })

      toast.success(response?.message || 'Leads assigned successfully')
      onDone()
    } catch (err) {
      toast.error(getReportErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal open={open} title="Assign leads" size="md" onClose={onClose} isLoading={saving}>
      <div className="space-y-3">
        <SelectedLeadsNote leads={leads} />

        <div className="relative">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted)]" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search by name, email or role"
            className="h-9 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] pl-9 pr-3 text-sm text-[var(--text)] outline-none focus:border-[var(--primary)]"
          />
        </div>

        <div className="max-h-64 space-y-1.5 overflow-y-auto pr-1">
          {loading ? (
            <p className="py-6 text-center text-sm text-[var(--muted)]">Loading people...</p>
          ) : error ? (
            <p className="py-6 text-center text-sm text-red-600">{error}</p>
          ) : users.length === 0 ? (
            <p className="py-6 text-center text-sm text-[var(--muted)]">No one in your team you can assign to.</p>
          ) : (
            users.map((user) => {
              const selected = userId === user.userId
              return (
                <button
                  key={user.userId}
                  type="button"
                  onClick={() => setUserId(user.userId)}
                  className={`flex w-full items-center justify-between gap-3 rounded-lg border px-3 py-2 text-left transition ${
                    selected ? 'border-[var(--primary)] bg-blue-50' : 'border-[var(--border)] hover:bg-[var(--surface-alt)]'
                  }`}
                >
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold text-[var(--text)]">{user.name}</span>
                    <span className="block truncate text-xs text-[var(--muted)]">{user.email}</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-2">
                    <span className="rounded-full bg-[var(--surface-alt)] px-2 py-0.5 text-xs font-medium text-[var(--muted)]">{roleLabel(user.role)}</span>
                    {selected && <Check size={16} className="text-[var(--primary)]" />}
                  </span>
                </button>
              )
            })
          )}
        </div>

        <div className="flex justify-end gap-2 border-t border-[var(--border)] pt-3">
          <button type="button" onClick={onClose} disabled={saving} className="h-9 rounded-lg border border-[var(--border)] px-4 text-sm font-semibold text-[var(--text)] hover:bg-[var(--surface-alt)] disabled:opacity-50">
            Cancel
          </button>
          <button
            type="button"
            onClick={submit}
            disabled={saving || !userId}
            className="inline-flex h-9 items-center gap-2 rounded-lg bg-[var(--primary)] px-4 text-sm font-semibold text-white hover:bg-[var(--primary-hover)] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <UserPlus size={15} /> {saving ? 'Assigning...' : 'Assign'}
          </button>
        </div>
      </div>
    </Modal>
  )
}

// ---------- transfer to another campaign ----------

export const TransferLeadsModal = ({ open, leads, onClose, onDone }) => {
  const [targetCampaignId, setTargetCampaignId] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (open) setTargetCampaignId('')
  }, [open])

  const { data, loading } = useReport('/campaigns', {}, { enabled: open })

  const campaigns = useMemo(
    () => (Array.isArray(data?.campaigns) ? data.campaigns : []).filter((campaign) => campaign.isActive !== false),
    [data]
  )

  // The transfer API works per source campaign
  const groups = useMemo(() => {
    const bySource = new Map()
    leads.forEach((lead) => {
      const sourceId = lead.campaign?.campaignId
      if (!sourceId) return
      if (!bySource.has(sourceId)) bySource.set(sourceId, [])
      bySource.get(sourceId).push(lead.leadId)
    })
    return [...bySource.entries()]
  }, [leads])

  const alreadyThere = targetCampaignId
    ? leads.filter((lead) => lead.campaign?.campaignId === targetCampaignId).length
    : 0

  const submit = async () => {
    if (!targetCampaignId) {
      toast.error('Choose a destination campaign.')
      return
    }

    const toMove = groups.filter(([sourceId]) => sourceId !== targetCampaignId)

    if (toMove.length === 0) {
      toast.error('The selected leads are already in this campaign.')
      return
    }

    setSaving(true)

    let moved = 0
    const failures = []

    for (const [sourceId, leadIds] of toMove) {
      try {
        const response = await postReport(`/campaigns/${sourceId}/leads/transfer`, { targetCampaignId, leadIds })
        moved += Number(response?.data?.movedCount) || 0
      } catch (err) {
        failures.push(getReportErrorMessage(err))
      }
    }

    setSaving(false)

    if (moved > 0) {
      toast.success(`${moved} ${moved === 1 ? 'lead' : 'leads'} transferred.`)
      onDone()
    }

    if (failures.length) {
      toast.error(failures[0])
    }
  }

  return (
    <Modal open={open} title="Transfer to another campaign" size="md" onClose={onClose} isLoading={saving}>
      <div className="space-y-3">
        <SelectedLeadsNote leads={leads} />

        <label className="block">
          <span className="mb-1.5 block text-sm font-semibold text-[var(--text)]">Destination campaign</span>
          <select
            value={targetCampaignId}
            onChange={(event) => setTargetCampaignId(event.target.value)}
            disabled={loading || saving}
            className="h-9 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--text)] outline-none focus:border-[var(--primary)] disabled:opacity-60"
          >
            <option value="">{loading ? 'Loading campaigns...' : 'Choose a campaign'}</option>
            {campaigns.map((campaign) => (
              <option key={campaign._id} value={campaign._id}>
                {campaign.title}
              </option>
            ))}
          </select>
        </label>

        {alreadyThere > 0 && (
          <p className="text-xs text-[var(--muted)]">
            {alreadyThere} of the selected {alreadyThere === 1 ? 'lead is' : 'leads are'} already in this campaign and will stay as they are.
          </p>
        )}

        <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
          <AlertTriangle size={14} className="mt-0.5 shrink-0" />
          If this number already exists in the destination campaign, it will still be a duplicate there (inside one campaign).
        </div>

        <div className="flex justify-end gap-2 border-t border-[var(--border)] pt-3">
          <button type="button" onClick={onClose} disabled={saving} className="h-9 rounded-lg border border-[var(--border)] px-4 text-sm font-semibold text-[var(--text)] hover:bg-[var(--surface-alt)] disabled:opacity-50">
            Cancel
          </button>
          <button
            type="button"
            onClick={submit}
            disabled={saving || !targetCampaignId}
            className="inline-flex h-9 items-center gap-2 rounded-lg bg-[var(--primary)] px-4 text-sm font-semibold text-white hover:bg-[var(--primary-hover)] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <ArrowRightLeft size={15} /> {saving ? 'Transferring...' : 'Transfer'}
          </button>
        </div>
      </div>
    </Modal>
  )
}
