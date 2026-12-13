import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  CalendarCheck,
  CheckCircle2,
  Clock,
  Hourglass,
  Stethoscope,
} from 'lucide-react'
import { PatientLayout } from '../../components/layout/PatientLayout'
import { Button } from '../../components/ui/Button'
import { Card, CardContent, CardHeader } from '../../components/ui/Card'
import { StatCard } from '../../components/ui/StatCard'
import { StatusBadge } from '../../components/ui/StatusBadge'
import { useAuth } from '../../contexts/auth-context'
import {
  formatClinicDate,
  formatClinicTime,
  getClinicTodayISO,
} from '../../lib/clinic-time'
import { supabase } from '../../lib/supabase'
import type { Appointment, Service } from '../../types/database'

interface PatientAppointmentRow extends Appointment {
  services: {
    id: string
    name: string
    duration_minutes: number
    is_active: boolean
  } | null
}

const ACTIVE_UPCOMING_STATUSES: ReadonlySet<Appointment['status']> = new Set([
  'pending',
  'confirmed',
  'checked_in',
  'in_progress',
])

export function PatientDashboardPage() {
  const { profile } = useAuth()
  const [appointments, setAppointments] = useState<PatientAppointmentRow[]>([])
  const [services, setServices] = useState<Service[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!supabase || !profile) {
      return
    }

    const client = supabase
    const patientId = profile.id
    let cancelled = false

    async function loadDashboardData() {
      setLoading(true)
      setError(null)

      const [apptResult, servicesResult] = await Promise.all([
        client
          .from('appointments')
          .select(
            'id, patient_id, service_id, doctor_id, appointment_date, appointment_time, status, notes, cancelled_reason, cancelled_by, cancelled_at, created_at, updated_at, services(id, name, duration_minutes, is_active)',
          )
          .eq('patient_id', patientId)
          .order('appointment_date', { ascending: true })
          .order('appointment_time', { ascending: true }),
        client
          .from('services')
          .select(
            'id, name, description, duration_minutes, is_active, created_at, updated_at',
          )
          .eq('is_active', true)
          .order('name', { ascending: true }),
      ])

      if (cancelled) return

      if (apptResult.error || servicesResult.error) {
        setError(
          'Some dashboard data could not be loaded. Please refresh the page or try again shortly.',
        )
      }

      if (apptResult.data) {
        setAppointments(apptResult.data as unknown as PatientAppointmentRow[])
      }
      if (servicesResult.data) {
        setServices(servicesResult.data as Service[])
      }

      setLoading(false)
    }

    void loadDashboardData()

    return () => {
      cancelled = true
    }
  }, [profile])

  const stats = useMemo(() => {
    const todayISO = getClinicTodayISO()

    const upcoming = appointments.filter(
      (a) =>
        a.appointment_date >= todayISO && ACTIVE_UPCOMING_STATUSES.has(a.status),
    )
    const pendingCount = appointments.filter((a) => a.status === 'pending').length
    const completedCount = appointments.filter(
      (a) => a.status === 'completed',
    ).length
    const nextAppointment = upcoming[0] ?? null

    return {
      upcomingCount: upcoming.length,
      pendingCount,
      completedCount,
      nextAppointment,
    }
  }, [appointments])

  if (!profile) {
    return null
  }

  return (
    <PatientLayout
      pageTitle="Patient Dashboard"
      pageSubtitle="Overview of your clinic appointments, services, and queue."
    >
      <div className="space-y-6">
        {/* Welcome Hero */}
        <section className="flex flex-col justify-between gap-5 rounded-2xl bg-brand p-6 text-white shadow-md sm:flex-row sm:items-center sm:p-8">
          <div>
            <p className="text-xs font-bold tracking-widest text-white/80 uppercase">
              Welcome to CareQueue
            </p>
            <h2 className="mt-2 text-2xl font-extrabold sm:text-3xl">
              Hello, {profile.full_name}
            </h2>
            <p className="mt-2 max-w-xl text-sm text-white/90">
              View available clinic services, check operating hours, and track
              your upcoming outpatient appointments.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link to="/patient/services">
              <Button
                variant="secondary"
                className="bg-white text-brand hover:bg-brand-soft hover:text-brand-dark"
                leftIcon={<Stethoscope className="h-4 w-4" />}
              >
                Explore Services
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

        {/* Live Appointment Statistics */}
        <section
          className="grid gap-4 sm:grid-cols-3"
          aria-label="Appointment Statistics"
        >
          {loading ? (
            Array.from({ length: 3 }).map((_, idx) => (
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
                label="Upcoming Appointments"
                value={stats.upcomingCount}
                subtitle="Scheduled from today onward"
                icon={<CalendarCheck className="h-5 w-5" />}
              />
              <StatCard
                label="Pending Appointments"
                value={stats.pendingCount}
                subtitle="Awaiting clinic confirmation"
                icon={<Hourglass className="h-5 w-5" />}
              />
              <StatCard
                label="Completed Visits"
                value={stats.completedCount}
                subtitle="Finished consultations"
                icon={<CheckCircle2 className="h-5 w-5" />}
              />
            </>
          )}
        </section>

        {/* Next Scheduled Appointment & Quick Navigation */}
        <section className="grid gap-6 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader
              title="Next Scheduled Appointment"
              description="Your earliest upcoming visit (Asia/Manila time)"
              action={
                <Link
                  to="/patient/appointments"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline"
                >
                  My Appointments
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              }
            />
            <CardContent>
              {loading ? (
                <div className="space-y-3 animate-pulse">
                  <div className="h-5 w-48 rounded bg-line" />
                  <div className="h-4 w-64 rounded bg-line" />
                </div>
              ) : stats.nextAppointment ? (
                <div className="flex flex-col justify-between gap-4 rounded-xl border border-line bg-canvas/60 p-5 sm:flex-row sm:items-center">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="text-base font-bold text-ink">
                        {stats.nextAppointment.services?.name ?? 'Clinic Service'}
                      </h4>
                      {stats.nextAppointment.services?.is_active === false && (
                        <span className="rounded-md bg-stone-100 px-2 py-0.5 text-[11px] font-medium text-muted">
                          Inactive Service
                        </span>
                      )}
                      <StatusBadge status={stats.nextAppointment.status} />
                    </div>
                    <div className="flex flex-wrap items-center gap-4 text-xs text-muted">
                      <span className="inline-flex items-center gap-1.5 font-medium text-ink">
                        <Calendar className="h-3.5 w-3.5 text-brand" />
                        {formatClinicDate(stats.nextAppointment.appointment_date)}
                      </span>
                      <span className="inline-flex items-center gap-1.5 font-medium text-ink">
                        <Clock className="h-3.5 w-3.5 text-brand" />
                        {formatClinicTime(stats.nextAppointment.appointment_time)}
                      </span>
                    </div>
                    {stats.nextAppointment.notes && (
                      <p className="text-xs text-muted">
                        Notes: {stats.nextAppointment.notes}
                      </p>
                    )}
                  </div>
                  <Link to="/patient/appointments">
                    <Button variant="secondary" size="sm">
                      View Details
                    </Button>
                  </Link>
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-line bg-canvas/50 p-6 text-center">
                  <Calendar className="mx-auto h-8 w-8 text-muted/60" />
                  <p className="mt-2 text-sm font-semibold text-ink">
                    No upcoming appointments yet
                  </p>
                  <p className="mt-1 text-xs text-muted">
                    Browse available clinic services and operating hours to plan
                    your next visit.
                  </p>
                  <div className="mt-4">
                    <Link to="/patient/services">
                      <Button variant="secondary" size="sm">
                        View Clinic Services
                      </Button>
                    </Link>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader
              title="Quick Navigation"
              description="Jump directly to patient modules"
            />
            <CardContent className="space-y-2.5">
              <Link
                to="/patient/services"
                className="flex items-center justify-between rounded-xl border border-line p-3.5 transition-colors hover:border-brand/30 hover:bg-brand-soft/60"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-soft text-brand">
                    <Stethoscope className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-ink">
                      Services &amp; Schedules
                    </p>
                    <p className="text-xs text-muted">
                      Active offerings &amp; clinic hours
                    </p>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 text-muted" />
              </Link>

              <Link
                to="/patient/appointments"
                className="flex items-center justify-between rounded-xl border border-line p-3.5 transition-colors hover:border-brand/30 hover:bg-brand-soft/60"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-soft text-brand">
                    <CalendarCheck className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-ink">
                      My Appointments
                    </p>
                    <p className="text-xs text-muted">
                      Book, view, and cancel appointments
                    </p>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 text-muted" />
              </Link>

              <Link
                to="/patient/queue"
                className="flex items-center justify-between rounded-xl border border-line p-3.5 transition-colors hover:border-brand/30 hover:bg-brand-soft/60"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-soft text-brand">
                    <Clock className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-ink">
                      Queue Monitor
                    </p>
                    <p className="text-xs text-muted">
                      Check your queue number &amp; status
                    </p>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 text-muted" />
              </Link>
            </CardContent>
          </Card>
        </section>

        {/* Available Clinic Services Preview */}
        <Card>
          <CardHeader
            title="Available Clinic Services"
            description="Active outpatient services currently offered by the clinic"
            action={
              <Link
                to="/patient/services"
                className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline"
              >
                View all services &amp; schedules
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            }
          />
          <CardContent>
            {loading ? (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {Array.from({ length: 3 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="h-32 animate-pulse rounded-xl border border-line p-4"
                  >
                    <div className="h-4 w-36 rounded bg-line" />
                    <div className="mt-3 h-3 w-full rounded bg-line" />
                    <div className="mt-2 h-3 w-2/3 rounded bg-line" />
                  </div>
                ))}
              </div>
            ) : services.length === 0 ? (
              <p className="text-sm text-muted">
                No active clinic services are currently listed.
              </p>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {services.map((service) => (
                  <div
                    key={service.id}
                    className="flex flex-col justify-between rounded-xl border border-line p-4 transition-colors hover:border-brand/30"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h4 className="text-sm font-bold text-ink">
                          {service.name}
                        </h4>
                        <StatusBadge status="active" label="Available" />
                      </div>
                      <p className="mt-2 text-xs leading-relaxed text-muted">
                        {service.description || 'Standard clinic consultation.'}
                      </p>
                    </div>
                    <p className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-brand">
                      <Clock className="h-3.5 w-3.5" />
                      {service.duration_minutes} mins
                    </p>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </PatientLayout>
  )
}
