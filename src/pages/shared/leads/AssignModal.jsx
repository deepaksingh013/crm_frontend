import React, { useEffect, useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import Cookies from 'js-cookie'
import { Check, Search, X } from 'lucide-react'
import { useAuth } from '../../../hooks/useAuth'

const API_BASE_URL = process.env.REACT_APP_API_URL

const getUserRole = (user) =>
  String(
    user?.role ||
    user?.userRole ||
    user?.user?.role ||
    user?.user?.userRole ||
    ''
  )
    .toLowerCase()
    .trim()

// Leads can be assigned to every user except admins (telecallers, team leaders, managers)
const isAssignableUser = (user) => getUserRole(user) !== 'admin'

const ROLE_LABELS = {
  tc: 'Tele Caller',
  telecaller: 'Tele Caller',
  'tele caller': 'Tele Caller',
  'tele-caller': 'Tele Caller',
  tl: 'Team Leader',
  teamleader: 'Team Leader',
  'team leader': 'Team Leader',
  'team-leader': 'Team Leader',
  team_leader: 'Team Leader',
  manager: 'Manager',
}

const getRoleLabel = (user) => {
  const role = getUserRole(user)
  return ROLE_LABELS[role] || role
}

const normalizeRole = (role) => {
  const normalized = String(role || '').toLowerCase().trim()

  if (['tl', 'teamleader', 'team leader', 'team-leader', 'team_leader'].includes(normalized)) {
    return 'tl'
  }

  if (['tc', 'telecaller', 'tele caller', 'tele-caller'].includes(normalized)) {
    return 'tc'
  }

  return normalized
}

const getUserName = (user, fallback = '') =>
  user?.name ||
  user?.fullName ||
  user?.username ||
  user?.email ||
  fallback

// Tailwind 3 can't add /opacity to a var() colour, so primary tints use color-mix
const PRIMARY_TINT = '[background:color-mix(in_srgb,var(--primary)_10%,transparent)]'

const inputClass =
  'w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-sm text-[var(--text)] placeholder:text-[var(--muted)] focus:border-[var(--primary)] focus:outline-none focus:ring-2 focus:[--tw-ring-color:color-mix(in_srgb,var(--primary)_18%,transparent)] disabled:opacity-50'

const AssignModal = ({
  open,
  onClose,
  leadsCount = 0,
  tcOptions = [],
  onAssign,
  isAssigning = false,
  selectedLeadIds = [],
}) => {
  const { role: authRole } = useAuth()
  const currentRole = normalizeRole(authRole)
  const roleOptions = useMemo(() => (
    currentRole === 'admin'
      ? [
        { label: 'Manager', value: 'manager' },
        { label: 'Team Leader', value: 'tl' },
        { label: 'Tele Caller', value: 'tc' },
      ]
      : currentRole === 'manager'
        ? [
          { label: 'Team Leader', value: 'tl' },
          { label: 'Tele Caller', value: 'tc' },
        ]
        : []
  ), [currentRole])
  const [assignCount, setAssignCount] = useState(1)
  const [selectedTcId, setSelectedTcId] = useState('')
  const [selectedRole, setSelectedRole] = useState('')
  const [searchTc, setSearchTc] = useState('')
  const [localError, setLocalError] = useState(null)

  const [users, setUsers] = useState([])
  const [usersLoading, setUsersLoading] = useState(false)
  const [usersError, setUsersError] = useState(null)

  // Fetch assignable users (telecallers, team leaders, managers)
  useEffect(() => {
    let mounted = true

    const fetchUsers = async () => {
      setUsersLoading(true)
      setUsersError(null)

      const token = Cookies.get('token')

      if (!token) {
        if (mounted) {
          setUsersError('Auth token not found')
          setUsersLoading(false)
        }
        return
      }

      try {
        const res = await fetch(`${API_BASE_URL}/users`, {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
        })

        const text = await res.text()

        if (!res.ok) {
          let msg = `Failed to fetch users (${res.status})`

          try {
            const data = JSON.parse(text)
            msg = data?.message || data?.error || msg
          } catch {}

          throw new Error(msg)
        }

        let data = []

        try {
          data = text ? JSON.parse(text) : []
        } catch (error) {
          console.error('PARSE USERS ERROR:', error)
          throw new Error('Invalid users response')
        }

        if (!mounted) return

        let list = []

        if (Array.isArray(data)) {
          list = data
        } else if (Array.isArray(data?.users)) {
          list = data.users
        } else if (Array.isArray(data?.data)) {
          list = data.data
        } else if (Array.isArray(data?.data?.users)) {
          list = data.data.users
        }

        const assignableUsers = list.filter(isAssignableUser)

        setUsers(assignableUsers)
      } catch (err) {
        console.error('FETCH USERS ERROR:', err)

        if (mounted) {
          setUsersError(err?.message || 'Failed to load users')
          setUsers([])
        }
      } finally {
        if (mounted) {
          setUsersLoading(false)
        }
      }
    }

    if (open) {
      setSelectedTcId('')
      setSearchTc('')
      setLocalError(null)
      setAssignCount(1)
      setSelectedRole(currentRole === 'tl' ? 'tc' : '')

      fetchUsers()
    }

    return () => {
      mounted = false
    }
  }, [open, currentRole])

  // Search/filter user list (by name, email or role)
  const filteredUsers = useMemo(() => {
    const search = searchTc.trim().toLowerCase()
    const targetRole = roleOptions.length > 0
      ? selectedRole
      : currentRole === 'tl'
        ? 'tc'
        : ''

    return users.filter((u) => {
      if (targetRole && normalizeRole(getUserRole(u)) !== targetRole) {
        return false
      }

      if (!search) return true

      const name = String(getUserName(u)).toLowerCase()
      const email = String(u?.email || '').toLowerCase()
      const role = getRoleLabel(u).toLowerCase()

      return name.includes(search) || email.includes(search) || role.includes(search)
    })
  }, [users, searchTc, selectedRole, roleOptions, currentRole])

  // Close on Escape
  useEffect(() => {
    if (!open) return undefined

    const handleKey = (event) => {
      if (event.key === 'Escape' && !isAssigning) onClose()
    }

    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [open, isAssigning, onClose])

  const handleRoleChange = (event) => {
    setSelectedRole(event.target.value)
    setSelectedTcId('')
    setSearchTc('')
    setLocalError(null)
  }

  const handleTcClick = (tcId) => {
    setSelectedTcId(tcId)
    setLocalError(null)
  }

  const hasSelectedLeads =
    Array.isArray(selectedLeadIds) && selectedLeadIds.length > 0

  const handleSubmit = async () => {
    setLocalError(null)

    if (typeof onAssign !== 'function') {
      setLocalError('Assign handler not provided')
      return
    }

    try {
      const count = hasSelectedLeads
        ? selectedLeadIds.length
        : Number(assignCount)

      const leadIds = hasSelectedLeads ? selectedLeadIds : []

      const ok = await onAssign(
        count,
        selectedTcId,
        leadIds
      )

      if (ok) {
        onClose()
      }
    } catch (err) {
      console.error('Assign modal error:', err)

      const message =
        err?.response?.data?.message ||
        err?.data?.message ||
        err?.message ||
        'Failed to assign leads'

      setLocalError(message)
      toast.error(message)
    }
  }

  if (!open) {
    return null
  }

  const selectedUser = users.find(
    (u) => (u?._id || u?.id) === selectedTcId
  )

  const selectedTcName = getUserName(
    selectedUser,
    tcOptions.find((t) => t.id === selectedTcId)?.name || selectedTcId
  )

  const showRoleSelect = roleOptions.length > 0
  const roleIsFiltered = showRoleSelect ? Boolean(selectedRole) : currentRole === 'tl'
  const needsRole = showRoleSelect && !selectedRole
  const leadsToAssign = hasSelectedLeads ? selectedLeadIds.length : Number(assignCount) || 0
  const canSubmit = !isAssigning && Boolean(selectedTcId) && leadsToAssign > 0

  const emptyBox = (message) => (
    <div className="rounded-xl border border-dashed border-[var(--border)] p-6 text-center text-sm text-[var(--muted)]">
      {message}
    </div>
  )

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Overlay */}
      <div
        className="fixed inset-0 bg-black/40"
        onClick={() => !isAssigning && onClose()}
      />

      {/* Modal */}
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="assign-modal-title"
        className="relative z-10 flex max-h-[calc(100vh-2rem)] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-[var(--surface)] shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[var(--border)] px-6 py-3">
          <div>
            <h2 id="assign-modal-title" className="text-lg font-semibold text-[var(--text)]">
              Assign Leads
            </h2>
            <p className="mt-0.5 text-sm text-[var(--muted)]">
              {hasSelectedLeads
                ? `${selectedLeadIds.length} selected lead${selectedLeadIds.length === 1 ? '' : 's'} will be assigned`
                : 'Choose how many leads to assign and who gets them'}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isAssigning}
            aria-label="Close"
            className="rounded-full p-1.5 text-[var(--muted)] transition hover:bg-[var(--surface-alt)] hover:text-[var(--text)] disabled:opacity-50"
          >
            <X size={18} />
          </button>
        </div>

        {/* Body: only the user list shrinks/scrolls, so rows never get cut by the footer */}
        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-6 py-3">
          <div className={`grid shrink-0 gap-3 ${showRoleSelect ? 'sm:grid-cols-2' : ''}`}>
            {/* Number of leads / selected leads */}
            {hasSelectedLeads ? (
              <div className="flex items-center rounded-xl border [border-color:color-mix(in_srgb,var(--primary)_30%,transparent)] [background:color-mix(in_srgb,var(--primary)_5%,transparent)] px-3.5 py-2.5 text-sm text-[var(--text)] sm:self-end">
                Assigning {selectedLeadIds.length} selected lead{selectedLeadIds.length === 1 ? '' : 's'}
              </div>
            ) : (
              <div>
                <label htmlFor="assign-count" className="mb-1.5 block text-sm font-medium text-[var(--muted)]">
                  Number of leads
                </label>
                <input
                  id="assign-count"
                  type="number"
                  min={1}
                  value={assignCount}
                  onChange={(e) => {
                    setAssignCount(e.target.value)
                    setLocalError(null)
                  }}
                  disabled={isAssigning}
                  className={inputClass}
                  placeholder="Enter number of leads"
                />
              </div>
            )}

            {/* Role */}
            {showRoleSelect && (
              <div>
                <label htmlFor="assign-role" className="mb-1.5 block text-sm font-medium text-[var(--muted)]">
                  Assign to
                </label>
                <select
                  id="assign-role"
                  value={selectedRole}
                  onChange={handleRoleChange}
                  disabled={isAssigning || usersLoading}
                  className={inputClass}
                >
                  <option value="">Select role</option>
                  {roleOptions.map(({ label, value }) => (
                    <option key={value} value={value}>{label}</option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Users */}
          <div className="flex min-h-0 flex-col">
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-sm font-medium text-[var(--muted)]">
                {showRoleSelect ? 'Select user' : 'Assign to'}
              </span>
              {!needsRole && !usersLoading && !usersError && (
                <span className="text-xs text-[var(--muted)]">
                  {filteredUsers.length} user{filteredUsers.length === 1 ? '' : 's'}
                  {searchTc.trim() ? ' found' : ''}
                </span>
              )}
            </div>

            {needsRole ? (
              emptyBox('Select a role to view available users.')
            ) : (
              <>
                {/* Search Input */}
                <div className="relative mb-2">
                  <Search
                    size={16}
                    className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--muted)]"
                  />
                  <input
                    type="text"
                    value={searchTc}
                    onChange={(e) => {
                      setSearchTc(e.target.value)
                      setLocalError(null)
                    }}
                    disabled={isAssigning || usersLoading}
                    placeholder="Search by name, email or role..."
                    className={`${inputClass} pl-10`}
                  />
                </div>

                {usersLoading ? (
                  emptyBox('Loading users...')
                ) : usersError ? (
                  <div className="rounded-xl border border-red-300 bg-red-50 p-3 text-sm text-red-500">
                    {usersError}
                  </div>
                ) : filteredUsers.length > 0 ? (
                  // Two columns, height = exactly 5 rows (10 users, no half row); shrinks on short screens
                  <div className="grid max-h-[calc(19rem+12px)] min-h-[4rem] grid-cols-1 gap-2 overflow-y-auto rounded-xl border border-[var(--border)] bg-[var(--surface-alt)] p-1.5 sm:grid-cols-2">
                    {filteredUsers.map((u) => {
                      const tcId = u?._id || u?.id
                      const tcName = getUserName(u, tcId)
                      const isSelected = selectedTcId === tcId

                      return (
                        <button
                          key={tcId}
                          type="button"
                          disabled={isAssigning}
                          onClick={() => handleTcClick(tcId)}
                          aria-pressed={isSelected}
                          title={u?.email || tcName}
                          className={`flex w-full items-center gap-3 rounded-xl border px-3 py-2 text-left transition disabled:cursor-not-allowed disabled:opacity-50 ${
                            isSelected
                              ? `border-[var(--primary)] ${PRIMARY_TINT} ring-1 ring-[var(--primary)]`
                              : 'border-[var(--border)] bg-[var(--surface)] hover:[border-color:color-mix(in_srgb,var(--primary)_40%,transparent)]'
                          }`}
                        >
                          <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${PRIMARY_TINT} text-sm font-semibold uppercase text-[var(--primary)]`}>
                            {String(tcName).charAt(0)}
                          </span>

                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-medium leading-5 text-[var(--text)]">
                              {tcName}
                            </span>
                            {u?.email && u?.name && (
                              <span className="block truncate text-xs leading-4 text-[var(--muted)]">
                                {u.email}
                              </span>
                            )}
                          </span>

                          {isSelected ? (
                            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--primary)] text-white">
                              <Check size={13} strokeWidth={3} />
                            </span>
                          ) : (
                            !roleIsFiltered && getRoleLabel(u) && (
                              <span className="shrink-0 rounded-full bg-[var(--surface-alt)] px-2 py-0.5 text-[11px] font-medium text-[var(--muted)]">
                                {getRoleLabel(u)}
                              </span>
                            )
                          )}
                        </button>
                      )
                    })}
                  </div>
                ) : users.length > 0 || tcOptions.length > 0 ? (
                  searchTc.trim() || (showRoleSelect && selectedRole) ? (
                    emptyBox(searchTc.trim() ? `No user found for "${searchTc}"` : 'No users available for this role.')
                  ) : tcOptions.length > 0 ? (
                    <select
                      value={selectedTcId}
                      onChange={(e) => {
                        setSelectedTcId(e.target.value)
                        setLocalError(null)
                      }}
                      disabled={isAssigning}
                      className={inputClass}
                    >
                      <option value="">Select user</option>

                      {tcOptions.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                  ) : (
                    emptyBox('No users available.')
                  )
                ) : (
                  emptyBox('No users available.')
                )}
              </>
            )}
          </div>

          {/* Backend Error */}
          {localError && (
            <div className="shrink-0 rounded-xl bg-red-50 p-3 text-sm text-red-500">
              {localError}
            </div>
          )}
        </div>

        {/* Footer: summary + actions */}
        <div className="flex flex-col gap-3 border-t border-[var(--border)] bg-[var(--surface-alt)] px-6 py-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="min-w-0 truncate text-sm text-[var(--muted)]">
            {selectedTcId ? (
              <>
                Assigning <span className="font-semibold text-[var(--text)]">{leadsToAssign}</span> lead{leadsToAssign === 1 ? '' : 's'} to{' '}
                <span className="font-semibold text-[var(--text)]">{selectedTcName}</span>
              </>
            ) : (
              'Select a user to continue'
            )}
          </p>

          <div className="flex shrink-0 justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isAssigning}
              className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-sm font-semibold text-[var(--text)] transition hover:bg-[var(--surface-alt)] disabled:cursor-not-allowed disabled:opacity-50"
            >
              Cancel
            </button>

            <button
              type="button"
              onClick={handleSubmit}
              disabled={!canSubmit}
              className="rounded-xl bg-[var(--primary)] px-5 py-2 text-sm font-semibold text-white transition hover:bg-[var(--primary-hover)] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isAssigning
                ? 'Assigning...'
                : hasSelectedLeads
                  ? 'Assign Selected'
                  : 'Assign'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

export default AssignModal
