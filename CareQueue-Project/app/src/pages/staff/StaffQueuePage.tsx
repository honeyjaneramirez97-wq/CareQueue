import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Megaphone,
  Play,
  RefreshCw,
  RotateCcw,
  SkipForward,
  UserCheck,
  XCircle,
} from 'lucide-react'
import { StaffLayout } from '../../components/layout/StaffLayout'
import { Button } from '../../components/ui/Button'
import { Card, CardContent, CardHeader } from '../../components/ui/Card'
import { Modal } from '../../components/ui/Modal'
import { StatusBadge } from '../../components/ui/StatusBadge'
import {
  CLINIC_TIMEZONE,
  formatClinicDate,
  getClinicTodayISO,
} from '../../lib/clinic-time'
import { supabase } from '../../lib/supabase'
import type {
  DailyQueueSummary,
  QueueEntry,
  QueueStatus,
} from '../../types/database'

interface ActiveDoctor {
  id: string
  full_name: string
}

interface StaffQueueRow extends QueueEntry {
  patient: { id: string; full_name: string; username: string } | null
  doctor: { id: string; full_name: string } | null
  services: { id: string; name: string; duration_minutes: number } | null
}

type QueueViewFilter = 'active' | 'waiting' | 'completed' | 'all'

export function StaffQueuePage() {
  const [entries, setEntries] = useState<StaffQueueRow[]>([])
  const [summary, setSummary] = useState<DailyQueueSummary | null>(null)
  const [doctors, setDoctors] = useState<ActiveDoctor[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)

  const [callingNext, setCallingNext] = useState(false)
  const [busyEntryId, setBusyEntryId] = useState<string | null>(null)
  const [viewFilter, setViewFilter] = useState<QueueViewFilter>('all')

  // Cancel confirmation modal
  const [cancelTarget, setCancelTarget] = useState<StaffQueueRow | null>(null)
  const [cancelling, setCancelling] = useState(false)

  const todayManila = getClinicTodayISO()

  const loadQueue = useCallback(
    async (isRefresh = false) => {
      if (!supabase) return

      if (isRefresh) {
        setRefreshing(true)
      } else {
        setLoading(true)
      }
      setError(null)

      const [entriesRes, summaryRes, doctorsRes] = await Promise.all([
        supabase
          .from('queue_entries')
          .select(
            'id, queue_date, queue_seq, queue_number, entry_type, appointment_id, patient_id, walkin_patient_name, walkin_contact, service_id, doctor_id, status, consultation_notes, called_at, completed_at, created_by, created_at, updated_at, patient:profiles!queue_entries_patient_id_fkey(id, full_name, username), doctor:profiles!queue_entries_doctor_id_fkey(id, full_name), services(id, name, duration_minutes)',
          )
          .eq('queue_date', todayManila)
          .order('queue_seq', { ascending: true }),
        supabase.rpc('get_daily_queue_summary', {
          p_queue_date: todayManila,
        }),
        supabase.rpc('list_active_doctors'),
      ])

      if (entriesRes.error || summaryRes.error || doctorsRes.error) {
        setError(
          'Unable to load today’s queue data. Please refresh and try again.',
        )
      }

      if (entriesRes.data) {
        setEntries(entriesRes.data as unknown as StaffQueueRow[])
      }
      if (summaryRes.data && Array.isArray(summaryRes.data)) {
        setSummary((summaryRes.data[0] as DailyQueueSummary) ?? null)
      }
      if (doctorsRes.data) {
        setDoctors(doctorsRes.data as ActiveDoctor[])
      }

      setLoading(false)
      setRefreshing(false)
    },
    [todayManila],
  )

  useEffect(() => {
    let active = true
    void (async () => {
      if (active) {
        await loadQueue(false)
      }
    })()
    return () => {
      active = false
    }
  }, [loadQueue])

  const servingEntries = useMemo(
    () =>
      entries.filter(
        (e) => e.status === 'serving' || e.status === 'in_progress',
      ),
    [entries],
  )

  const waitingEntries = useMemo(
    () => entries.filter((e) => e.status === 'waiting'),
    [entries],
  )

  const visibleEntries = useMemo(() => {
    if (viewFilter === 'active') {
      return entries.filter(
        (e) =>
          e.status === 'waiting' ||
          e.status === 'serving' ||
          e.status === 'in_progress',
      )
    }
    if (viewFilter === 'waiting') {
      return waitingEntries
    }
    if (viewFilter === 'completed') {
      return entries.filter(
        (e) => e.status === 'completed' || e.status === 'cancelled' || e.status === 'skipped',
      )
    }
    return entries
  }, [entries, waitingEntries, viewFilter])

  function getPatientDisplayName(entry: StaffQueueRow): string {
    if (entry.entry_type === 'walk_in') {
      return entry.walkin_patient_name || 'Walk-in Patient'
    }
    return entry.patient?.full_name || 'Registered Patient'
  }

  async function handleCallNext() {
    if (!supabase || callingNext || busyEntryId) return

    setCallingNext(true)
    setError(null)
    setSuccessMessage(null)

    try {
      const { data, error: rpcError } = await supabase.rpc(
        'call_next_queue_entry',
        {
          p_queue_date: todayManila,
        },
      )

      if (rpcError) {
        setError(rpcError.message)
        return
      }

      const called = data as QueueEntry | null
      setSuccessMessage(
        `Now calling Queue Number ${called?.queue_number ?? 'Next'}. Status updated to Serving.`,
      )
      await loadQueue(true)
    } finally {
      setCallingNext(false)
    }
  }

  async function handleStatusUpdate(
    entry: StaffQueueRow,
    nextStatus: QueueStatus,
  ) {
    if (!supabase || busyEntryId || callingNext) return

    setBusyEntryId(entry.id)
    setError(null)
    setSuccessMessage(null)

    try {
      const { error: rpcError } = await supabase.rpc(
        'update_queue_entry_status',
        {
          p_queue_entry_id: entry.id,
          p_status: nextStatus,
          p_consultation_notes: null,
        },
      )

      if (rpcError) {
        setError(rpcError.message)
        return
      }

      setSuccessMessage(
        `Queue ${entry.queue_number} (${getPatientDisplayName(entry)}) updated to ${nextStatus.replace('_', ' ')}.`,
      )
      await loadQueue(true)
    } finally {
      setBusyEntryId(null)
    }
  }

  async function handleConfirmCancel() {
    if (!supabase || !cancelTarget) return

    setCancelling(true)
    setError(null)
    setSuccessMessage(null)

    try {
      const { error: rpcError } = await supabase.rpc(
        'update_queue_entry_status',
        {
          p_queue_entry_id: cancelTarget.id,
          p_status: 'cancelled',
          p_consultation_notes: null,
        },
      )

      if (rpcError) {
        setError(rpcError.message)
        return
      }

      setSuccessMessage(
        `Queue ${cancelTarget.queue_number} (${getPatientDisplayName(cancelTarget)}) has been cancelled.`,
      )
      setCancelTarget(null)
      await loadQueue(true)
    } finally {
      setCancelling(false)
    }
  }

  async function handleAssignDoctor(entry: StaffQueueRow, newDoctorId: string) {
    if (!supabase || busyEntryId || callingNext) return

    setBusyEntryId(entry.id)
    setError(null)
    setSuccessMessage(null)

    try {
      const doctorIdValue = newDoctorId || null
      const { error: updateError } = await supabase
        .from('queue_entries')
        .update({ doctor_id: doctorIdValue })
        .eq('id', entry.id)

      if (updateError) {
        setError(updateError.message)
        return
      }

      const doc = doctors.find((d) => d.id === doctorIdValue)
      setSuccessMessage(
        doc
          ? `Assigned Dr. ${doc.full_name} to ticket ${entry.queue_number}.`
          : `Cleared doctor assignment on ticket ${entry.queue_number}.`,
      )
      await loadQueue(true)
    } finally {
      setBusyEntryId(null)
    }
  }

  const nextWaitingEntry = waitingEntries[0] ?? null

  return (
    <StaffLayout
      pageTitle="Queue Management"
      pageSubtitle={`Live FIFO clinic queue for ${formatClinicDate(todayManila)} (${CLINIC_TIMEZONE}).`}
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

        {/* Queue Monitor Summary Strip */}
        <section className="grid gap-4 md:grid-cols-4">
          <div className="rounded-2xl border border-brand/20 bg-brand-soft p-5 text-center">
            <p className="text-[11px] font-bold tracking-widest text-muted uppercase">
              Currently Serving
            </p>
            <p className="mt-2 text-3xl font-extrabold text-brand">
              {loading ? '—' : (summary?.currently_serving ?? 'None')}
            </p>
            <p className="mt-1 text-xs text-muted">
              {servingEntries.length} active ticket
              {servingEntries.length === 1 ? '' : 's'}
            </p>
          </div>

          <div className="rounded-2xl border border-line bg-surface p-5 text-center">
            <p className="text-[11px] font-bold tracking-widest text-muted uppercase">
              Next in Queue
            </p>
            <p className="mt-2 text-3xl font-extrabold text-ink">
              {loading ? '—' : (summary?.next_in_queue ?? 'None')}
            </p>
            <p className="mt-1 truncate text-xs text-muted">
              {nextWaitingEntry
                ? getPatientDisplayName(nextWaitingEntry)
                : 'No waiting patients'}
            </p>
          </div>

          <div className="rounded-2xl border border-line bg-surface p-5 text-center">
            <p className="text-[11px] font-bold tracking-widest text-muted uppercase">
              Waiting
            </p>
            <p className="mt-2 text-3xl font-extrabold text-amber-700">
              {loading ? '—' : (summary?.waiting_count ?? 0)}
            </p>
            <p className="mt-1 text-xs text-muted">In FIFO order</p>
          </div>

          <div className="rounded-2xl border border-line bg-surface p-5 text-center">
            <p className="text-[11px] font-bold tracking-widest text-muted uppercase">
              Completed Today
            </p>
            <p className="mt-2 text-3xl font-extrabold text-emerald-700">
              {loading ? '—' : (summary?.completed_count ?? 0)}
            </p>
            <p className="mt-1 text-xs text-muted">Finished consultations</p>
          </div>
        </section>

        {/* Active Serving Cards (Multi-Doctor Support) */}
        {servingEntries.length > 0 && (
          <Card>
            <CardHeader
              title="Active Consultations & Serving Windows"
              description="Supports multiple doctors and consultation rooms concurrently"
            />
            <CardContent>
              <div className="grid gap-3 md:grid-cols-2">
                {servingEntries.map((entry) => {
                  const isBusy = busyEntryId === entry.id
                  return (
                    <div
                      key={entry.id}
                      className="flex flex-col justify-between gap-3 rounded-xl border border-brand/20 bg-brand-soft/40 p-4"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <span className="rounded-lg bg-brand px-3 py-1.5 text-base font-extrabold text-white">
                            {entry.queue_number}
                          </span>
                          <div>
                            <p className="text-sm font-bold text-ink">
                              {getPatientDisplayName(entry)}
                            </p>
                            <p className="text-xs text-muted">
                              {entry.services?.name ?? 'Clinic Service'}
                              {entry.doctor?.full_name
                                ? ` · Dr. ${entry.doctor.full_name}`
                                : ' · Unassigned'}
                            </p>
                          </div>
                        </div>
                        <StatusBadge status={entry.status} />
                      </div>

                      <div className="flex flex-wrap gap-2">
                        {entry.status === 'serving' && (
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            loading={isBusy}
                            disabled={Boolean(busyEntryId) || callingNext}
                            onClick={() =>
                              void handleStatusUpdate(entry, 'in_progress')
                            }
                            leftIcon={<Play className="h-3.5 w-3.5" />}
                          >
                            Start In Progress
                          </Button>
                        )}
                        <Button
                          type="button"
                          size="sm"
                          loading={isBusy}
                          disabled={Boolean(busyEntryId) || callingNext}
                          onClick={() =>
                            void handleStatusUpdate(entry, 'completed')
                          }
                          leftIcon={<UserCheck className="h-3.5 w-3.5" />}
                        >
                          Mark Completed
                        </Button>
                      </div>
                    </div>
                  )
                })}
              </div>
            </CardContent>
          </Card>
        )}

        {/* Full FIFO Queue Table */}
        <Card>
          <CardHeader
            title="Today's Queue List"
            description="Ordered strictly by queue sequence (FIFO); history is preserved."
            action={
              <div className="flex flex-wrap items-center gap-2.5">
                <Button
                  type="button"
                  size="sm"
                  loading={callingNext}
                  disabled={
                    callingNext ||
                    Boolean(busyEntryId) ||
                    waitingEntries.length === 0
                  }
                  onClick={() => void handleCallNext()}
                  leftIcon={<Megaphone className="h-4 w-4" />}
                >
                  {callingNext ? 'Calling Next...' : 'Call Next Patient'}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  loading={refreshing}
                  onClick={() => void loadQueue(true)}
                  leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
                >
                  Refresh
                </Button>
              </div>
            }
          />
          <CardContent className="space-y-4">
            {/* Filter Tabs */}
            <div className="flex flex-wrap gap-2 border-b border-line pb-3">
              {(
                [
                  { key: 'all', label: 'All Today', count: entries.length },
                  {
                    key: 'active',
                    label: 'Active',
                    count: servingEntries.length + waitingEntries.length,
                  },
                  {
                    key: 'waiting',
                    label: 'Waiting',
                    count: waitingEntries.length,
                  },
                  {
                    key: 'completed',
                    label: 'Finished / Skipped',
                    count: entries.filter(
                      (e) =>
                        e.status === 'completed' ||
                        e.status === 'cancelled' ||
                        e.status === 'skipped',
                    ).length,
                  },
                ] as const
              ).map((tab) => {
                const isActive = viewFilter === tab.key
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setViewFilter(tab.key)}
                    className={[
                      'inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer',
                      isActive
                        ? 'bg-brand text-white'
                        : 'bg-brand-soft/70 text-brand hover:bg-brand-soft',
                    ].join(' ')}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={
                        isActive
                          ? 'rounded-full bg-white/20 px-1.5 py-0.5 text-[11px]'
                          : 'rounded-full bg-white px-1.5 py-0.5 text-[11px] text-brand'
                      }
                    >
                      {tab.count}
                    </span>
                  </button>
                )
              })}
            </div>

            {loading ? (
              <div className="space-y-3 animate-pulse">
                {Array.from({ length: 4 }).map((_, idx) => (
                  <div key={idx} className="h-14 rounded-xl bg-canvas" />
                ))}
              </div>
            ) : visibleEntries.length === 0 ? (
              <div className="rounded-xl border border-dashed border-line bg-canvas/50 p-8 text-center">
                <Clock className="mx-auto h-8 w-8 text-muted/60" />
                <p className="mt-2 text-sm font-semibold text-ink">
                  No queue tickets in this view
                </p>
                <p className="mt-1 text-xs text-muted">
                  Check in confirmed appointments or register a walk-in patient
                  to issue today&apos;s queue numbers.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[940px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-line bg-canvas/70 text-xs font-bold tracking-wide text-muted uppercase">
                      <th className="px-4 py-3">Queue No.</th>
                      <th className="px-4 py-3">Patient</th>
                      <th className="px-4 py-3">Service</th>
                      <th className="px-4 py-3">Assigned Doctor</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {visibleEntries.map((entry) => {
                      const isRowBusy = busyEntryId === entry.id
                      const isFinal =
                        entry.status === 'completed' ||
                        entry.status === 'cancelled'

                      return (
                        <tr key={entry.id} className="hover:bg-canvas/40">
                          <td className="px-4 py-3.5 align-top">
                            <span className="inline-block rounded-lg bg-brand-soft px-2.5 py-1 text-sm font-extrabold text-brand">
                              {entry.queue_number}
                            </span>
                            <span className="mt-1 block text-[11px] font-medium text-muted uppercase">
                              {entry.entry_type === 'walk_in'
                                ? 'Walk-in'
                                : 'Appointment'}
                            </span>
                          </td>

                          <td className="px-4 py-3.5 align-top">
                            <p className="font-semibold text-ink">
                              {getPatientDisplayName(entry)}
                            </p>
                            {entry.entry_type === 'walk_in' &&
                              entry.walkin_contact && (
                                <p className="text-xs text-muted">
                                  Contact: {entry.walkin_contact}
                                </p>
                              )}
                            {entry.entry_type === 'appointment' &&
                              entry.patient?.username && (
                                <p className="text-xs text-muted">
                                  @{entry.patient.username}
                                </p>
                              )}
                          </td>

                          <td className="px-4 py-3.5 align-top text-ink">
                            {entry.services?.name ?? 'Clinic Service'}
                          </td>

                          <td className="px-4 py-3.5 align-top">
                            {!isFinal ? (
                              <select
                                aria-label={`Assign doctor for queue ${entry.queue_number}`}
                                value={entry.doctor_id ?? ''}
                                disabled={
                                  isRowBusy ||
                                  Boolean(busyEntryId) ||
                                  callingNext
                                }
                                onChange={(e) =>
                                  void handleAssignDoctor(entry, e.target.value)
                                }
                                className="h-9 w-44 rounded-lg border border-line bg-surface px-2.5 text-xs font-medium text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/15 disabled:bg-canvas disabled:text-muted"
                              >
                                <option value="">Unassigned</option>
                                {doctors.map((doc) => (
                                  <option key={doc.id} value={doc.id}>
                                    Dr. {doc.full_name}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <span className="text-xs text-muted">
                                {entry.doctor?.full_name
                                  ? `Dr. ${entry.doctor.full_name}`
                                  : 'Unassigned'}
                              </span>
                            )}
                          </td>

                          <td className="px-4 py-3.5 align-top">
                            <StatusBadge status={entry.status} />
                          </td>

                          <td className="px-4 py-3.5 align-top text-right">
                            <div className="flex flex-wrap justify-end gap-1.5">
                              {entry.status === 'waiting' && (
                                <>
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="secondary"
                                    loading={isRowBusy}
                                    disabled={
                                      Boolean(busyEntryId) || callingNext
                                    }
                                    onClick={() =>
                                      void handleStatusUpdate(entry, 'serving')
                                    }
                                    leftIcon={
                                      <Megaphone className="h-3.5 w-3.5" />
                                    }
                                  >
                                    Serve
                                  </Button>
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    disabled={
                                      Boolean(busyEntryId) || callingNext
                                    }
                                    onClick={() =>
                                      void handleStatusUpdate(entry, 'skipped')
                                    }
                                    leftIcon={
                                      <SkipForward className="h-3.5 w-3.5" />
                                    }
                                  >
                                    Skip
                                  </Button>
                                </>
                              )}

                              {entry.status === 'serving' && (
                                <>
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="secondary"
                                    loading={isRowBusy}
                                    disabled={
                                      Boolean(busyEntryId) || callingNext
                                    }
                                    onClick={() =>
                                      void handleStatusUpdate(
                                        entry,
                                        'in_progress',
                                      )
                                    }
                                    leftIcon={<Play className="h-3.5 w-3.5" />}
                                  >
                                    In Progress
                                  </Button>
                                  <Button
                                    type="button"
                                    size="sm"
                                    loading={isRowBusy}
                                    disabled={
                                      Boolean(busyEntryId) || callingNext
                                    }
                                    onClick={() =>
                                      void handleStatusUpdate(
                                        entry,
                                        'completed',
                                      )
                                    }
                                    leftIcon={
                                      <UserCheck className="h-3.5 w-3.5" />
                                    }
                                  >
                                    Complete
                                  </Button>
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    disabled={
                                      Boolean(busyEntryId) || callingNext
                                    }
                                    onClick={() =>
                                      void handleStatusUpdate(entry, 'skipped')
                                    }
                                    leftIcon={
                                      <SkipForward className="h-3.5 w-3.5" />
                                    }
                                  >
                                    Skip
                                  </Button>
                                </>
                              )}

                              {entry.status === 'in_progress' && (
                                <Button
                                  type="button"
                                  size="sm"
                                  loading={isRowBusy}
                                  disabled={Boolean(busyEntryId) || callingNext}
                                  onClick={() =>
                                    void handleStatusUpdate(entry, 'completed')
                                  }
                                  leftIcon={
                                    <UserCheck className="h-3.5 w-3.5" />
                                  }
                                >
                                  Complete
                                </Button>
                              )}

                              {entry.status === 'skipped' && (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="secondary"
                                  loading={isRowBusy}
                                  disabled={Boolean(busyEntryId) || callingNext}
                                  onClick={() =>
                                    void handleStatusUpdate(entry, 'waiting')
                                  }
                                  leftIcon={
                                    <RotateCcw className="h-3.5 w-3.5" />
                                  }
                                >
                                  Re-Queue
                                </Button>
                              )}

                              {!isFinal ? (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  disabled={Boolean(busyEntryId) || callingNext}
                                  onClick={() => setCancelTarget(entry)}
                                  leftIcon={
                                    <XCircle className="h-3.5 w-3.5 text-red-700" />
                                  }
                                  className="border-red-200 text-red-700 hover:border-red-300 hover:bg-red-50"
                                >
                                  Cancel
                                </Button>
                              ) : (
                                <span className="text-xs text-muted">
                                  Archived
                                </span>
                              )}
                            </div>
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

      {/* Cancel Queue Ticket Confirmation Modal */}
      <Modal
        open={Boolean(cancelTarget)}
        title="Cancel Queue Ticket"
        description="Cancelled tickets cannot be reopened. Any linked appointment will also be marked cancelled."
        onClose={() => setCancelTarget(null)}
        disableClose={cancelling}
      >
        {cancelTarget && (
          <div className="space-y-4">
            <div className="rounded-xl border border-line bg-canvas/70 p-4 text-sm">
              <p className="font-bold text-ink">
                Ticket {cancelTarget.queue_number} —{' '}
                {getPatientDisplayName(cancelTarget)}
              </p>
              <p className="mt-1 text-xs text-muted">
                {cancelTarget.services?.name ?? 'Clinic Service'} · Current
                status: {cancelTarget.status.replace('_', ' ')}
              </p>
            </div>

            <div className="flex flex-wrap justify-end gap-3 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setCancelTarget(null)}
                disabled={cancelling}
              >
                Keep Ticket
              </Button>
              <Button
                type="button"
                variant="danger"
                loading={cancelling}
                onClick={() => void handleConfirmCancel()}
              >
                {cancelling ? 'Cancelling...' : 'Confirm Cancellation'}
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </StaffLayout>
  )
}
