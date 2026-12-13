import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertCircle,
  Calendar,
  Clock,
  FileText,
  RefreshCw,
} from 'lucide-react'
import { DoctorLayout } from '../../components/layout/DoctorLayout'
import { Button } from '../../components/ui/Button'
import { Card, CardContent, CardHeader } from '../../components/ui/Card'
import { StatusBadge } from '../../components/ui/StatusBadge'
import { useAuth } from '../../contexts/auth-context'
import {
  CLINIC_TIMEZONE,
  formatClinicDate,
  formatClinicTime,
  getClinicTodayISO,
} from '../../lib/clinic-time'
import { supabase } from '../../lib/supabase'
import type { Appointment } from '../../types/database'

interface DoctorAppointmentRow extends Appointment {
  patient: { id: string; full_name: string; username: string } | null
  services: { id: string; name: string; duration_minutes: number } | null
}

type DoctorAppointmentFilter = 'upcoming' | 'in_progress' | 'completed' | 'all'

const UPCOMING_STATUSES: ReadonlySet<Appointment['status']> = new Set([
  'pending',
  'confirmed',
  'checked_in',
  'in_progress',
])

export function DoctorAppointmentsPage() {
  const { profile } = useAuth()
  const [appointments, setAppointments] = useState<DoctorAppointmentRow[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [filter, setFilter] = useState<DoctorAppointmentFilter>('upcoming')

  const todayManila = getClinicTodayISO()

  const loadAppointments = useCallback(
    async (isRefresh = false) => {
      if (!supabase || !profile) return

      if (isRefresh) {
        setRefreshing(true)
      } else {
        setLoading(true)
      }
      setError(null)

      const { data, error: fetchError } = await supabase
        .from('appointments')
        .select(
          'id, patient_id, service_id, doctor_id, appointment_date, appointment_time, status, notes, cancelled_reason, cancelled_by, cancelled_at, created_at, updated_at, patient:profiles!appointments_patient_id_fkey(id, full_name, username), services(id, name, duration_minutes)',
        )
        .eq('doctor_id', profile.id)
        .order('appointment_date', { ascending: true })
        .order('appointment_time', { ascending: true })

      if (fetchError) {
        setError(
          'Unable to load your assigned appointments. Please refresh and try again.',
        )
      } else if (data) {
        setAppointments(data as unknown as DoctorAppointmentRow[])
      }

      setLoading(false)
      setRefreshing(false)
    },
    [profile],
  )

  useEffect(() => {
    let active = true
    void (async () => {
      if (active) {
        await loadAppointments(false)
      }
    })()
    return () => {
      active = false
    }
  }, [loadAppointments])

  const categorized = useMemo(() => {
    const upcoming = appointments.filter(
      (a) =>
        a.appointment_date >= todayManila && UPCOMING_STATUSES.has(a.status),
    )
    const inProgress = appointments.filter((a) => a.status === 'in_progress')
    const completed = appointments
      .filter((a) => a.status === 'completed')
      .slice()
      .reverse()

    return {
      upcoming,
      in_progress: inProgress,
      completed,
      all: appointments,
    }
  }, [appointments, todayManila])

  const visibleAppointments = categorized[filter]

  const tabs: {
    key: DoctorAppointmentFilter
    label: string
    count: number
  }[] = [
    { key: 'upcoming', label: 'Upcoming', count: categorized.upcoming.length },
    {
      key: 'in_progress',
      label: 'In Progress',
      count: categorized.in_progress.length,
    },
    {
      key: 'completed',
      label: 'Completed',
      count: categorized.completed.length,
    },
    { key: 'all', label: 'All', count: categorized.all.length },
  ]

  return (
    <DoctorLayout
      pageTitle="Assigned Appointments"
      pageSubtitle={`Scheduled patient appointments assigned to you (${CLINIC_TIMEZONE}).`}
    >
      <div className="space-y-6">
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
            title="My Assigned Appointments"
            description="Only appointments assigned to your doctor account are shown."
            action={
              <Button
                type="button"
                variant="outline"
                size="sm"
                loading={refreshing}
                onClick={() => void loadAppointments(true)}
                leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
              >
                Refresh
              </Button>
            }
          />
          <CardContent className="space-y-5">
            <div
              className="flex flex-wrap gap-2 border-b border-line pb-4"
              role="tablist"
              aria-label="Filter assigned appointments"
            >
              {tabs.map((tab) => {
                const isActive = filter === tab.key
                return (
                  <button
                    key={tab.key}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setFilter(tab.key)}
                    className={[
                      'inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer',
                      isActive
                        ? 'bg-brand text-white shadow-xs'
                        : 'bg-brand-soft/70 text-brand hover:bg-brand-soft',
                    ].join(' ')}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={
                        isActive
                          ? 'rounded-full bg-white/20 px-2 py-0.5 text-[11px] font-bold'
                          : 'rounded-full bg-white px-2 py-0.5 text-[11px] font-bold text-brand'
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
                  <div key={idx} className="h-16 rounded-xl bg-canvas" />
                ))}
              </div>
            ) : visibleAppointments.length === 0 ? (
              <div className="rounded-xl border border-dashed border-line bg-canvas/50 p-8 text-center">
                <Calendar className="mx-auto h-8 w-8 text-muted/60" />
                <p className="mt-2 text-sm font-semibold text-ink">
                  No matching assigned appointments
                </p>
                <p className="mt-1 text-xs text-muted">
                  Appointments assigned to you by clinic staff will appear here.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[740px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-line bg-canvas/70 text-xs font-bold tracking-wide text-muted uppercase">
                      <th className="px-4 py-3">Patient</th>
                      <th className="px-4 py-3">Service</th>
                      <th className="px-4 py-3">Date &amp; Time</th>
                      <th className="px-4 py-3">Patient Notes</th>
                      <th className="px-4 py-3 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {visibleAppointments.map((appt) => (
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
                        <td className="px-4 py-3.5 align-top text-xs text-muted">
                          {appt.notes ? (
                            <span className="inline-flex items-start gap-1.5 max-w-xs">
                              <FileText className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                              <span>{appt.notes}</span>
                            </span>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="px-4 py-3.5 align-top text-right">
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
    </DoctorLayout>
  )
}
