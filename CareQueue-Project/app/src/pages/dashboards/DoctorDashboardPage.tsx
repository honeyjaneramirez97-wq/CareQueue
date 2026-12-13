import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  CalendarCheck,
  CheckCircle2,
  ClipboardList,
  Clock,
  History,
  Stethoscope,
  Users,
} from 'lucide-react'
import { DoctorLayout } from '../../components/layout/DoctorLayout'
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
import type { Appointment, QueueEntry } from '../../types/database'

interface DoctorQueueRow extends QueueEntry {
  patient: { id: string; full_name: string; username: string } | null
  services: { id: string; name: string; duration_minutes: number } | null
}

interface DoctorAppointmentRow extends Appointment {
  patient: { id: string; full_name: string; username: string } | null
  services: { id: string; name: string; duration_minutes: number } | null
}

const UPCOMING_APPT_STATUSES: ReadonlySet<Appointment['status']> = new Set([
  'pending',
  'confirmed',
  'checked_in',
  'in_progress',
])

export function DoctorDashboardPage() {
  const { profile } = useAuth()
  const [todayQueue, setTodayQueue] = useState<DoctorQueueRow[]>([])
  const [appointments, setAppointments] = useState<DoctorAppointmentRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const todayManila = getClinicTodayISO()

  useEffect(() => {
    if (!supabase || !profile) return

    const client = supabase
    const doctorId = profile.id
    let cancelled = false

    async function loadDoctorData() {
      setLoading(true)
      setError(null)

      const [queueRes, apptsRes] = await Promise.all([
        client
          .from('queue_entries')
          .select(
            'id, queue_date, queue_seq, queue_number, entry_type, appointment_id, patient_id, walkin_patient_name, walkin_contact, service_id, doctor_id, status, consultation_notes, called_at, completed_at, created_by, created_at, updated_at, patient:profiles!queue_entries_patient_id_fkey(id, full_name, username), services(id, name, duration_minutes)',
          )
          .eq('doctor_id', doctorId)
          .eq('queue_date', todayManila)
          .order('queue_seq', { ascending: true }),
        client
          .from('appointments')
          .select(
            'id, patient_id, service_id, doctor_id, appointment_date, appointment_time, status, notes, cancelled_reason, cancelled_by, cancelled_at, created_at, updated_at, patient:profiles!appointments_patient_id_fkey(id, full_name, username), services(id, name, duration_minutes)',
          )
          .eq('doctor_id', doctorId)
          .order('appointment_date', { ascending: true })
          .order('appointment_time', { ascending: true }),
      ])

      if (cancelled) return

      if (queueRes.error || apptsRes.error) {
        setError(
          'Some consultation data could not be loaded. Please refresh and try again.',
        )
      }

      if (queueRes.data) {
        setTodayQueue(queueRes.data as unknown as DoctorQueueRow[])
      }
      if (apptsRes.data) {
        setAppointments(apptsRes.data as unknown as DoctorAppointmentRow[])
      }

      setLoading(false)
    }

    void loadDoctorData()

    return () => {
      cancelled = true
    }
  }, [profile, todayManila])

  const stats = useMemo(() => {
    const waiting = todayQueue.filter((q) => q.status === 'waiting')
    const activeConsultations = todayQueue.filter(
      (q) => q.status === 'serving' || q.status === 'in_progress',
    )
    const completedToday = todayQueue.filter((q) => q.status === 'completed')
    const upcomingAppointments = appointments.filter(
      (a) =>
        a.appointment_date >= todayManila &&
        UPCOMING_APPT_STATUSES.has(a.status),
    )

    return {
      assignedTodayCount: todayQueue.length,
      waitingCount: waiting.length,
      activeConsultations,
      completedTodayCount: completedToday.length,
      upcomingAppointments,
    }
  }, [todayQueue, appointments, todayManila])

  function getPatientName(entry: DoctorQueueRow): string {
    if (entry.entry_type === 'walk_in') {
      return entry.walkin_patient_name || 'Walk-in Patient'
    }
    return entry.patient?.full_name || 'Registered Patient'
  }

  if (!profile) {
    return null
  }

  return (
    <DoctorLayout
      pageTitle="Doctor Dashboard"
      pageSubtitle={`Assigned consultations and schedule (${formatClinicDate(todayManila)} · ${CLINIC_TIMEZONE}).`}
    >
      <div className="space-y-6">
        {/* Welcome Banner */}
        <section className="flex flex-col justify-between gap-5 rounded-2xl bg-brand p-6 text-white shadow-md sm:flex-row sm:items-center sm:p-8">
          <div>
            <p className="text-xs font-bold tracking-widest text-white/80 uppercase">
              Doctor Consultation Desk
            </p>
            <h2 className="mt-2 text-2xl font-extrabold sm:text-3xl">
              Welcome, Dr. {profile.full_name}
            </h2>
            <p className="mt-2 max-w-xl text-sm text-white/90">
              Review patients assigned to you today, record consultation notes,
              and update consultation statuses in real time.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link to="/doctor/queue">
              <Button
                variant="secondary"
                className="bg-white text-brand hover:bg-brand-soft hover:text-brand-dark"
                leftIcon={<ClipboardList className="h-4 w-4" />}
              >
                Open Assigned Queue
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

        {/* Live Consultation KPI Cards */}
        <section
          className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
          aria-label="Consultation Statistics"
        >
          {loading ? (
            Array.from({ length: 4 }).map((_, idx) => (
              <div
                key={idx}
                className="h-36 animate-pulse rounded-xl border border-line bg-surface p-5"
              >
                <div className="h-10 w-10 rounded-lg bg-brand-soft" />
                <div className="mt-4 h-3 w-28 rounded bg-line" />
                <div className="mt-2 h-7 w-14 rounded bg-line" />
              </div>
            ))
          ) : (
            <>
              <StatCard
                label="Assigned Queue Today"
                value={stats.assignedTodayCount}
                subtitle={`${stats.waitingCount} currently waiting`}
                icon={<Users className="h-5 w-5" />}
              />
              <StatCard
                label="Currently Serving"
                value={stats.activeConsultations.length}
                subtitle="Serving or in progress"
                icon={<Stethoscope className="h-5 w-5" />}
              />
              <StatCard
                label="Completed Today"
                value={stats.completedTodayCount}
                subtitle={`Date: ${todayManila}`}
                icon={<CheckCircle2 className="h-5 w-5" />}
              />
              <StatCard
                label="Upcoming Appointments"
                value={stats.upcomingAppointments.length}
                subtitle="Assigned from today onward"
                icon={<CalendarCheck className="h-5 w-5" />}
              />
            </>
          )}
        </section>

        {/* Currently Serving Consultations & Quick Navigation */}
        <section className="grid gap-6 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader
              title="Currently Serving & In-Progress Consultations"
              description="Your active assigned patients in today's queue"
              action={
                <Link
                  to="/doctor/queue"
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
              ) : stats.activeConsultations.length === 0 ? (
                <div className="rounded-xl border border-dashed border-line bg-canvas/50 p-6 text-center">
                  <Stethoscope className="mx-auto h-7 w-7 text-muted/60" />
                  <p className="mt-2 text-sm font-semibold text-ink">
                    No active consultations right now
                  </p>
                  <p className="mt-1 text-xs text-muted">
                    Open your Assigned Queue to start serving your next waiting
                    patient.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {stats.activeConsultations.map((entry) => (
                    <div
                      key={entry.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-brand/20 bg-brand-soft/40 px-4 py-3.5"
                    >
                      <div className="flex items-center gap-3">
                        <span className="rounded-lg bg-brand px-3 py-1.5 text-sm font-extrabold text-white">
                          {entry.queue_number}
                        </span>
                        <div>
                          <p className="text-sm font-bold text-ink">
                            {getPatientName(entry)}
                          </p>
                          <p className="text-xs text-muted">
                            {entry.services?.name ?? 'Clinic Service'} ·{' '}
                            {entry.entry_type === 'walk_in'
                              ? 'Walk-in'
                              : 'Appointment'}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2.5">
                        <StatusBadge status={entry.status} />
                        <Link to="/doctor/queue">
                          <Button variant="secondary" size="sm">
                            Open
                          </Button>
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader
              title="Quick Navigation"
              description="Jump directly to doctor workspaces"
            />
            <CardContent className="space-y-2.5">
              <Link
                to="/doctor/queue"
                className="flex items-center justify-between rounded-xl border border-line p-3.5 transition-colors hover:border-brand/30 hover:bg-brand-soft/60"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-soft text-brand">
                    <ClipboardList className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-ink">
                      Assigned Queue
                    </p>
                    <p className="text-xs text-muted">
                      Start, add notes, and complete
                    </p>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 text-muted" />
              </Link>

              <Link
                to="/doctor/appointments"
                className="flex items-center justify-between rounded-xl border border-line p-3.5 transition-colors hover:border-brand/30 hover:bg-brand-soft/60"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-soft text-brand">
                    <CalendarCheck className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-ink">
                      Assigned Appointments
                    </p>
                    <p className="text-xs text-muted">
                      Upcoming &amp; scheduled patients
                    </p>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 text-muted" />
              </Link>

              <Link
                to="/doctor/history"
                className="flex items-center justify-between rounded-xl border border-line p-3.5 transition-colors hover:border-brand/30 hover:bg-brand-soft/60"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-soft text-brand">
                    <History className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-ink">
                      Consultation History
                    </p>
                    <p className="text-xs text-muted">
                      Completed visits &amp; saved notes
                    </p>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 text-muted" />
              </Link>
            </CardContent>
          </Card>
        </section>

        {/* Today's Assigned Queue & Upcoming Appointments */}
        <section className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader
              title="Today's Assigned Patients"
              description="FIFO queue tickets assigned to you today"
              action={
                <Link
                  to="/doctor/queue"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline"
                >
                  View all
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              }
            />
            <CardContent>
              {loading ? (
                <div className="space-y-3 animate-pulse">
                  <div className="h-12 rounded-lg bg-canvas" />
                  <div className="h-12 rounded-lg bg-canvas" />
                </div>
              ) : todayQueue.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted">
                  No patients have been assigned to your queue today yet.
                </p>
              ) : (
                <div className="divide-y divide-line">
                  {todayQueue.slice(0, 6).map((entry) => (
                    <div
                      key={entry.id}
                      className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                    >
                      <div className="flex items-center gap-3">
                        <span className="rounded-md bg-brand-soft px-2.5 py-1 text-xs font-extrabold text-brand">
                          {entry.queue_number}
                        </span>
                        <div>
                          <p className="text-sm font-semibold text-ink">
                            {getPatientName(entry)}
                          </p>
                          <p className="text-xs text-muted">
                            {entry.services?.name ?? 'Clinic Service'}
                          </p>
                        </div>
                      </div>
                      <StatusBadge status={entry.status} />
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader
              title="Upcoming Assigned Appointments"
              description="Scheduled visits assigned to you from today onward"
              action={
                <Link
                  to="/doctor/appointments"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline"
                >
                  View all
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              }
            />
            <CardContent>
              {loading ? (
                <div className="space-y-3 animate-pulse">
                  <div className="h-12 rounded-lg bg-canvas" />
                  <div className="h-12 rounded-lg bg-canvas" />
                </div>
              ) : stats.upcomingAppointments.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted">
                  No upcoming appointments assigned to you.
                </p>
              ) : (
                <div className="divide-y divide-line">
                  {stats.upcomingAppointments.slice(0, 6).map((appt) => (
                    <div
                      key={appt.id}
                      className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                    >
                      <div>
                        <p className="text-sm font-semibold text-ink">
                          {appt.patient?.full_name ?? 'Registered Patient'}
                        </p>
                        <p className="text-xs text-muted">
                          {appt.services?.name ?? 'Clinic Service'}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-muted">
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="h-3 w-3 text-brand" />
                            {formatClinicDate(appt.appointment_date)}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3 w-3 text-brand" />
                            {formatClinicTime(appt.appointment_time)}
                          </span>
                        </div>
                      </div>
                      <StatusBadge status={appt.status} />
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </section>
      </div>
    </DoctorLayout>
  )
}
