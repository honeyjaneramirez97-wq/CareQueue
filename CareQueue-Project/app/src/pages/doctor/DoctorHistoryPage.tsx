import { useCallback, useEffect, useState } from 'react'
import { AlertCircle, History, RefreshCw } from 'lucide-react'
import { DoctorLayout } from '../../components/layout/DoctorLayout'
import { Button } from '../../components/ui/Button'
import { Card, CardContent, CardHeader } from '../../components/ui/Card'
import { StatusBadge } from '../../components/ui/StatusBadge'
import { useAuth } from '../../contexts/auth-context'
import { CLINIC_TIMEZONE, formatClinicDate } from '../../lib/clinic-time'
import { supabase } from '../../lib/supabase'
import type { QueueEntry } from '../../types/database'

interface CompletedConsultationRow extends QueueEntry {
  patient: { id: string; full_name: string; username: string } | null
  services: { id: string; name: string; duration_minutes: number } | null
}

function formatCompletedTimestamp(isoString: string | null, fallbackDate: string): string {
  if (!isoString) {
    return formatClinicDate(fallbackDate)
  }
  const parsed = new Date(isoString)
  if (Number.isNaN(parsed.getTime())) {
    return formatClinicDate(fallbackDate)
  }
  return new Intl.DateTimeFormat('en-US', {
    timeZone: CLINIC_TIMEZONE,
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(parsed)
}

export function DoctorHistoryPage() {
  const { profile } = useAuth()
  const [history, setHistory] = useState<CompletedConsultationRow[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const loadHistory = useCallback(
    async (isRefresh = false) => {
      if (!supabase || !profile) return

      if (isRefresh) {
        setRefreshing(true)
      } else {
        setLoading(true)
      }
      setError(null)

      const { data, error: fetchError } = await supabase
        .from('queue_entries')
        .select(
          'id, queue_date, queue_seq, queue_number, entry_type, appointment_id, patient_id, walkin_patient_name, walkin_contact, service_id, doctor_id, status, consultation_notes, called_at, completed_at, created_by, created_at, updated_at, patient:profiles!queue_entries_patient_id_fkey(id, full_name, username), services(id, name, duration_minutes)',
        )
        .eq('doctor_id', profile.id)
        .eq('status', 'completed')
        .order('completed_at', { ascending: false, nullsFirst: false })
        .order('queue_date', { ascending: false })
        .limit(100)

      if (fetchError) {
        setError(
          'Unable to load your consultation history. Please refresh and try again.',
        )
      } else if (data) {
        setHistory(data as unknown as CompletedConsultationRow[])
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
        await loadHistory(false)
      }
    })()
    return () => {
      active = false
    }
  }, [loadHistory])

  function getPatientName(row: CompletedConsultationRow): string {
    if (row.entry_type === 'walk_in') {
      return row.walkin_patient_name || 'Walk-in Patient'
    }
    return row.patient?.full_name || 'Registered Patient'
  }

  return (
    <DoctorLayout
      pageTitle="Consultation History"
      pageSubtitle={`Completed consultations assigned to you (${CLINIC_TIMEZONE}).`}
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
            title="Completed Consultations"
            description="Archived queue consultations with completion timestamps and saved notes"
            action={
              <Button
                type="button"
                variant="outline"
                size="sm"
                loading={refreshing}
                onClick={() => void loadHistory(true)}
                leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
              >
                Refresh
              </Button>
            }
          />
          <CardContent>
            {loading ? (
              <div className="space-y-3 animate-pulse">
                {Array.from({ length: 4 }).map((_, idx) => (
                  <div key={idx} className="h-16 rounded-xl bg-canvas" />
                ))}
              </div>
            ) : history.length === 0 ? (
              <div className="rounded-xl border border-dashed border-line bg-canvas/50 p-8 text-center">
                <History className="mx-auto h-8 w-8 text-muted/60" />
                <p className="mt-2 text-sm font-semibold text-ink">
                  No completed consultations yet
                </p>
                <p className="mt-1 text-xs text-muted">
                  Consultations you mark as Completed from your Assigned Queue
                  will appear here.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[780px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-line bg-canvas/70 text-xs font-bold tracking-wide text-muted uppercase">
                      <th className="px-4 py-3">Queue No.</th>
                      <th className="px-4 py-3">Patient</th>
                      <th className="px-4 py-3">Service</th>
                      <th className="px-4 py-3">Completed At</th>
                      <th className="px-4 py-3">Consultation Notes</th>
                      <th className="px-4 py-3 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {history.map((row) => (
                      <tr key={row.id} className="hover:bg-canvas/40">
                        <td className="px-4 py-3.5 align-top">
                          <span className="inline-block rounded-lg bg-brand-soft px-2.5 py-1 text-xs font-extrabold text-brand">
                            {row.queue_number}
                          </span>
                          <span className="mt-1 block text-[10px] font-semibold text-muted uppercase">
                            {row.entry_type === 'walk_in'
                              ? 'Walk-in'
                              : 'Appointment'}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 align-top">
                          <p className="font-semibold text-ink">
                            {getPatientName(row)}
                          </p>
                          {row.entry_type === 'appointment' &&
                            row.patient?.username && (
                              <p className="text-xs text-muted">
                                @{row.patient.username}
                              </p>
                            )}
                        </td>
                        <td className="px-4 py-3.5 align-top text-ink">
                          {row.services?.name ?? 'Clinic Service'}
                        </td>
                        <td className="px-4 py-3.5 align-top text-xs text-ink">
                          {formatCompletedTimestamp(
                            row.completed_at,
                            row.queue_date,
                          )}
                        </td>
                        <td className="px-4 py-3.5 align-top text-xs text-muted max-w-sm">
                          {row.consultation_notes || 'No notes recorded'}
                        </td>
                        <td className="px-4 py-3.5 align-top text-right">
                          <StatusBadge status={row.status} />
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
