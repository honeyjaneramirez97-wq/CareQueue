import { useCallback, useEffect, useMemo, useState } from 'react'
import { z } from 'zod'
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  RefreshCw,
  Ticket,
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
  formatClinicTime,
  getClinicTodayISO,
} from '../../lib/clinic-time'
import { supabase } from '../../lib/supabase'
import type { Appointment, QueueEntry } from '../../types/database'

interface ActiveDoctor {
  id: string
  full_name: string
}

interface StaffAppointmentRow extends Appointment {
  patient: { id: string; full_name: string; username: string } | null
  doctor: { id: string; full_name: string } | null
  services: { id: string; name: string; duration_minutes: number } | null
}

type StaffAppointmentFilter =
  | 'pending'
  | 'confirmed'
  | 'checked_in'
  | 'cancelled'
  | 'completed'
  | 'all'

const CANCELLABLE_BY_STAFF: ReadonlySet<Appointment['status']> = new Set([
  'pending',
  'confirmed',
  'checked_in',
])

const cancelReasonSchema = z
  .string()
  .trim()
  .max(300, 'Cancellation reason must not exceed 300 characters.')

export function StaffAppointmentsPage() {
  const [appointments, setAppointments] = useState<StaffAppointmentRow[]>([])
  const [doctors, setDoctors] = useState<ActiveDoctor[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)

  const [activeFilter, setActiveFilter] =
    useState<StaffAppointmentFilter>('pending')
  const [todayOnly, setTodayOnly] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)

  // Cancel modal state
  const [cancelTarget, setCancelTarget] = useState<StaffAppointmentRow | null>(
    null,
  )
  const [cancelReason, setCancelReason] = useState('')
  const [cancelError, setCancelError] = useState<string | null>(null)
  const [cancelling, setCancelling] = useState(false)

  const todayManila = getClinicTodayISO()

  const loadData = useCallback(async (isRefresh = false) => {
    if (!supabase) return

    if (isRefresh) {
      setRefreshing(true)
    } else {
      setLoading(true)
    }
    setError(null)

    const [apptsRes, doctorsRes] = await Promise.all([
      supabase
        .from('appointments')
        .select(
          'id, patient_id, service_id, doctor_id, appointment_date, appointment_time, status, notes, cancelled_reason, cancelled_by, cancelled_at, created_at, updated_at, patient:profiles!appointments_patient_id_fkey(id, full_name, username), doctor:profiles!appointments_doctor_id_fkey(id, full_name), services(id, name, duration_minutes)',
        )
        .order('appointment_date', { ascending: true })
        .order('appointment_time', { ascending: true }),
      supabase.rpc('list_active_doctors'),
    ])

    if (apptsRes.error || doctorsRes.error) {
      setError(
        'Unable to load appointments or active doctors. Please refresh and try again.',
      )
    }

    if (apptsRes.data) {
      setAppointments(apptsRes.data as unknown as StaffAppointmentRow[])
    }
    if (doctorsRes.data) {
      setDoctors(doctorsRes.data as ActiveDoctor[])
    }

    setLoading(false)
    setRefreshing(false)
  }, [])

  useEffect(() => {
    let active = true
    void (async () => {
      if (active) {
        await loadData(false)
      }
    })()
    return () => {
      active = false
    }
  }, [loadData])

  const scopedAppointments = useMemo(
    () =>
      todayOnly
        ? appointments.filter((a) => a.appointment_date === todayManila)
        : appointments,
    [appointments, todayOnly, todayManila],
  )

  const filterCounts = useMemo(
    () => ({
      pending: scopedAppointments.filter((a) => a.status === 'pending').length,
      confirmed: scopedAppointments.filter((a) => a.status === 'confirmed')
        .length,
      checked_in: scopedAppointments.filter((a) => a.status === 'checked_in')
        .length,
      cancelled: scopedAppointments.filter((a) => a.status === 'cancelled')
        .length,
      completed: scopedAppointments.filter((a) => a.status === 'completed')
        .length,
      all: scopedAppointments.length,
    }),
    [scopedAppointments],
  )

  const visibleAppointments = useMemo(() => {
    if (activeFilter === 'all') return scopedAppointments
    return scopedAppointments.filter((a) => a.status === activeFilter)
  }, [scopedAppointments, activeFilter])

  async function handleConfirmAppointment(appt: StaffAppointmentRow) {
    if (!supabase || busyId) return

    setBusyId(appt.id)
    setError(null)
    setSuccessMessage(null)

    try {
      const { error: updateError } = await supabase
        .from('appointments')
        .update({ status: 'confirmed' })
        .eq('id', appt.id)

      if (updateError) {
        setError(updateError.message)
        return
      }

      setSuccessMessage(
        `Confirmed appointment for ${appt.patient?.full_name ?? 'patient'} on ${formatClinicDate(appt.appointment_date)} at ${formatClinicTime(appt.appointment_time)}.`,
      )
      await loadData(true)
    } finally {
      setBusyId(null)
    }
  }

  async function handleAssignDoctor(
    appt: StaffAppointmentRow,
    newDoctorId: string,
  ) {
    if (!supabase || busyId) return

    setBusyId(appt.id)
    setError(null)
    setSuccessMessage(null)

    try {
      const doctorIdValue = newDoctorId || null
      const { error: updateError } = await supabase
        .from('appointments')
        .update({ doctor_id: doctorIdValue })
        .eq('id', appt.id)

      if (updateError) {
        setError(updateError.message)
        return
      }

      const assignedDoctor = doctors.find((d) => d.id === doctorIdValue)
      setSuccessMessage(
        assignedDoctor
          ? `Assigned Dr. ${assignedDoctor.full_name} to ${appt.patient?.full_name ?? 'patient'}'s appointment.`
          : `Cleared doctor assignment for ${appt.patient?.full_name ?? 'patient'}'s appointment.`,
      )
      await loadData(true)
    } finally {
      setBusyId(null)
    }
  }

  async function handleCheckIn(appt: StaffAppointmentRow) {
    if (!supabase || busyId) return

    setBusyId(appt.id)
    setError(null)
    setSuccessMessage(null)

    try {
      const { data, error: rpcError } = await supabase.rpc(
        'generate_queue_entry',
        {
          p_entry_type: 'appointment',
          p_service_id: appt.service_id,
          p_queue_date: appt.appointment_date,
          p_appointment_id: appt.id,
          p_patient_id: appt.patient_id,
          p_walkin_patient_name: null,
          p_walkin_contact: null,
          p_doctor_id: appt.doctor_id ?? null,
        },
      )

      if (rpcError) {
        setError(rpcError.message)
        return
      }

      const entry = data as QueueEntry | null
      setSuccessMessage(
        `Checked in ${appt.patient?.full_name ?? 'patient'}! Generated Queue Number: ${entry?.queue_number ?? 'Issued'}.`,
      )
      await loadData(true)
    } finally {
      setBusyId(null)
    }
  }

  function openCancelModal(appt: StaffAppointmentRow) {
    setCancelTarget(appt)
    setCancelReason('')
    setCancelError(null)
    setSuccessMessage(null)
  }

  async function handleConfirmCancel() {
    if (!supabase || !cancelTarget) return

    const parsed = cancelReasonSchema.safeParse(cancelReason)
    if (!parsed.success) {
      setCancelError(parsed.error.issues[0]?.message ?? 'Invalid reason.')
      return
    }

    setCancelling(true)
    setCancelError(null)

    try {
      const cleanReason = parsed.data
      const { error: updateError } = await supabase
        .from('appointments')
        .update({
          status: 'cancelled',
          cancelled_reason: cleanReason ? cleanReason : null,
        })
        .eq('id', cancelTarget.id)

      if (updateError) {
        setCancelError(updateError.message)
        return
      }

      setSuccessMessage(
        `Cancelled appointment for ${cancelTarget.patient?.full_name ?? 'patient'} (${formatClinicDate(cancelTarget.appointment_date)}).`,
      )
      setCancelTarget(null)
      setCancelReason('')
      await loadData(true)
    } finally {
      setCancelling(false)
    }
  }

  const filterTabs: {
    key: StaffAppointmentFilter
    label: string
    count: number
  }[] = [
    { key: 'pending', label: 'Pending', count: filterCounts.pending },
    { key: 'confirmed', label: 'Confirmed', count: filterCounts.confirmed },
    { key: 'checked_in', label: 'Checked In', count: filterCounts.checked_in },
    { key: 'cancelled', label: 'Cancelled', count: filterCounts.cancelled },
    { key: 'completed', label: 'Completed', count: filterCounts.completed },
    { key: 'all', label: 'All', count: filterCounts.all },
  ]

  return (
    <StaffLayout
      pageTitle="Appointment Management"
      pageSubtitle={`Confirm requests, assign active doctors, and check in today's patients (${CLINIC_TIMEZONE}).`}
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
            title="Clinic Appointments"
            description={`Today in ${CLINIC_TIMEZONE}: ${formatClinicDate(todayManila)}`}
            action={
              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-ink cursor-pointer">
                  <input
                    type="checkbox"
                    checked={todayOnly}
                    onChange={(e) => setTodayOnly(e.target.checked)}
                    className="h-4 w-4 rounded border-line accent-brand"
                  />
                  Today only
                </label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  loading={refreshing}
                  onClick={() => void loadData(true)}
                  leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
                >
                  Refresh
                </Button>
              </div>
            }
          />
          <CardContent className="space-y-5">
            {/* Filter Tabs */}
            <div
              className="flex flex-wrap gap-2 border-b border-line pb-4"
              role="tablist"
              aria-label="Filter appointments by status"
            >
              {filterTabs.map((tab) => {
                const isActive = activeFilter === tab.key
                return (
                  <button
                    key={tab.key}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setActiveFilter(tab.key)}
                    className={[
                      'inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer',
                      isActive
                        ? 'bg-brand text-white shadow-xs'
                        : 'bg-brand-soft/70 text-brand hover:bg-brand-soft',
                    ].join(' ')}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={[
                        'rounded-full px-2 py-0.5 text-[11px] font-bold',
                        isActive
                          ? 'bg-white/20 text-white'
                          : 'bg-white text-brand',
                      ].join(' ')}
                    >
                      {tab.count}
                    </span>
                  </button>
                )
              })}
            </div>

            {/* Appointments Table */}
            {loading ? (
              <div className="space-y-3 animate-pulse">
                {Array.from({ length: 4 }).map((_, idx) => (
                  <div key={idx} className="h-16 rounded-xl bg-canvas" />
                ))}
              </div>
            ) : visibleAppointments.length === 0 ? (
              <div className="rounded-xl border border-dashed border-line bg-canvas/50 p-8 text-center">
                <Calendar className="mx-auto h-8 w-8 text-muted/60" />
                <p className="mt-2 text-sm font-semibold text-ink">
                  No matching appointments
                </p>
                <p className="mt-1 text-xs text-muted">
                  Try switching status filters or toggling &ldquo;Today
                  only&rdquo;.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[920px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-line bg-canvas/70 text-xs font-bold tracking-wide text-muted uppercase">
                      <th className="px-4 py-3">Patient</th>
                      <th className="px-4 py-3">Service</th>
                      <th className="px-4 py-3">Date &amp; Time</th>
                      <th className="px-4 py-3">Assigned Doctor</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {visibleAppointments.map((appt) => {
                      const isRowBusy = busyId === appt.id
                      const canAssignDoctor =
                        appt.status !== 'completed' &&
                        appt.status !== 'cancelled'
                      const canCheckIn =
                        appt.status === 'confirmed' &&
                        appt.appointment_date === todayManila
                      const canCancel = CANCELLABLE_BY_STAFF.has(appt.status)

                      return (
                        <tr key={appt.id} className="hover:bg-canvas/40">
                          <td className="px-4 py-3.5 align-top">
                            <p className="font-semibold text-ink">
                              {appt.patient?.full_name ?? 'Registered Patient'}
                            </p>
                            {appt.patient?.username && (
                              <p className="text-xs text-muted">
                                @{appt.patient.username}
                              </p>
                            )}
                            {appt.notes && (
                              <p className="mt-1 max-w-xs text-xs text-muted">
                                Note: {appt.notes}
                              </p>
                            )}
                            {appt.status === 'cancelled' &&
                              appt.cancelled_reason && (
                                <p className="mt-1 max-w-xs text-xs text-red-700">
                                  Reason: {appt.cancelled_reason}
                                </p>
                              )}
                          </td>

                          <td className="px-4 py-3.5 align-top">
                            <p className="font-medium text-ink">
                              {appt.services?.name ?? 'Clinic Service'}
                            </p>
                            {appt.services?.duration_minutes && (
                              <p className="text-xs text-muted">
                                {appt.services.duration_minutes} mins
                              </p>
                            )}
                          </td>

                          <td className="px-4 py-3.5 align-top text-xs">
                            <p className="inline-flex items-center gap-1.5 font-semibold text-ink">
                              <Calendar className="h-3.5 w-3.5 text-brand" />
                              {formatClinicDate(appt.appointment_date)}
                            </p>
                            <p className="mt-1 inline-flex items-center gap-1.5 text-muted">
                              <Clock className="h-3.5 w-3.5" />
                              {formatClinicTime(appt.appointment_time)}
                            </p>
                          </td>

                          <td className="px-4 py-3.5 align-top">
                            {canAssignDoctor ? (
                              <select
                                aria-label={`Assign doctor for ${appt.patient?.full_name ?? 'patient'}`}
                                value={appt.doctor_id ?? ''}
                                disabled={isRowBusy || Boolean(busyId)}
                                onChange={(e) =>
                                  void handleAssignDoctor(appt, e.target.value)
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
                                {appt.doctor?.full_name
                                  ? `Dr. ${appt.doctor.full_name}`
                                  : 'Unassigned'}
                              </span>
                            )}
                          </td>

                          <td className="px-4 py-3.5 align-top">
                            <StatusBadge status={appt.status} />
                          </td>

                          <td className="px-4 py-3.5 align-top text-right">
                            <div className="flex flex-wrap justify-end gap-2">
                              {appt.status === 'pending' && (
                                <Button
                                  type="button"
                                  size="sm"
                                  loading={isRowBusy}
                                  disabled={Boolean(busyId)}
                                  onClick={() =>
                                    void handleConfirmAppointment(appt)
                                  }
                                  leftIcon={
                                    <ClipboardCheck className="h-3.5 w-3.5" />
                                  }
                                >
                                  Confirm
                                </Button>
                              )}

                              {canCheckIn && (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="secondary"
                                  loading={isRowBusy}
                                  disabled={Boolean(busyId)}
                                  onClick={() => void handleCheckIn(appt)}
                                  leftIcon={<Ticket className="h-3.5 w-3.5" />}
                                >
                                  Check In
                                </Button>
                              )}

                              {canCancel && (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  disabled={Boolean(busyId)}
                                  onClick={() => openCancelModal(appt)}
                                  leftIcon={
                                    <XCircle className="h-3.5 w-3.5 text-red-700" />
                                  }
                                  className="border-red-200 text-red-700 hover:border-red-300 hover:bg-red-50"
                                >
                                  Cancel
                                </Button>
                              )}

                              {!canCancel &&
                                appt.status !== 'pending' &&
                                !canCheckIn && (
                                  <span className="text-xs text-muted">—</span>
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

      {/* Staff Cancel Appointment Modal */}
      <Modal
        open={Boolean(cancelTarget)}
        title="Cancel Patient Appointment"
        description="Confirm cancellation and optionally provide a reason for the clinic record."
        onClose={() => setCancelTarget(null)}
        disableClose={cancelling}
      >
        {cancelTarget && (
          <div className="space-y-4">
            <div className="rounded-xl border border-line bg-canvas/70 p-4 text-sm">
              <p className="font-bold text-ink">
                {cancelTarget.patient?.full_name ?? 'Registered Patient'}
              </p>
              <p className="mt-1 text-xs text-muted">
                {cancelTarget.services?.name ?? 'Clinic Service'} ·{' '}
                {formatClinicDate(cancelTarget.appointment_date)} at{' '}
                {formatClinicTime(cancelTarget.appointment_time)}
              </p>
            </div>

            {cancelError && (
              <div
                className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800"
                role="alert"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
                <p>{cancelError}</p>
              </div>
            )}

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="staff-cancel-reason"
                  className="block text-sm font-semibold text-ink"
                >
                  Cancellation Reason{' '}
                  <span className="font-normal text-muted">(Optional)</span>
                </label>
                <span className="text-xs text-muted">
                  {cancelReason.length}/300
                </span>
              </div>
              <textarea
                id="staff-cancel-reason"
                rows={3}
                maxLength={300}
                placeholder="e.g., Patient requested cancellation, doctor unavailable..."
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                disabled={cancelling}
                className="w-full rounded-lg border border-line bg-surface px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/70 focus:border-brand focus:outline-none focus:ring-4 focus:ring-brand/10 disabled:bg-canvas"
              />
            </div>

            <div className="flex flex-wrap justify-end gap-3 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setCancelTarget(null)}
                disabled={cancelling}
              >
                Keep Appointment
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
