import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertCircle,
  BarChart3,
  CalendarCheck,
  CheckCircle2,
  Clock,
  Printer,
  RefreshCw,
  XCircle,
} from 'lucide-react'
import { AdminLayout } from '../../components/layout/AdminLayout'
import { Button } from '../../components/ui/Button'
import { Card, CardContent, CardHeader } from '../../components/ui/Card'
import { Input } from '../../components/ui/Input'
import { StatCard } from '../../components/ui/StatCard'
import {
  CLINIC_TIMEZONE,
  formatClinicDate,
  getClinicTodayISO,
} from '../../lib/clinic-time'
import { supabase } from '../../lib/supabase'
import type { Appointment, QueueEntry, Service } from '../../types/database'

type DatePreset = 'today' | '7d' | '30d' | 'custom'

function shiftISODate(baseISO: string, deltaDays: number): string {
  const [year, month, day] = baseISO.split('-').map(Number)
  const dt = new Date(Date.UTC(year, month - 1, day + deltaDays, 12, 0, 0))
  const y = dt.getUTCFullYear()
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0')
  const d = String(dt.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function computeAverageMinutes(pairs: Array<[string | null, string | null]>): {
  avgMinutes: number | null
  sampleCount: number
} {
  let totalMinutes = 0
  let count = 0

  for (const [startIso, endIso] of pairs) {
    if (!startIso || !endIso) continue
    const startMs = Date.parse(startIso)
    const endMs = Date.parse(endIso)
    if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs < startMs) {
      continue
    }
    totalMinutes += (endMs - startMs) / 60000
    count++
  }

  if (count === 0) {
    return { avgMinutes: null, sampleCount: 0 }
  }

  return {
    avgMinutes: Math.round(totalMinutes / count),
    sampleCount: count,
  }
}

export function AdminReportsPage() {
  const todayManila = getClinicTodayISO()

  const [preset, setPreset] = useState<DatePreset>('30d')
  const [startDate, setStartDate] = useState(() =>
    shiftISODate(todayManila, -29),
  )
  const [endDate, setEndDate] = useState(todayManila)

  const [appointments, setAppointments] = useState<
    Pick<Appointment, 'id' | 'service_id' | 'appointment_date' | 'status'>[]
  >([])
  const [queueEntries, setQueueEntries] = useState<
    Pick<
      QueueEntry,
      | 'id'
      | 'service_id'
      | 'entry_type'
      | 'status'
      | 'created_at'
      | 'called_at'
      | 'completed_at'
    >[]
  >([])
  const [services, setServices] = useState<
    Pick<Service, 'id' | 'name' | 'is_active'>[]
  >([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const invalidRange = Boolean(startDate && endDate && startDate > endDate)

  const loadReportData = useCallback(
    async (isRefresh = false) => {
      if (!supabase || !startDate || !endDate || startDate > endDate) return

      if (isRefresh) {
        setRefreshing(true)
      } else {
        setLoading(true)
      }
      setError(null)

      const [apptsRes, queueRes, servicesRes] = await Promise.all([
        supabase
          .from('appointments')
          .select('id, service_id, appointment_date, status')
          .gte('appointment_date', startDate)
          .lte('appointment_date', endDate),
        supabase
          .from('queue_entries')
          .select(
            'id, service_id, entry_type, status, created_at, called_at, completed_at',
          )
          .gte('queue_date', startDate)
          .lte('queue_date', endDate),
        supabase
          .from('services')
          .select('id, name, is_active')
          .order('name', { ascending: true }),
      ])

      if (apptsRes.error || queueRes.error || servicesRes.error) {
        setError(
          'Unable to generate report data for this range. Please try again.',
        )
      }

      if (apptsRes.data) {
        setAppointments(
          apptsRes.data as Pick<
            Appointment,
            'id' | 'service_id' | 'appointment_date' | 'status'
          >[],
        )
      }
      if (queueRes.data) {
        setQueueEntries(
          queueRes.data as Pick<
            QueueEntry,
            | 'id'
            | 'service_id'
            | 'entry_type'
            | 'status'
            | 'created_at'
            | 'called_at'
            | 'completed_at'
          >[],
        )
      }
      if (servicesRes.data) {
        setServices(
          servicesRes.data as Pick<Service, 'id' | 'name' | 'is_active'>[],
        )
      }

      setLoading(false)
      setRefreshing(false)
    },
    [startDate, endDate],
  )

  useEffect(() => {
    let active = true
    void (async () => {
      if (active) {
        await loadReportData(false)
      }
    })()
    return () => {
      active = false
    }
  }, [loadReportData])

  function applyPreset(nextPreset: Exclude<DatePreset, 'custom'>) {
    setPreset(nextPreset)
    if (nextPreset === 'today') {
      setStartDate(todayManila)
      setEndDate(todayManila)
    } else if (nextPreset === '7d') {
      setStartDate(shiftISODate(todayManila, -6))
      setEndDate(todayManila)
    } else if (nextPreset === '30d') {
      setStartDate(shiftISODate(todayManila, -29))
      setEndDate(todayManila)
    }
  }

  const metrics = useMemo(() => {
    const apptByStatus = {
      pending: appointments.filter((a) => a.status === 'pending').length,
      confirmed: appointments.filter((a) => a.status === 'confirmed').length,
      checked_in: appointments.filter((a) => a.status === 'checked_in').length,
      in_progress: appointments.filter((a) => a.status === 'in_progress').length,
      completed: appointments.filter((a) => a.status === 'completed').length,
      cancelled: appointments.filter((a) => a.status === 'cancelled').length,
    }

    const totalAppointments = appointments.length
    const completionRate =
      totalAppointments > 0
        ? Math.round((apptByStatus.completed / totalAppointments) * 100)
        : 0
    const cancellationRate =
      totalAppointments > 0
        ? Math.round((apptByStatus.cancelled / totalAppointments) * 100)
        : 0

    const queueStats = {
      total: queueEntries.length,
      walkIns: queueEntries.filter((q) => q.entry_type === 'walk_in').length,
      fromAppointments: queueEntries.filter(
        (q) => q.entry_type === 'appointment',
      ).length,
      waiting: queueEntries.filter((q) => q.status === 'waiting').length,
      activeServing: queueEntries.filter(
        (q) => q.status === 'serving' || q.status === 'in_progress',
      ).length,
      completed: queueEntries.filter((q) => q.status === 'completed').length,
      skipped: queueEntries.filter((q) => q.status === 'skipped').length,
      cancelled: queueEntries.filter((q) => q.status === 'cancelled').length,
    }

    const avgWait = computeAverageMinutes(
      queueEntries.map((q) => [q.created_at, q.called_at]),
    )
    const avgConsult = computeAverageMinutes(
      queueEntries.map((q) => [q.called_at, q.completed_at]),
    )

    const serviceBreakdown = services.map((svc) => {
      const svcAppts = appointments.filter((a) => a.service_id === svc.id)
      const svcCompleted = svcAppts.filter(
        (a) => a.status === 'completed',
      ).length
      const svcWalkIns = queueEntries.filter(
        (q) => q.service_id === svc.id && q.entry_type === 'walk_in',
      ).length
      return {
        id: svc.id,
        name: svc.name,
        isActive: svc.is_active,
        appointments: svcAppts.length,
        completedAppointments: svcCompleted,
        walkIns: svcWalkIns,
        totalVisits: svcAppts.length + svcWalkIns,
      }
    })

    return {
      apptByStatus,
      totalAppointments,
      completionRate,
      cancellationRate,
      queueStats,
      avgWait,
      avgConsult,
      serviceBreakdown,
    }
  }, [appointments, queueEntries, services])

  return (
    <AdminLayout
      pageTitle="Clinic Reports"
      pageSubtitle={`Operational appointment, queue, and service usage metrics (${CLINIC_TIMEZONE}).`}
    >
      <div className="space-y-6">
        {/* Date Range Controls (hidden when printing) */}
        <Card className="print:hidden">
          <CardHeader
            title="Report Period"
            description="Filter operational statistics by preset or custom date range"
            action={
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  onClick={() => window.print()}
                  leftIcon={<Printer className="h-4 w-4" />}
                >
                  Print Report
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  loading={refreshing}
                  disabled={invalidRange}
                  onClick={() => void loadReportData(true)}
                  leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
                >
                  Refresh
                </Button>
              </div>
            }
          />
          <CardContent className="space-y-4">
            <div className="flex flex-wrap gap-2">
              {(
                [
                  { key: 'today', label: 'Today' },
                  { key: '7d', label: 'Last 7 Days' },
                  { key: '30d', label: 'Last 30 Days' },
                ] as const
              ).map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => applyPreset(item.key)}
                  className={[
                    'rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer',
                    preset === item.key
                      ? 'bg-brand text-white shadow-xs'
                      : 'bg-brand-soft/70 text-brand hover:bg-brand-soft',
                  ].join(' ')}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <div className="grid gap-4 sm:grid-cols-2 max-w-lg">
              <Input
                id="report-start-date"
                type="date"
                label="Start Date"
                value={startDate}
                onChange={(e) => {
                  setPreset('custom')
                  setStartDate(e.target.value)
                }}
              />
              <Input
                id="report-end-date"
                type="date"
                label="End Date"
                value={endDate}
                onChange={(e) => {
                  setPreset('custom')
                  setEndDate(e.target.value)
                }}
              />
            </div>

            {invalidRange && (
              <p className="text-xs font-medium text-red-700" role="alert">
                End date must be on or after start date.
              </p>
            )}
          </CardContent>
        </Card>

        {/* Print Header (visible on print) */}
        <div className="hidden print:block print-avoid-break print-keep-with-next border-b-2 border-brand/25 pb-3 mb-4">
          <h1 className="text-xl font-extrabold text-brand">
            CareQueue Operational Report
          </h1>
          <p className="mt-1 text-xs font-medium text-muted">
            Reporting Period: {formatClinicDate(startDate)} –{' '}
            {formatClinicDate(endDate)} ({CLINIC_TIMEZONE})
          </p>
        </div>

        {error && (
          <div
            className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 print:hidden"
            role="alert"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
            <p>{error}</p>
          </div>
        )}

        {/* Headline KPIs */}
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 print:grid-cols-2 print:gap-3 print-avoid-break">
          {loading ? (
            Array.from({ length: 4 }).map((_, idx) => (
              <div
                key={idx}
                className="h-36 animate-pulse rounded-xl border border-line bg-surface p-5"
              />
            ))
          ) : (
            <>
              <StatCard
                label="Total Appointments"
                value={metrics.totalAppointments}
                subtitle={`${formatClinicDate(startDate)} – ${formatClinicDate(endDate)}`}
                icon={<CalendarCheck className="h-5 w-5" />}
              />
              <StatCard
                label="Completed Appointments"
                value={metrics.apptByStatus.completed}
                subtitle={`${metrics.completionRate}% completion rate`}
                icon={<CheckCircle2 className="h-5 w-5" />}
              />
              <StatCard
                label="Cancelled Appointments"
                value={metrics.apptByStatus.cancelled}
                subtitle={`${metrics.cancellationRate}% cancellation rate`}
                icon={<XCircle className="h-5 w-5" />}
              />
              <StatCard
                label="Total Queue Tickets"
                value={metrics.queueStats.total}
                subtitle={`${metrics.queueStats.walkIns} walk-ins · ${metrics.queueStats.fromAppointments} appointments`}
                icon={<BarChart3 className="h-5 w-5" />}
              />
            </>
          )}
        </section>

        {/* Appointment Status Breakdown & Queue Performance */}
        <section className="grid gap-6 lg:grid-cols-2 print:grid-cols-1 print:gap-4">
          <Card className="print-avoid-break">
            <CardHeader
              title="Appointments by Status"
              description="Distribution of appointment records in the selected period"
            />
            <CardContent>
              <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {[
                  { label: 'Pending', value: metrics.apptByStatus.pending },
                  { label: 'Confirmed', value: metrics.apptByStatus.confirmed },
                  {
                    label: 'Checked In',
                    value: metrics.apptByStatus.checked_in,
                  },
                  {
                    label: 'In Progress',
                    value: metrics.apptByStatus.in_progress,
                  },
                  { label: 'Completed', value: metrics.apptByStatus.completed },
                  { label: 'Cancelled', value: metrics.apptByStatus.cancelled },
                ].map((row) => (
                  <div
                    key={row.label}
                    className="rounded-xl border border-line bg-canvas/60 p-3.5"
                  >
                    <dt className="text-xs font-medium text-muted">
                      {row.label}
                    </dt>
                    <dd className="mt-1 text-2xl font-extrabold text-ink">
                      {loading ? '—' : row.value}
                    </dd>
                  </div>
                ))}
              </dl>
            </CardContent>
          </Card>

          <Card className="print-avoid-break">
            <CardHeader
              title="Queue Performance"
              description="Waiting and consultation durations calculated strictly from recorded timestamps"
            />
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-line bg-brand-soft/50 p-4">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-muted">
                    <Clock className="h-3.5 w-3.5 text-brand" />
                    Avg. Wait Time
                  </div>
                  <p className="mt-1.5 text-2xl font-extrabold text-brand">
                    {loading
                      ? '—'
                      : metrics.avgWait.avgMinutes !== null
                        ? `${metrics.avgWait.avgMinutes} min`
                        : '—'}
                  </p>
                  <p className="mt-0.5 text-[11px] text-muted">
                    {metrics.avgWait.sampleCount > 0
                      ? `Based on ${metrics.avgWait.sampleCount} called ticket${metrics.avgWait.sampleCount === 1 ? '' : 's'}`
                      : 'No called_at timestamps yet'}
                  </p>
                </div>

                <div className="rounded-xl border border-line bg-canvas/70 p-4">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-muted">
                    <Clock className="h-3.5 w-3.5 text-brand" />
                    Avg. Consultation
                  </div>
                  <p className="mt-1.5 text-2xl font-extrabold text-ink">
                    {loading
                      ? '—'
                      : metrics.avgConsult.avgMinutes !== null
                        ? `${metrics.avgConsult.avgMinutes} min`
                        : '—'}
                  </p>
                  <p className="mt-0.5 text-[11px] text-muted">
                    {metrics.avgConsult.sampleCount > 0
                      ? `Based on ${metrics.avgConsult.sampleCount} completed ticket${metrics.avgConsult.sampleCount === 1 ? '' : 's'}`
                      : 'No completed timestamps yet'}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3 text-center text-xs">
                <div className="rounded-lg border border-line p-3">
                  <p className="text-muted">Completed</p>
                  <p className="mt-1 text-lg font-bold text-emerald-700">
                    {loading ? '—' : metrics.queueStats.completed}
                  </p>
                </div>
                <div className="rounded-lg border border-line p-3">
                  <p className="text-muted">Skipped</p>
                  <p className="mt-1 text-lg font-bold text-amber-700">
                    {loading ? '—' : metrics.queueStats.skipped}
                  </p>
                </div>
                <div className="rounded-lg border border-line p-3">
                  <p className="text-muted">Cancelled</p>
                  <p className="mt-1 text-lg font-bold text-red-700">
                    {loading ? '—' : metrics.queueStats.cancelled}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        </section>

        {/* Service Usage Breakdown */}
        <Card className="print-avoid-break">
          <CardHeader
            title="Service Usage Breakdown"
            description="Scheduled appointments and walk-in visits per clinic service"
          />
          <CardContent>
            {loading ? (
              <div className="space-y-3 animate-pulse">
                {Array.from({ length: 3 }).map((_, idx) => (
                  <div key={idx} className="h-12 rounded-lg bg-canvas" />
                ))}
              </div>
            ) : metrics.serviceBreakdown.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted">
                No clinic services found.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[600px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-line bg-canvas/70 text-xs font-bold tracking-wide text-muted uppercase">
                      <th className="px-4 py-3">Clinic Service</th>
                      <th className="px-4 py-3 text-right">Appointments</th>
                      <th className="px-4 py-3 text-right">Completed</th>
                      <th className="px-4 py-3 text-right">Walk-ins</th>
                      <th className="px-4 py-3 text-right">Total Activity</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {metrics.serviceBreakdown.map((row) => (
                      <tr key={row.id}>
                        <td className="px-4 py-3 font-semibold text-ink">
                          {row.name}
                          {!row.isActive && (
                            <span className="ml-2 text-xs font-normal text-muted">
                              (Inactive)
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right text-ink">
                          {row.appointments}
                        </td>
                        <td className="px-4 py-3 text-right text-emerald-700 font-medium">
                          {row.completedAppointments}
                        </td>
                        <td className="px-4 py-3 text-right text-ink">
                          {row.walkIns}
                        </td>
                        <td className="px-4 py-3 text-right font-bold text-brand">
                          {row.totalVisits}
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
    </AdminLayout>
  )
}
