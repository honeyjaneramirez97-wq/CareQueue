import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertCircle,
  ArrowRight,
  BarChart3,
  CalendarCheck,
  CalendarClock,
  Clock,
  Stethoscope,
  UserCheck,
  Users,
} from 'lucide-react'
import { AdminLayout } from '../../components/layout/AdminLayout'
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
import type {
  Appointment,
  DailyQueueSummary,
  Profile,
} from '../../types/database'

interface RecentAppointmentRow extends Appointment {
  patient: { full_name: string } | null
  services: { name: string } | null
}

export function AdminDashboardPage() {
  const { profile } = useAuth()
  const [profiles, setProfiles] = useState<Pick<Profile, 'id' | 'role' | 'status'>[]>([])
  const [todayAppointmentsCount, setTodayAppointmentsCount] = useState(0)
  const [recentAppointments, setRecentAppointments] = useState<
    RecentAppointmentRow[]
  >([])
  const [queueSummary, setQueueSummary] = useState<DailyQueueSummary | null>(
    null,
  )
  const [activeServicesCount, setActiveServicesCount] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const todayManila = getClinicTodayISO()

  useEffect(() => {
    if (!supabase || !profile) return

    const client = supabase
    let cancelled = false

    async function loadAdminOverview() {
      setLoading(true)
      setError(null)

      const [
        profilesRes,
        todayApptsRes,
        recentApptsRes,
        queueSummaryRes,
        servicesRes,
      ] = await Promise.all([
        client.from('profiles').select('id, role, status'),
        client
          .from('appointments')
          .select('id', { count: 'exact', head: true })
          .eq('appointment_date', todayManila),
        client
          .from('appointments')
          .select(
            'id, patient_id, service_id, doctor_id, appointment_date, appointment_time, status, notes, cancelled_reason, cancelled_by, cancelled_at, created_at, updated_at, patient:profiles!appointments_patient_id_fkey(full_name), services(name)',
          )
          .order('created_at', { ascending: false })
          .limit(8),
        client.rpc('get_daily_queue_summary', { p_queue_date: todayManila }),
        client
          .from('services')
          .select('id', { count: 'exact', head: true })
          .eq('is_active', true),
      ])

      if (cancelled) return

      if (
        profilesRes.error ||
        todayApptsRes.error ||
        recentApptsRes.error ||
        queueSummaryRes.error ||
        servicesRes.error
      ) {
        setError(
          'Some clinic overview metrics could not be loaded. Please refresh and try again.',
        )
      }

      if (profilesRes.data) {
        setProfiles(
          profilesRes.data as Pick<Profile, 'id' | 'role' | 'status'>[],
        )
      }
      setTodayAppointmentsCount(todayApptsRes.count ?? 0)
      if (recentApptsRes.data) {
        setRecentAppointments(
          recentApptsRes.data as unknown as RecentAppointmentRow[],
        )
      }
      if (queueSummaryRes.data && Array.isArray(queueSummaryRes.data)) {
        setQueueSummary((queueSummaryRes.data[0] as DailyQueueSummary) ?? null)
      }
      setActiveServicesCount(servicesRes.count ?? 0)

      setLoading(false)
    }

    void loadAdminOverview()

    return () => {
      cancelled = true
    }
  }, [profile, todayManila])

  const userCounts = useMemo(() => {
    const patients = profiles.filter((p) => p.role === 'patient').length
    const staff = profiles.filter((p) => p.role === 'staff').length
    const doctors = profiles.filter((p) => p.role === 'doctor').length
    const activeTotal = profiles.filter((p) => p.status === 'active').length
    return { patients, staff, doctors, activeTotal }
  }, [profiles])

  if (!profile) {
    return null
  }

  return (
    <AdminLayout
      pageTitle="Administrator Dashboard"
      pageSubtitle={`Clinic-wide administration overview (${formatClinicDate(todayManila)} · ${CLINIC_TIMEZONE}).`}
    >
      <div className="space-y-6">
        {/* Welcome Hero */}
        <section className="flex flex-col justify-between gap-5 rounded-2xl bg-brand p-6 text-white shadow-md sm:flex-row sm:items-center sm:p-8">
          <div>
            <p className="text-xs font-bold tracking-widest text-white/80 uppercase">
              Administration Portal
            </p>
            <h2 className="mt-2 text-2xl font-extrabold sm:text-3xl">
              Welcome, {profile.full_name}
            </h2>
            <p className="mt-2 max-w-xl text-sm text-white/90">
              Manage system accounts, clinic services, weekly operating
              schedules, and operational reports across CareQueue.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link to="/admin/users">
              <Button
                variant="secondary"
                className="bg-white text-brand hover:bg-brand-soft hover:text-brand-dark"
                leftIcon={<Users className="h-4 w-4" />}
              >
                Manage Users
              </Button>
            </Link>
            <Link to="/admin/reports">
              <Button
                variant="outline"
                className="border-white/40 bg-white/10 text-white hover:bg-white/20 hover:border-white/60"
                leftIcon={<BarChart3 className="h-4 w-4" />}
              >
                View Reports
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

        {/* Live Clinic-Wide KPI Cards */}
        <section
          className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
          aria-label="Clinic Overview Statistics"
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
                label="Total Patients"
                value={userCounts.patients}
                subtitle={`${userCounts.activeTotal} active users overall`}
                icon={<Users className="h-5 w-5" />}
              />
              <StatCard
                label="Clinic Staff"
                value={userCounts.staff}
                subtitle="Reception & queue accounts"
                icon={<UserCheck className="h-5 w-5" />}
              />
              <StatCard
                label="Doctors"
                value={userCounts.doctors}
                subtitle={`${activeServicesCount} active clinic services`}
                icon={<Stethoscope className="h-5 w-5" />}
              />
              <StatCard
                label="Today's Appointments"
                value={todayAppointmentsCount}
                subtitle={`Scheduled for ${todayManila}`}
                icon={<CalendarCheck className="h-5 w-5" />}
              />
              <StatCard
                label="Today's Waiting Queue"
                value={queueSummary?.waiting_count ?? 0}
                subtitle={
                  queueSummary?.currently_serving
                    ? `Serving: ${queueSummary.currently_serving}`
                    : 'No active ticket serving'
                }
                icon={<Clock className="h-5 w-5" />}
              />
              <StatCard
                label="Completed Queue Today"
                value={queueSummary?.completed_count ?? 0}
                subtitle={
                  queueSummary?.next_in_queue
                    ? `Next in queue: ${queueSummary.next_in_queue}`
                    : 'Queue clear'
                }
                icon={<BarChart3 className="h-5 w-5" />}
              />
            </>
          )}
        </section>

        {/* Recent Clinic Activity & Quick Navigation */}
        <section className="grid gap-6 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader
              title="Recent Clinic Activity"
              description="Latest patient appointment bookings across the clinic"
              action={
                <Link
                  to="/admin/reports"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline"
                >
                  Open Reports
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
              ) : recentAppointments.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted">
                  No appointment activity recorded yet.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[540px] border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-line bg-canvas/70 text-xs font-bold tracking-wide text-muted uppercase">
                        <th className="px-4 py-2.5">Patient</th>
                        <th className="px-4 py-2.5">Service</th>
                        <th className="px-4 py-2.5">Schedule</th>
                        <th className="px-4 py-2.5 text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {recentAppointments.map((appt) => (
                        <tr key={appt.id} className="hover:bg-canvas/40">
                          <td className="px-4 py-3 font-semibold text-ink">
                            {appt.patient?.full_name ?? 'Registered Patient'}
                          </td>
                          <td className="px-4 py-3 text-ink">
                            {appt.services?.name ?? 'Clinic Service'}
                          </td>
                          <td className="px-4 py-3 text-xs text-muted">
                            {formatClinicDate(appt.appointment_date)} ·{' '}
                            {formatClinicTime(appt.appointment_time)}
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

          <Card>
            <CardHeader
              title="Administration Modules"
              description="Quick shortcuts to system configuration"
            />
            <CardContent className="space-y-2.5">
              <Link
                to="/admin/users"
                className="flex items-center justify-between rounded-xl border border-line p-3.5 transition-colors hover:border-brand/30 hover:bg-brand-soft/60"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-soft text-brand">
                    <Users className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-ink">
                      User Management
                    </p>
                    <p className="text-xs text-muted">
                      Create Staff/Doctors &amp; toggle status
                    </p>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 text-muted" />
              </Link>

              <Link
                to="/admin/services"
                className="flex items-center justify-between rounded-xl border border-line p-3.5 transition-colors hover:border-brand/30 hover:bg-brand-soft/60"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-soft text-brand">
                    <Stethoscope className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-ink">
                      Clinic Services
                    </p>
                    <p className="text-xs text-muted">
                      Add, edit, or deactivate services
                    </p>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 text-muted" />
              </Link>

              <Link
                to="/admin/schedules"
                className="flex items-center justify-between rounded-xl border border-line p-3.5 transition-colors hover:border-brand/30 hover:bg-brand-soft/60"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-soft text-brand">
                    <CalendarClock className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-ink">
                      Operating Schedules
                    </p>
                    <p className="text-xs text-muted">
                      Configure weekly clinic hours
                    </p>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 text-muted" />
              </Link>

              <Link
                to="/admin/reports"
                className="flex items-center justify-between rounded-xl border border-line p-3.5 transition-colors hover:border-brand/30 hover:bg-brand-soft/60"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-soft text-brand">
                    <BarChart3 className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-ink">
                      Clinic Reports
                    </p>
                    <p className="text-xs text-muted">
                      Date-range metrics &amp; print view
                    </p>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 text-muted" />
              </Link>
            </CardContent>
          </Card>
        </section>
      </div>
    </AdminLayout>
  )
}
