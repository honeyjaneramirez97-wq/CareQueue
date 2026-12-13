import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { z } from 'zod'
import {
  AlertCircle,
  CheckCircle2,
  Power,
  RefreshCw,
  Shield,
  UserPlus,
  Users,
} from 'lucide-react'
import { AdminLayout } from '../../components/layout/AdminLayout'
import { Button } from '../../components/ui/Button'
import { Card, CardContent, CardHeader } from '../../components/ui/Card'
import { Input } from '../../components/ui/Input'
import { Modal } from '../../components/ui/Modal'
import { Select } from '../../components/ui/Select'
import { StatusBadge } from '../../components/ui/StatusBadge'
import { useAuth } from '../../contexts/auth-context'
import { ROLE_DISPLAY_LABELS } from '../../lib/auth-routes'
import { supabase } from '../../lib/supabase'
import type { AccountStatus, Profile, UserRole } from '../../types/database'

const createPrivilegedUserSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, 'Full name must be at least 2 characters.')
      .max(100, 'Full name must not exceed 100 characters.'),
    username: z
      .string()
      .trim()
      .min(3, 'Username must be 3 to 50 characters.')
      .max(50, 'Username must be 3 to 50 characters.')
      .regex(
        /^[a-zA-Z0-9._-]+$/,
        'Use letters, numbers, dots, underscores, or hyphens only.',
      ),
    email: z.string().trim().email('Please enter a valid email address.'),
    role: z.enum(['staff', 'doctor'], {
      message: 'Select either Clinic Staff or Doctor.',
    }),
    password: z
      .string()
      .min(8, 'Temporary password must be at least 8 characters.'),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match.',
  })

type CreateUserFieldErrors = Partial<
  Record<
    'fullName' | 'username' | 'email' | 'role' | 'password' | 'confirmPassword',
    string
  >
>

export function AdminUsersPage() {
  const { profile: currentAdmin } = useAuth()
  const [users, setUsers] = useState<Profile[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)

  // Filters
  const [roleFilter, setRoleFilter] = useState<'all' | UserRole>('all')
  const [statusFilter, setStatusFilter] = useState<'all' | AccountStatus>('all')
  const [searchQuery, setSearchQuery] = useState('')

  // Toggle status modal
  const [toggleTarget, setToggleTarget] = useState<Profile | null>(null)
  const [toggling, setToggling] = useState(false)

  // Create Staff/Doctor modal
  const [createOpen, setCreateOpen] = useState(false)
  const [fullName, setFullName] = useState('')
  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<'staff' | 'doctor'>('staff')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [fieldErrors, setFieldErrors] = useState<CreateUserFieldErrors>({})
  const [createError, setCreateError] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)

  const loadUsers = useCallback(async (isRefresh = false) => {
    if (!supabase) return

    if (isRefresh) {
      setRefreshing(true)
    } else {
      setLoading(true)
    }
    setError(null)

    const { data, error: fetchError } = await supabase
      .from('profiles')
      .select(
        'id, full_name, username, email, role, status, created_at, updated_at',
      )
      .order('created_at', { ascending: false })

    if (fetchError) {
      setError('Unable to load user accounts. Please refresh and try again.')
    } else if (data) {
      setUsers(data as Profile[])
    }

    setLoading(false)
    setRefreshing(false)
  }, [])

  useEffect(() => {
    let active = true
    void (async () => {
      if (active) {
        await loadUsers(false)
      }
    })()
    return () => {
      active = false
    }
  }, [loadUsers])

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return users.filter((u) => {
      if (roleFilter !== 'all' && u.role !== roleFilter) return false
      if (statusFilter !== 'all' && u.status !== statusFilter) return false
      if (q) {
        const hay = `${u.full_name} ${u.username} ${u.email}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [users, roleFilter, statusFilter, searchQuery])

  function openCreateModal() {
    setFullName('')
    setUsername('')
    setEmail('')
    setRole('staff')
    setPassword('')
    setConfirmPassword('')
    setFieldErrors({})
    setCreateError(null)
    setCreateOpen(true)
  }

  async function handleCreateUser(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase || creating) return

    setCreateError(null)
    const parsed = createPrivilegedUserSchema.safeParse({
      fullName,
      username,
      email,
      role,
      password,
      confirmPassword,
    })

    if (!parsed.success) {
      const flattened = parsed.error.flatten().fieldErrors
      setFieldErrors({
        fullName: flattened.fullName?.[0],
        username: flattened.username?.[0],
        email: flattened.email?.[0],
        role: flattened.role?.[0],
        password: flattened.password?.[0],
        confirmPassword: flattened.confirmPassword?.[0],
      })
      return
    }

    setFieldErrors({})
    setCreating(true)

    try {
      const {
        data: { session },
        error: sessionError,
      } = await supabase.auth.getSession()

      if (sessionError || !session?.access_token) {
        setCreateError(
          'Your administrator session is missing or expired. Please sign in again.',
        )
        return
      }

      const { data, error: invokeError } = await supabase.functions.invoke(
        'admin-create-user',
        {
          headers: {
            Authorization: `Bearer ${session.access_token}`,
          },
          body: {
            fullName: parsed.data.fullName,
            username: parsed.data.username.toLowerCase(),
            email: parsed.data.email.toLowerCase(),
            password: parsed.data.password,
            role: parsed.data.role,
          },
        },
      )

      if (invokeError) {
        let message = invokeError.message
        try {
          const contextRes = (invokeError as { context?: Response }).context
          if (contextRes) {
            const errBody = (await contextRes.json()) as { error?: string }
            if (errBody?.error) message = errBody.error
          }
        } catch {
          // Keep default invoke error message
        }
        setCreateError(
          message ||
            'Unable to create user. Confirm that the admin-create-user Edge Function is deployed.',
        )
        return
      }

      const body = data as { profile?: Profile; error?: string } | null
      if (body?.error) {
        setCreateError(body.error)
        return
      }

      const created = body?.profile
      setCreateOpen(false)
      setSuccessMessage(
        `Created ${ROLE_DISPLAY_LABELS[parsed.data.role]} account for ${created?.full_name ?? parsed.data.fullName} (${created?.email ?? parsed.data.email}).`,
      )
      await loadUsers(true)
    } finally {
      setCreating(false)
    }
  }

  async function handleConfirmToggleStatus() {
    if (!supabase || !toggleTarget || toggling) return

    const nextStatus: AccountStatus =
      toggleTarget.status === 'active' ? 'inactive' : 'active'

    setToggling(true)
    setError(null)
    setSuccessMessage(null)

    try {
      const { error: updateError } = await supabase
        .from('profiles')
        .update({ status: nextStatus })
        .eq('id', toggleTarget.id)

      if (updateError) {
        setError(updateError.message)
        setToggleTarget(null)
        return
      }

      setSuccessMessage(
        `${toggleTarget.full_name}'s account is now ${nextStatus === 'active' ? 'Active' : 'Inactive'}.`,
      )
      setToggleTarget(null)
      await loadUsers(true)
    } finally {
      setToggling(false)
    }
  }

  return (
    <AdminLayout
      pageTitle="User Management"
      pageSubtitle="View system accounts, manage active status, and issue Clinic Staff or Doctor accounts."
    >
      <div className="space-y-6">
        {successMessage && (
          <div
            className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900"
            role="status"
          >
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
            <p>{successMessage}</p>
          </div>
        )}

        {error && (
          <div
            className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800"
            role="alert"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
            <p>{error}</p>
          </div>
        )}

        <Card>
          <CardHeader
            title="System Accounts"
            description={`${filteredUsers.length} of ${users.length} account${users.length === 1 ? '' : 's'} shown`}
            action={
              <div className="flex flex-wrap items-center gap-2.5">
                <Button
                  type="button"
                  size="sm"
                  onClick={openCreateModal}
                  leftIcon={<UserPlus className="h-4 w-4" />}
                >
                  Create Staff / Doctor
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  loading={refreshing}
                  onClick={() => void loadUsers(true)}
                  leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
                >
                  Refresh
                </Button>
              </div>
            }
          />
          <CardContent className="space-y-5">
            {/* Filters */}
            <div className="grid gap-3 sm:grid-cols-3">
              <Input
                id="user-search"
                label="Search Users"
                placeholder="Name, username, or email..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              <Select
                id="user-role-filter"
                label="Filter by Role"
                value={roleFilter}
                onChange={(e) =>
                  setRoleFilter(e.target.value as 'all' | UserRole)
                }
                options={[
                  { value: 'all', label: 'All Roles' },
                  { value: 'patient', label: 'Patient' },
                  { value: 'staff', label: 'Clinic Staff' },
                  { value: 'doctor', label: 'Doctor' },
                  { value: 'admin', label: 'Administrator' },
                ]}
              />
              <Select
                id="user-status-filter"
                label="Filter by Status"
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(e.target.value as 'all' | AccountStatus)
                }
                options={[
                  { value: 'all', label: 'All Statuses' },
                  { value: 'active', label: 'Active' },
                  { value: 'inactive', label: 'Inactive' },
                ]}
              />
            </div>

            {loading ? (
              <div className="space-y-3 animate-pulse">
                {Array.from({ length: 5 }).map((_, idx) => (
                  <div key={idx} className="h-14 rounded-xl bg-canvas" />
                ))}
              </div>
            ) : filteredUsers.length === 0 ? (
              <div className="rounded-xl border border-dashed border-line bg-canvas/50 p-8 text-center">
                <Users className="mx-auto h-8 w-8 text-muted/60" />
                <p className="mt-2 text-sm font-semibold text-ink">
                  No accounts match the selected filters
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[780px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-line bg-canvas/70 text-xs font-bold tracking-wide text-muted uppercase">
                      <th className="px-4 py-3">User</th>
                      <th className="px-4 py-3">Email</th>
                      <th className="px-4 py-3">Role</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {filteredUsers.map((u) => {
                      const isSelf = currentAdmin?.id === u.id
                      return (
                        <tr key={u.id} className="hover:bg-canvas/40">
                          <td className="px-4 py-3.5">
                            <p className="font-semibold text-ink">
                              {u.full_name}
                            </p>
                            <p className="text-xs text-muted">@{u.username}</p>
                          </td>
                          <td className="px-4 py-3.5 text-xs text-ink">
                            {u.email}
                          </td>
                          <td className="px-4 py-3.5">
                            <span className="inline-flex items-center gap-1 rounded-md bg-brand-soft/70 px-2.5 py-1 text-xs font-semibold text-brand">
                              {u.role === 'admin' && (
                                <Shield className="h-3 w-3" />
                              )}
                              {ROLE_DISPLAY_LABELS[u.role]}
                            </span>
                          </td>
                          <td className="px-4 py-3.5">
                            <StatusBadge status={u.status} />
                          </td>
                          <td className="px-4 py-3.5 text-right">
                            {isSelf ? (
                              <span className="text-xs font-medium text-muted">
                                Current Admin (Protected)
                              </span>
                            ) : (
                              <Button
                                type="button"
                                size="sm"
                                variant={
                                  u.status === 'active'
                                    ? 'outline'
                                    : 'secondary'
                                }
                                onClick={() => setToggleTarget(u)}
                                leftIcon={<Power className="h-3.5 w-3.5" />}
                                className={
                                  u.status === 'active'
                                    ? 'border-red-200 text-red-700 hover:border-red-300 hover:bg-red-50'
                                    : ''
                                }
                              >
                                {u.status === 'active'
                                  ? 'Deactivate'
                                  : 'Activate'}
                              </Button>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Create Staff / Doctor Account Modal */}
      <Modal
        open={createOpen}
        title="Create Staff or Doctor Account"
        description="Accounts are created server-side via the admin-create-user Edge Function."
        onClose={() => setCreateOpen(false)}
        disableClose={creating}
      >
        <form onSubmit={handleCreateUser} className="space-y-4" noValidate>
          {createError && (
            <div
              className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800"
              role="alert"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
              <p>{createError}</p>
            </div>
          )}

          <Input
            id="new-fullname"
            label="Full Name"
            placeholder="e.g., Maria Santos"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            error={fieldErrors.fullName}
            disabled={creating}
            required
          />

          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              id="new-username"
              label="Username"
              placeholder="e.g., dr.santos"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              error={fieldErrors.username}
              disabled={creating}
              required
            />

            <Select
              id="new-role"
              label="Account Role"
              value={role}
              onChange={(e) => setRole(e.target.value as 'staff' | 'doctor')}
              options={[
                { value: 'staff', label: 'Clinic Staff' },
                { value: 'doctor', label: 'Doctor' },
              ]}
              error={fieldErrors.role}
              disabled={creating}
              required
            />
          </div>

          <Input
            id="new-email"
            type="email"
            label="Email Address"
            placeholder="staff@clinic.example"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            error={fieldErrors.email}
            disabled={creating}
            required
          />

          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              id="new-password"
              type="password"
              label="Temporary Password"
              placeholder="Minimum 8 characters"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              error={fieldErrors.password}
              disabled={creating}
              required
            />

            <Input
              id="new-confirm-password"
              type="password"
              label="Confirm Password"
              placeholder="Re-enter password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              error={fieldErrors.confirmPassword}
              disabled={creating}
              required
            />
          </div>

          <div className="flex flex-wrap justify-end gap-3 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setCreateOpen(false)}
              disabled={creating}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              loading={creating}
              leftIcon={<UserPlus className="h-4 w-4" />}
            >
              {creating ? 'Creating Account...' : 'Create Account'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Activate / Deactivate Confirmation Modal */}
      <Modal
        open={Boolean(toggleTarget)}
        title={
          toggleTarget?.status === 'active'
            ? 'Deactivate User Account'
            : 'Activate User Account'
        }
        description={
          toggleTarget?.status === 'active'
            ? 'Deactivated accounts are immediately blocked from signing in and accessing clinic data.'
            : 'Reactivating this account restores access according to its assigned role.'
        }
        onClose={() => setToggleTarget(null)}
        disableClose={toggling}
      >
        {toggleTarget && (
          <div className="space-y-4">
            <div className="rounded-xl border border-line bg-canvas/70 p-4 text-sm">
              <p className="font-bold text-ink">{toggleTarget.full_name}</p>
              <p className="mt-0.5 text-xs text-muted">
                {toggleTarget.email} · {ROLE_DISPLAY_LABELS[toggleTarget.role]}
              </p>
            </div>

            <div className="flex flex-wrap justify-end gap-3 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setToggleTarget(null)}
                disabled={toggling}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant={
                  toggleTarget.status === 'active' ? 'danger' : 'primary'
                }
                loading={toggling}
                onClick={() => void handleConfirmToggleStatus()}
              >
                {toggling
                  ? 'Updating...'
                  : toggleTarget.status === 'active'
                    ? 'Confirm Deactivation'
                    : 'Confirm Activation'}
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </AdminLayout>
  )
}
