import { useCallback, useEffect, useState } from 'react'
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  RefreshCw,
  Save,
} from 'lucide-react'
import { AdminLayout } from '../../components/layout/AdminLayout'
import { Button } from '../../components/ui/Button'
import { Card, CardContent, CardHeader } from '../../components/ui/Card'
import { StatusBadge } from '../../components/ui/StatusBadge'
import {
  CLINIC_TIMEZONE,
  DAY_OF_WEEK_LABELS,
  getClinicTodayDayOfWeek,
  parseTimeToMinutes,
} from '../../lib/clinic-time'
import { supabase } from '../../lib/supabase'
import type { ClinicSchedule } from '../../types/database'

const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0]

interface EditableDayRow {
  day_of_week: number
  opening_time: string // "HH:MM"
  closing_time: string // "HH:MM"
  is_open: boolean
}

function toInputTime(pgTime: string): string {
  return pgTime.slice(0, 5)
}

function buildInitialRows(records: ClinicSchedule[]): EditableDayRow[] {
  const byDay = new Map(records.map((r) => [r.day_of_week, r]))
  return DAY_ORDER.map((day) => {
    const existing = byDay.get(day)
    return {
      day_of_week: day,
      opening_time: existing ? toInputTime(existing.opening_time) : '08:00',
      closing_time: existing ? toInputTime(existing.closing_time) : '17:00',
      is_open: existing ? existing.is_open : day !== 0,
    }
  })
}

export function AdminSchedulesPage() {
  const [rows, setRows] = useState<EditableDayRow[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [savingDay, setSavingDay] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)

  const todayDow = getClinicTodayDayOfWeek()

  const loadSchedules = useCallback(async (isRefresh = false) => {
    if (!supabase) return

    if (isRefresh) {
      setRefreshing(true)
    } else {
      setLoading(true)
    }
    setError(null)

    const { data, error: fetchError } = await supabase
      .from('clinic_schedules')
      .select(
        'id, day_of_week, opening_time, closing_time, is_open, created_at, updated_at',
      )
      .order('day_of_week', { ascending: true })

    if (fetchError) {
      setError('Unable to load clinic schedules. Please refresh and try again.')
    } else {
      setRows(buildInitialRows((data ?? []) as ClinicSchedule[]))
    }

    setLoading(false)
    setRefreshing(false)
  }, [])

  useEffect(() => {
    let active = true
    void (async () => {
      if (active) {
        await loadSchedules(false)
      }
    })()
    return () => {
      active = false
    }
  }, [loadSchedules])

  function updateRow(
    dayOfWeek: number,
    patch: Partial<Omit<EditableDayRow, 'day_of_week'>>,
  ) {
    setRows((prev) =>
      prev.map((row) =>
        row.day_of_week === dayOfWeek ? { ...row, ...patch } : row,
      ),
    )
    setError(null)
    setSuccessMessage(null)
  }

  async function handleSaveDay(row: EditableDayRow) {
    if (!supabase || savingDay !== null) return

    setError(null)
    setSuccessMessage(null)

    const openMins = parseTimeToMinutes(row.opening_time)
    const closeMins = parseTimeToMinutes(row.closing_time)

    if (openMins === null || closeMins === null || closeMins <= openMins) {
      setError(
        `${DAY_OF_WEEK_LABELS[row.day_of_week]}: Closing time must be later than opening time.`,
      )
      return
    }

    setSavingDay(row.day_of_week)

    try {
      const { error: upsertError } = await supabase
        .from('clinic_schedules')
        .upsert(
          {
            day_of_week: row.day_of_week,
            opening_time: `${row.opening_time}:00`,
            closing_time: `${row.closing_time}:00`,
            is_open: row.is_open,
          },
          { onConflict: 'day_of_week' },
        )

      if (upsertError) {
        setError(upsertError.message)
        return
      }

      setSuccessMessage(
        `Saved ${DAY_OF_WEEK_LABELS[row.day_of_week]} schedule (${row.is_open ? `${row.opening_time} – ${row.closing_time}` : 'Closed'}).`,
      )
      await loadSchedules(true)
    } finally {
      setSavingDay(null)
    }
  }

  return (
    <AdminLayout
      pageTitle="Clinic Operating Schedules"
      pageSubtitle={`Configure weekly clinic hours (${CLINIC_TIMEZONE}, UTC+8). Changes immediately govern patient booking validation.`}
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
            title="Weekly Operating Hours"
            description={`All 7 operating days in ${CLINIC_TIMEZONE} (0 = Sunday .. 6 = Saturday)`}
            action={
              <Button
                type="button"
                variant="outline"
                size="sm"
                loading={refreshing}
                onClick={() => void loadSchedules(true)}
                leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
              >
                Refresh
              </Button>
            }
          />
          <CardContent>
            {loading ? (
              <div className="space-y-3 animate-pulse">
                {Array.from({ length: 7 }).map((_, idx) => (
                  <div key={idx} className="h-14 rounded-xl bg-canvas" />
                ))}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-line bg-canvas/70 text-xs font-bold tracking-wide text-muted uppercase">
                      <th className="px-4 py-3">Day</th>
                      <th className="px-4 py-3">Open / Closed</th>
                      <th className="px-4 py-3">Opening Time</th>
                      <th className="px-4 py-3">Closing Time</th>
                      <th className="px-4 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {rows.map((row) => {
                      const isToday = row.day_of_week === todayDow
                      const isSaving = savingDay === row.day_of_week
                      return (
                        <tr
                          key={row.day_of_week}
                          className={isToday ? 'bg-brand-soft/35' : ''}
                        >
                          <td className="px-4 py-3.5 font-semibold text-ink">
                            <span className="inline-flex items-center gap-2">
                              <CalendarClock className="h-4 w-4 text-brand" />
                              {DAY_OF_WEEK_LABELS[row.day_of_week]}
                              {isToday && (
                                <span className="rounded-full bg-brand px-2 py-0.5 text-[10px] font-bold text-white uppercase">
                                  Today
                                </span>
                              )}
                            </span>
                          </td>

                          <td className="px-4 py-3.5">
                            <label className="inline-flex items-center gap-2.5 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={row.is_open}
                                disabled={savingDay !== null}
                                onChange={(e) =>
                                  updateRow(row.day_of_week, {
                                    is_open: e.target.checked,
                                  })
                                }
                                className="h-4 w-4 rounded border-line accent-brand"
                              />
                              <StatusBadge
                                status={row.is_open ? 'active' : 'inactive'}
                                label={row.is_open ? 'Open' : 'Closed'}
                              />
                            </label>
                          </td>

                          <td className="px-4 py-3.5">
                            <input
                              type="time"
                              aria-label={`${DAY_OF_WEEK_LABELS[row.day_of_week]} opening time`}
                              value={row.opening_time}
                              disabled={!row.is_open || savingDay !== null}
                              onChange={(e) =>
                                updateRow(row.day_of_week, {
                                  opening_time: e.target.value,
                                })
                              }
                              className="h-9 rounded-lg border border-line bg-surface px-2.5 text-xs font-medium text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/15 disabled:bg-canvas disabled:text-muted"
                            />
                          </td>

                          <td className="px-4 py-3.5">
                            <input
                              type="time"
                              aria-label={`${DAY_OF_WEEK_LABELS[row.day_of_week]} closing time`}
                              value={row.closing_time}
                              disabled={!row.is_open || savingDay !== null}
                              onChange={(e) =>
                                updateRow(row.day_of_week, {
                                  closing_time: e.target.value,
                                })
                              }
                              className="h-9 rounded-lg border border-line bg-surface px-2.5 text-xs font-medium text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/15 disabled:bg-canvas disabled:text-muted"
                            />
                          </td>

                          <td className="px-4 py-3.5 text-right">
                            <Button
                              type="button"
                              size="sm"
                              loading={isSaving}
                              disabled={savingDay !== null}
                              onClick={() => void handleSaveDay(row)}
                              leftIcon={<Save className="h-3.5 w-3.5" />}
                            >
                              {isSaving ? 'Saving...' : 'Save'}
                            </Button>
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
    </AdminLayout>
  )
}
