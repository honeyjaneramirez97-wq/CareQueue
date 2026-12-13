import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertCircle,
  Calendar,
  Clock,
  RefreshCw,
  Stethoscope,
  Ticket,
  UserCheck,
} from 'lucide-react'
import { PatientLayout } from '../../components/layout/PatientLayout'
import { Button } from '../../components/ui/Button'
import { Card, CardContent, CardHeader } from '../../components/ui/Card'
import { StatusBadge } from '../../components/ui/StatusBadge'
import { useAuth } from '../../contexts/auth-context'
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

interface PatientQueueRow extends QueueEntry {
  services: {
    id: string
    name: string
    duration_minutes: number
    is_active: boolean
  } | null
}

interface ActiveDoctor {
  id: string
  full_name: string
}

const STATUS_GUIDANCE: Record<QueueStatus, string> = {
  waiting: 'You are in today’s queue. Please wait for clinic staff to call your ticket number.',
  serving: 'Your queue number has been called. Please proceed to the consultation desk.',
  in_progress: 'Your consultation is currently in progress.',
  completed: 'Your consultation for this queue ticket has been completed.',
  skipped: 'Your ticket was marked skipped. Please check in with clinic reception to be re-queued.',
  cancelled: 'This queue ticket has been cancelled.',
}

export function PatientQueuePage() {
  const { profile } = useAuth()
  const [entries, setEntries] = useState<PatientQueueRow[]>([])
  const [clinicSummary, setClinicSummary] = useState<DailyQueueSummary | null>(
    null,
  )
  const [doctorMap, setDoctorMap] = useState<Map<string, string>>(new Map())
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const todayManila = getClinicTodayISO()

  const loadQueueData = useCallback(
    async (isRefresh = false) => {
      if (!supabase || !profile) return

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
            'id, queue_date, queue_seq, queue_number, entry_type, appointment_id, patient_id, service_id, doctor_id, status, called_at, completed_at, created_at, updated_at, services(id, name, duration_minutes, is_active)',
          )
          .eq('patient_id', profile.id)
          .order('queue_date', { ascending: false })
          .order('queue_seq', { ascending: false })
          .limit(30),
        supabase.rpc('get_daily_queue_summary', {
          p_queue_date: todayManila,
        }),
        supabase.rpc('list_active_doctors'),
      ])

      if (entriesRes.error || summaryRes.error) {
        setError(
          'Unable to load your queue information right now. Please click Refresh to try again.',
        )
      }

      if (entriesRes.data) {
        setEntries(entriesRes.data as unknown as PatientQueueRow[])
      }

      if (summaryRes.data && Array.isArray(summaryRes.data)) {
        setClinicSummary((summaryRes.data[0] as DailyQueueSummary) ?? null)
      }

      if (doctorsRes.data && Array.isArray(doctorsRes.data)) {
        const map = new Map<string, string>()
        for (const doc of doctorsRes.data as ActiveDoctor[]) {
          map.set(doc.id, doc.full_name)
        }
        setDoctorMap(map)
      }

      setLoading(false)
      setRefreshing(false)
    },
    [profile, todayManila],
  )

  useEffect(() => {
    let active = true
    void (async () => {
      if (active) {
        await loadQueueData(false)
      }
    })()
    return () => {
      active = false
    }
  }, [loadQueueData])

  const todayEntries = useMemo(
    () =>
      entries
        .filter((e) => e.queue_date === todayManila)
        .sort((a, b) => a.queue_seq - b.queue_seq),
    [entries, todayManila],
  )

  const pastEntries = useMemo(
    () => entries.filter((e) => e.queue_date !== todayManila),
    [entries, todayManila],
  )

  if (!profile) {
    return null
  }

  return (
    <PatientLayout
      pageTitle="Queue Monitor"
      pageSubtitle={`View your personal queue tickets and today's clinic status (${formatClinicDate(todayManila)} · ${CLINIC_TIMEZONE}).`}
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

        {/* Section 1: Patient's Own Queue Tickets Today */}
        <Card>
          <CardHeader
            title="My Queue Ticket Today"
            description="Only queue entries belonging to your account are shown here."
            action={
              <Button
                type="button"
                variant="outline"
                size="sm"
                loading={refreshing}
                onClick={() => void loadQueueData(true)}
                leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
              >
                {refreshing ? 'Refreshing...' : 'Refresh'}
              </Button>
            }
          />
          <CardContent>
            {loading ? (
              <div className="space-y-3 animate-pulse">
                <div className="h-28 rounded-xl bg-canvas" />
              </div>
            ) : todayEntries.length === 0 ? (
              <div className="rounded-xl border border-dashed border-line bg-canvas/50 p-8 text-center">
                <Ticket className="mx-auto h-8 w-8 text-muted/60" />
                <p className="mt-2 text-sm font-semibold text-ink">
                  You have no active queue ticket for today
                </p>
                <p className="mt-1 max-w-md mx-auto text-xs text-muted">
                  Queue numbers are issued when clinic staff check in your
                  confirmed appointment for today.
                </p>
                <div className="mt-4">
                  <Link to="/patient/appointments">
                    <Button variant="secondary" size="sm">
                      View My Appointments
                    </Button>
                  </Link>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                {todayEntries.map((entry) => {
                  const doctorName = entry.doctor_id
                    ? doctorMap.get(entry.doctor_id) ?? null
                    : null

                  return (
                    <article
                      key={entry.id}
                      className="flex flex-col justify-between gap-5 rounded-2xl border border-brand/20 bg-brand-soft/40 p-5 sm:flex-row sm:items-center"
                    >
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <StatusBadge status={entry.status} />
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-muted">
                            <Calendar className="h-3.5 w-3.5 text-brand" />
                            {formatClinicDate(entry.queue_date)}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-base font-bold text-ink">
                            {entry.services?.name ?? 'Clinic Service'}
                          </h3>
                          {entry.services?.is_active === false && (
                            <span className="rounded-md bg-stone-100 px-2 py-0.5 text-[11px] font-medium text-muted">
                              Inactive Service
                            </span>
                          )}
                        </div>

                        {doctorName && (
                          <p className="inline-flex items-center gap-1.5 text-xs font-medium text-ink">
                            <UserCheck className="h-3.5 w-3.5 text-brand" />
                            Assigned Doctor: Dr. {doctorName}
                          </p>
                        )}

                        <p className="text-xs text-muted">
                          {STATUS_GUIDANCE[entry.status]}
                        </p>
                      </div>

                      <div className="shrink-0 rounded-2xl border border-brand/20 bg-surface px-6 py-4 text-center shadow-xs">
                        <p className="text-[10px] font-bold tracking-widest text-muted uppercase">
                          Your Queue No.
                        </p>
                        <p className="mt-1 text-4xl font-extrabold text-brand">
                          {entry.queue_number}
                        </p>
                      </div>
                    </article>
                  )
                })}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Section 2: Clinic-Wide Anonymized Queue Overview (clearly distinct from personal ticket) */}
        <Card>
          <CardHeader
            title="Clinic-Wide Queue Board (Today)"
            description="Anonymized clinic-wide summary — does not display other patients' information."
          />
          <CardContent>
            {loading ? (
              <div className="grid gap-4 sm:grid-cols-4 animate-pulse">
                {Array.from({ length: 4 }).map((_, idx) => (
                  <div key={idx} className="h-24 rounded-xl bg-canvas" />
                ))}
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-xl border border-brand/20 bg-brand-soft/60 p-4 text-center">
                  <p className="text-[11px] font-bold tracking-wider text-muted uppercase">
                    Now Serving
                  </p>
                  <p className="mt-1.5 text-2xl font-extrabold text-brand">
                    {clinicSummary?.currently_serving ?? 'None'}
                  </p>
                </div>

                <div className="rounded-xl border border-line bg-canvas/60 p-4 text-center">
                  <p className="text-[11px] font-bold tracking-wider text-muted uppercase">
                    Next Ticket
                  </p>
                  <p className="mt-1.5 text-2xl font-extrabold text-ink">
                    {clinicSummary?.next_in_queue ?? 'None'}
                  </p>
                </div>

                <div className="rounded-xl border border-line bg-canvas/60 p-4 text-center">
                  <p className="text-[11px] font-bold tracking-wider text-muted uppercase">
                    Clinic Waiting
                  </p>
                  <p className="mt-1.5 text-2xl font-extrabold text-amber-700">
                    {clinicSummary?.waiting_count ?? 0}
                  </p>
                </div>

                <div className="rounded-xl border border-line bg-canvas/60 p-4 text-center">
                  <p className="text-[11px] font-bold tracking-wider text-muted uppercase">
                    Completed Today
                  </p>
                  <p className="mt-1.5 text-2xl font-extrabold text-emerald-700">
                    {clinicSummary?.completed_count ?? 0}
                  </p>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Section 3: Patient's Past Queue Records */}
        <Card>
          <CardHeader
            title="My Previous Queue Records"
            description="Your past clinic queue tickets"
          />
          <CardContent>
            {loading ? (
              <div className="space-y-3 animate-pulse">
                <div className="h-12 rounded-lg bg-canvas" />
                <div className="h-12 rounded-lg bg-canvas" />
              </div>
            ) : pastEntries.length === 0 ? (
              <div className="rounded-xl border border-dashed border-line bg-canvas/50 p-6 text-center">
                <Clock className="mx-auto h-7 w-7 text-muted/60" />
                <p className="mt-2 text-sm font-semibold text-ink">
                  No previous queue records
                </p>
                <p className="mt-1 text-xs text-muted">
                  Your past queue tickets from previous clinic visits will
                  appear here.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[600px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-line bg-canvas/70 text-xs font-bold tracking-wide text-muted uppercase">
                      <th className="px-4 py-3">Queue No.</th>
                      <th className="px-4 py-3">Clinic Service</th>
                      <th className="px-4 py-3">Date</th>
                      <th className="px-4 py-3">Assigned Doctor</th>
                      <th className="px-4 py-3 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {pastEntries.map((entry) => {
                      const doctorName = entry.doctor_id
                        ? doctorMap.get(entry.doctor_id) ?? null
                        : null
                      return (
                        <tr key={entry.id} className="hover:bg-canvas/40">
                          <td className="px-4 py-3 font-extrabold text-brand">
                            {entry.queue_number}
                          </td>
                          <td className="px-4 py-3 text-ink">
                            <span className="inline-flex items-center gap-1.5">
                              <Stethoscope className="h-3.5 w-3.5 text-brand" />
                              {entry.services?.name ?? 'Clinic Service'}
                            </span>
                            {entry.services?.is_active === false && (
                              <span className="ml-2 rounded-md bg-stone-100 px-2 py-0.5 text-[11px] font-medium text-muted">
                                Inactive Service
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-xs text-ink">
                            {formatClinicDate(entry.queue_date)}
                          </td>
                          <td className="px-4 py-3 text-xs text-muted">
                            {doctorName ? `Dr. ${doctorName}` : '—'}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <StatusBadge status={entry.status} />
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
    </PatientLayout>
  )
}
