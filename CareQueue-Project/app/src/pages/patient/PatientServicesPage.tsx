import { useEffect, useMemo, useState } from 'react'
import { AlertCircle, CalendarClock, Clock, Stethoscope } from 'lucide-react'
import { PatientLayout } from '../../components/layout/PatientLayout'
import { Card, CardContent, CardHeader } from '../../components/ui/Card'
import { StatusBadge } from '../../components/ui/StatusBadge'
import {
  CLINIC_TIMEZONE,
  DAY_OF_WEEK_LABELS,
  formatClinicTime,
  getClinicTodayDayOfWeek,
} from '../../lib/clinic-time'
import { supabase } from '../../lib/supabase'
import type { ClinicSchedule, Service } from '../../types/database'

// Display Monday (1) .. Saturday (6), then Sunday (0)
const DAY_DISPLAY_ORDER = [1, 2, 3, 4, 5, 6, 0]

export function PatientServicesPage() {
  const [services, setServices] = useState<Service[]>([])
  const [schedules, setSchedules] = useState<ClinicSchedule[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!supabase) {
      return
    }

    const client = supabase
    let cancelled = false

    async function loadData() {
      setLoading(true)
      setError(null)

      const [servicesResult, schedulesResult] = await Promise.all([
        client
          .from('services')
          .select(
            'id, name, description, duration_minutes, is_active, created_at, updated_at',
          )
          .eq('is_active', true)
          .order('name', { ascending: true }),
        client
          .from('clinic_schedules')
          .select(
            'id, day_of_week, opening_time, closing_time, is_open, created_at, updated_at',
          )
          .order('day_of_week', { ascending: true }),
      ])

      if (cancelled) return

      if (servicesResult.error || schedulesResult.error) {
        setError(
          'Unable to load clinic services or operating schedules. Please refresh and try again.',
        )
      }

      if (servicesResult.data) {
        setServices(servicesResult.data as Service[])
      }
      if (schedulesResult.data) {
        setSchedules(schedulesResult.data as ClinicSchedule[])
      }

      setLoading(false)
    }

    void loadData()

    return () => {
      cancelled = true
    }
  }, [])

  const todayDayOfWeek = useMemo(() => getClinicTodayDayOfWeek(), [])

  const orderedSchedules = useMemo(() => {
    const byDay = new Map(schedules.map((item) => [item.day_of_week, item]))
    return DAY_DISPLAY_ORDER.map((day) => byDay.get(day)).filter(
      (item): item is ClinicSchedule => Boolean(item),
    )
  }, [schedules])

  return (
    <PatientLayout
      pageTitle="Clinic Services & Schedules"
      pageSubtitle="Explore available outpatient services and weekly clinic operating hours."
    >
      <div className="space-y-6">
        {error && (
          <div
            className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
            role="alert"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
            <p>{error}</p>
          </div>
        )}

        {/* Active Clinic Services */}
        <Card>
          <CardHeader
            title="Available Clinic Services"
            description="All currently active outpatient services offered at the clinic"
          />
          <CardContent>
            {loading ? (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {Array.from({ length: 3 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="h-44 animate-pulse rounded-xl border border-line p-5"
                  >
                    <div className="h-10 w-10 rounded-lg bg-brand-soft" />
                    <div className="mt-4 h-4 w-36 rounded bg-line" />
                    <div className="mt-2 h-3 w-full rounded bg-line" />
                    <div className="mt-2 h-3 w-3/4 rounded bg-line" />
                  </div>
                ))}
              </div>
            ) : services.length === 0 ? (
              <div className="rounded-xl border border-dashed border-line bg-canvas/50 p-8 text-center">
                <Stethoscope className="mx-auto h-8 w-8 text-muted/60" />
                <p className="mt-2 text-sm font-semibold text-ink">
                  No active clinic services found
                </p>
                <p className="mt-1 text-xs text-muted">
                  Please check back later or contact the clinic reception desk.
                </p>
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {services.map((service) => (
                  <article
                    key={service.id}
                    className="flex flex-col justify-between rounded-xl border border-line bg-surface p-5 shadow-2xs transition-colors hover:border-brand/30"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-brand-soft text-brand">
                          <Stethoscope className="h-5 w-5" />
                        </div>
                        <StatusBadge
                          status={service.is_active ? 'active' : 'inactive'}
                          label={service.is_active ? 'Available' : 'Unavailable'}
                        />
                      </div>

                      <h3 className="mt-4 text-base font-bold text-ink">
                        {service.name}
                      </h3>
                      <p className="mt-1.5 text-sm leading-relaxed text-muted">
                        {service.description ||
                          'Outpatient clinic consultation and assessment.'}
                      </p>
                    </div>

                    <div className="mt-5 flex items-center justify-between border-t border-line pt-3.5 text-xs">
                      <span className="text-muted">Estimated Duration</span>
                      <span className="inline-flex items-center gap-1.5 font-bold text-brand">
                        <Clock className="h-3.5 w-3.5" />
                        {service.duration_minutes} minutes
                      </span>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Clinic Operating Schedules */}
        <Card>
          <CardHeader
            title="Clinic Operating Schedule"
            description={`Weekly clinic hours (${CLINIC_TIMEZONE}, UTC+8)`}
            action={
              <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-soft px-3 py-1 text-xs font-semibold text-brand">
                <CalendarClock className="h-3.5 w-3.5" />
                {DAY_OF_WEEK_LABELS[todayDayOfWeek]} (Today)
              </span>
            }
          />
          <CardContent>
            {loading ? (
              <div className="space-y-3 animate-pulse">
                {Array.from({ length: 5 }).map((_, idx) => (
                  <div key={idx} className="h-12 rounded-lg bg-canvas" />
                ))}
              </div>
            ) : orderedSchedules.length === 0 ? (
              <div className="rounded-xl border border-dashed border-line bg-canvas/50 p-8 text-center">
                <CalendarClock className="mx-auto h-8 w-8 text-muted/60" />
                <p className="mt-2 text-sm font-semibold text-ink">
                  Clinic schedule is not configured yet
                </p>
                <p className="mt-1 text-xs text-muted">
                  Please contact the clinic administrator for operating hours.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[520px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-line bg-canvas/70 text-xs font-bold tracking-wide text-muted uppercase">
                      <th className="px-4 py-3">Day</th>
                      <th className="px-4 py-3">Opening Time</th>
                      <th className="px-4 py-3">Closing Time</th>
                      <th className="px-4 py-3 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {orderedSchedules.map((schedule) => {
                      const isToday = schedule.day_of_week === todayDayOfWeek
                      return (
                        <tr
                          key={schedule.id}
                          className={
                            isToday ? 'bg-brand-soft/45 font-medium' : ''
                          }
                        >
                          <td className="px-4 py-3.5 font-semibold text-ink">
                            <span className="inline-flex items-center gap-2">
                              {DAY_OF_WEEK_LABELS[schedule.day_of_week] ??
                                `Day ${schedule.day_of_week}`}
                              {isToday && (
                                <span className="rounded-full bg-brand px-2 py-0.5 text-[10px] font-bold text-white uppercase">
                                  Today
                                </span>
                              )}
                            </span>
                          </td>
                          <td className="px-4 py-3.5 text-ink">
                            {schedule.is_open
                              ? formatClinicTime(schedule.opening_time)
                              : '—'}
                          </td>
                          <td className="px-4 py-3.5 text-ink">
                            {schedule.is_open
                              ? formatClinicTime(schedule.closing_time)
                              : '—'}
                          </td>
                          <td className="px-4 py-3.5 text-right">
                            <StatusBadge
                              status={schedule.is_open ? 'active' : 'inactive'}
                              label={schedule.is_open ? 'Open' : 'Closed'}
                            />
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
