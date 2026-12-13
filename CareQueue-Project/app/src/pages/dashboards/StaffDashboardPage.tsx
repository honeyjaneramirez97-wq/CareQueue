import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertCircle,
  ArrowRight,
  CalendarCheck,
  CheckCircle2,
  Clock,
  Hourglass,
  ListOrdered,
  UserCheck,
  UserPlus,
  XCircle,
} from 'lucide-react'
import { StaffLayout } from '../../components/layout/StaffLayout'
import { Button } from '../../components/ui/Button'
import { Card, CardContent, CardHeader } from '../../components/ui/Card'
import { StatCard } from '../../components/ui/StatCard'
import { StatusBadge } from '../../components/ui/StatusBadge'
import { useAuth } from '../../contexts/auth-context'
import {
  CLINIC_TIMEZONE,
  formatClinicDate,
  formatClinicTime,
  getClinicTodayISO,
} from '../../lib/clinic-time'
import { supabase } from '../../lib/supabase'
import type { Appointment, DailyQueueSummary } from '../../types/database'

interface StaffDashboardAppointmentRow extends Appointment {
  patient: { id: string; full_name: string; username: string } | null
  doctor: { id: string; full_name: string } | null
  services: { id: string; name: string; duration_minutes: number } | null
}

interface ServingTicketRow {
  id: string
  queue_number: string
  status: 'serving' | 'in_progress'
  entry_type: 'appointment' | 'walk_in'
  walkin_patient_name: string | null
  patient: { full_name: string } | null
  doctor: { full_name: string } | null
  services: { name: string } | null
}

export function StaffDashboardPage() {
  const { profile } = useAuth()
  const [appointments, setAppointments] = useState<
    StaffDashboardAppointmentRow[]
  >([])
  const [queueSummary, setQueueSummary] = useState<DailyQueueSummary | null>(
    null,
  )
  const [servingTickets, setServingTickets] = useState<ServingTicketRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const todayManila = getClinicTodayISO()

  useEffect(() => {
    if (!supabase || !profile) return

    const client = supabase
    let cancelled = false

    async function loadDashboard() {
      setLoading(true)
      setError(null)

      const [apptsRes, summaryRes, servingRes] = await Promise.all([
        client
          .from('appointments')
          .select(
            'id, patient_id, service_id, doctor_id, appointment_date, appointment_time, status, notes, cancelled_reason, cancelled_by, cancelled_at, created_at, updated_at, patient:profiles!appointments_patient_id_fkey(id, full_name, username), doctor:profiles!appointments_doctor_id_fkey(id, full_name), services(id, name, duration_minutes)',
          )
          .order('appointment_date', { ascending: false })
          .order('appointment_time', { ascending: true })
          .limit(50),
        client.rpc('get_daily_queue_summary', {
          p_queue_date: todayManila,
        }),
        client
          .from('queue_entries')
          .select(
            'id, queue_number, status, entry_type, walkin_patient_name, patient:profiles!queue_entries_patient_id_fkey(full_name), doctor:profiles!queue_entries_doctor_id_fkey(full_name), services(name)',
          )
          .eq('queue_date', todayManila)
          .in('status', ['serving', 'in_progress'])
          .order('queue_seq', { ascending: true }),
      ])

      if (cancelled) return

      if (apptsRes.error || summaryRes.error || servingRes.error) {
        setError(
          'Some clinic operations data could not be loaded. Please refresh and try again.',
        )
      }

      if (apptsRes.data) {
        setAppointments(
          apptsRes.data as unknown as StaffDashboardAppointmentRow[],
        )
      }

      if (summaryRes.data && Array.isArray(summaryRes.data)) {
        setQueueSummary((summaryRes.data[0] as DailyQueueSummary) ?? null)
      }

      if (servingRes.data) {
        setServingTickets(servingRes.data as unknown as ServingTicketRow[])
      }

      setLoading(false)
    }

    void loadDashboard()

    return () => {
      cancelled = true
    }
  }, [profile, todayManila])

  const stats = useMemo(() => {
    const todayAppts = appointments.filter(
      (a) => a.appointment_date === todayManila,
    )
    const todayPending = todayAppts.filter((a) => a.status === 'pending').length
    const totalPending = appointments.filter((a) => a.status === 'pending').length
    const confirmedCount = appointments.filter(
      (a) => a.status === 'confirmed',
    ).length
    const cancelledCount = appointments.filter(
      (a) => a.status === 'cancelled',
    ).length

    const displayAppointments = [
      ...todayAppts,
      ...appointments.filter((a) => a.appointment_date !== todayManila),
    ].slice(0, 10)

    return {
      todayPending,
      totalPending,
      confirmedCount,
      cancelledCount,
      displayAppointments,
    }
  }, [appointments, todayManila])

  if (!profile) {
    return null
  }

  return (
    <StaffLayout
      pageTitle="Clinic Staff Dashboard"
      pageSubtitle={`Daily clinic overview (${formatClinicDate(todayManila)} · ${CLINIC_TIMEZONE}).`}
    >
      <div className="space-y-6">
        {/* Welcome Hero */}
        <section className="flex flex-col justify-between gap-5 rounded-2xl bg-brand p-6 text-white shadow-md sm:flex-row sm:items-center sm:p-8">
          <div>
            <p className="text-xs font-bold tracking-widest text-white/80 uppercase">
              Clinic Operations Desk
            </p>
            <h2 className="mt-2 text-2xl font-extrabold sm:text-3xl">
              Welcome, {profile.full_name}
            </h2>
            <p className="mt-2 max-w-xl text-sm text-white/90">
              Confirm incoming appointments, assign doctors, register walk-in
              patients, and manage today&apos;s outpatient queue.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link to="/staff/walk-in">
              <Button
                variant="secondary"
                className="bg-white text-brand hover:bg-brand-soft hover:text-brand-dark"
                leftIcon={<UserPlus className="h-4 w-4" />}
              >
                Register Walk-in
              </Button>
            </Link>
            <Link to="/staff/queue">
              <Button
                variant="outline"
                className="border-white/40 bg-white/10 text-white hover:bg-white/20 hover:border-white/60"
                leftIcon={<ListOrdered className="h-4 w-4" />}
              >
                Open Queue
              </Button>
            </Link>
          </div>
        </section>

        {error && (
          <div
            className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
            role="alert"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
            <p>{error}</p>
          </div>
        )}

        {/* KPI Stats Grid */}
        <section
          className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
          aria-label="Clinic Statistics"
        >
          {loading ? (
            Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="h-36 animate-pulse rounded-xl border border-line bg-surface p-5"
              >
                <div className="h-10 w-10 rounded-lg bg-brand-soft" />
                <div className="mt-4 h-3 w-28 rounded bg-line" />
                <div className="mt-2 h-7 w-16 rounded bg-line" />
              </div>
            ))
          ) : (
            <>
              <StatCard
                label="Today's Pending Appointments"
                value={stats.todayPending}
                subtitle={`${stats.totalPending} pending across all dates`}
                icon={<Hourglass className="h-5 w-5" />}
              />
              <StatCard
                label="Confirmed Appointments"
                value={stats.confirmedCount}
                subtitle="Ready for scheduled visits"
                icon={<CalendarCheck className="h-5 w-5" />}
              />
              <StatCard
                label="Cancelled Appointments"
                value={stats.cancelledCount}
                subtitle="Recent cancelled bookings"
                icon={<XCircle className="h-5 w-5" />}
              />
              <StatCard
                label="Today's Waiting Queue"
                value={queueSummary?.waiting_count ?? 0}
                subtitle={
                  queueSummary?.next_in_queue
                    ? `Next ticket: ${queueSummary.next_in_queue}`
                    : 'No tickets waiting'
                }
                icon={<Clock className="h-5 w-5" />}
              />
              <StatCard
                label="Currently Serving"
                value={servingTickets.length}
                subtitle={
                  queueSummary?.currently_serving
                    ? `Latest called: ${queueSummary.currently_serving}`
                    : 'No active consultations'
                }
                icon={<UserCheck className="h-5 w-5" />}
              />
              <StatCard
                label="Completed Consultations Today"
                value={queueSummary?.completed_count ?? 0}
                subtitle={`Queue date: ${todayManila}`}
                icon={<CheckCircle2 className="h-5 w-5" />}
              />
            </>
          )}
        </section>

        {/* Currently Serving & Quick Navigation */}
        <section className="grid gap-6 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader
              title="Currently Serving Today"
              description="Active queue tickets in serving or in-progress status"
              action={
                <Link
                  to="/staff/queue"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline"
                >
                  Manage Queue
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              }
            />
            <CardContent>
              {loading ? (
                <div className="space-y-3 animate-pulse">
                  <div className="h-14 rounded-lg bg-canvas" />
                  <div className="h-14 rounded-lg bg-canvas" />
                </div>
              ) : servingTickets.length === 0 ? (
                <div className="rounded-xl border border-dashed border-line bg-canvas/50 p-6 text-center">
                  <ListOrdered className="mx-auto h-7 w-7 text-muted/60" />
                  <p className="mt-2 text-sm font-semibold text-ink">
                    No patients currently being served
                  </p>
                  <p className="mt-1 text-xs text-muted">
                    Open Queue Management to call the next waiting patient.
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {servingTickets.map((ticket) => {
                    const patientName =
                      ticket.entry_type === 'walk_in'
                        ? ticket.walkin_patient_name || 'Walk-in Patient'
                        : ticket.patient?.full_name || 'Registered Patient'
                    return (
                      <div
                        key={ticket.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-brand-soft/40 px-4 py-3"
                      >
                        <div className="flex items-center gap-3">
                          <span className="rounded-lg bg-brand px-3 py-1.5 text-sm font-extrabold text-white">
                            {ticket.queue_number}
                          </span>
                          <div>
                            <p className="text-sm font-bold text-ink">
                              {patientName}
                            </p>
                            <p className="text-xs text-muted">
                              {ticket.services?.name ?? 'Clinic Service'}
                              {ticket.doctor?.full_name
                                ? ` · Dr. ${ticket.doctor.full_name}`
                                : ' · Unassigned doctor'}
                            </p>
                          </div>
                        </div>
                        <StatusBadge status={ticket.status} />
                      </div>
                    )
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader
              title="Quick Actions"
              description="Common reception workflows"
            />
            <CardContent className="space-y-2.5">
              <Link
                to="/staff/appointments"
                className="flex items-center justify-between rounded-xl border border-line p-3.5 transition-colors hover:border-brand/30 hover:bg-brand-soft/60"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-soft text-brand">
                    <CalendarCheck className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-ink">
                      Appointment Requests
                    </p>
                    <p className="text-xs text-muted">
                      Confirm, assign doctor, or check in
                    </p>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 text-muted" />
              </Link>

              <Link
                to="/staff/queue"
                className="flex items-center justify-between rounded-xl border border-line p-3.5 transition-colors hover:border-brand/30 hover:bg-brand-soft/60"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-soft text-brand">
                    <ListOrdered className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-ink">
                      Queue Management
                    </p>
                    <p className="text-xs text-muted">
                      Call next &amp; update statuses
                    </p>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 text-muted" />
              </Link>

              <Link
                to="/staff/walk-in"
                className="flex items-center justify-between rounded-xl border border-line p-3.5 transition-colors hover:border-brand/30 hover:bg-brand-soft/60"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-soft text-brand">
                    <UserPlus className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-ink">
                      Walk-in Registration
                    </p>
                    <p className="text-xs text-muted">
                      Issue a new daily queue ticket
                    </p>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 text-muted" />
              </Link>
            </CardContent>
          </Card>
        </section>

        {/* Recent & Today's Appointments Table */}
        <Card>
          <CardHeader
            title="Today's & Recent Appointments"
            description="Latest appointment records across the clinic"
            action={
              <Link
                to="/staff/appointments"
                className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline"
              >
                View all appointments
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            }
          />
          <CardContent>
            {loading ? (
              <div className="space-y-3 animate-pulse">
                {Array.from({ length: 4 }).map((_, idx) => (
                  <div key={idx} className="h-12 rounded-lg bg-canvas" />
                ))}
              </div>
            ) : stats.displayAppointments.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted">
                No appointments found yet.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[700px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-line bg-canvas/70 text-xs font-bold tracking-wide text-muted uppercase">
                      <th className="px-4 py-3">Patient</th>
                      <th className="px-4 py-3">Service</th>
                      <th className="px-4 py-3">Schedule</th>
                      <th className="px-4 py-3">Assigned Doctor</th>
                      <th className="px-4 py-3 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {stats.displayAppointments.map((appt) => (
                      <tr key={appt.id} className="hover:bg-canvas/40">
                        <td className="px-4 py-3">
                          <p className="font-semibold text-ink">
                            {appt.patient?.full_name ?? 'Registered Patient'}
                          </p>
                          {appt.patient?.username && (
                            <p className="text-xs text-muted">
                              @{appt.patient.username}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3 text-ink">
                          {appt.services?.name ?? 'Clinic Service'}
                        </td>
                        <td className="px-4 py-3 text-xs text-ink">
                          <span className="font-semibold">
                            {formatClinicDate(appt.appointment_date)}
                          </span>
                          <span className="block text-muted">
                            {formatClinicTime(appt.appointment_time)}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-xs text-ink">
                          {appt.doctor?.full_name ? (
                            `Dr. ${appt.doctor.full_name}`
                          ) : (
                            <span className="text-muted">Unassigned</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <StatusBadge status={appt.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </StaffLayout>
  )
}
