import { useCallback, useEffect, useMemo, useState } from 'react'
import { z } from 'zod'
import {
  AlertCircle,
  CheckCircle2,
  ClipboardList,
  FileText,
  Play,
  RefreshCw,
  Save,
  UserCheck,
} from 'lucide-react'
import { DoctorLayout } from '../../components/layout/DoctorLayout'
import { Button } from '../../components/ui/Button'
import { Card, CardContent, CardHeader } from '../../components/ui/Card'
import { Modal } from '../../components/ui/Modal'
import { StatusBadge } from '../../components/ui/StatusBadge'
import { useAuth } from '../../contexts/auth-context'
import {
  CLINIC_TIMEZONE,
  formatClinicDate,
  getClinicTodayISO,
} from '../../lib/clinic-time'
import { supabase } from '../../lib/supabase'
import type { QueueEntry } from '../../types/database'

interface DoctorQueueRow extends QueueEntry {
  patient: { id: string; full_name: string; username: string } | null
  services: { id: string; name: string; duration_minutes: number } | null
}

type DoctorQueueFilter = 'active' | 'completed' | 'all'

const notesSchema = z
  .string()
  .trim()
  .max(1000, 'Consultation notes must not exceed 1000 characters.')

export function DoctorQueuePage() {
  const { profile } = useAuth()
  const [entries, setEntries] = useState<DoctorQueueRow[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)
  const [filter, setFilter] = useState<DoctorQueueFilter>('active')

  // Active modal state
  const [startTarget, setStartTarget] = useState<DoctorQueueRow | null>(null)
  const [notesTarget, setNotesTarget] = useState<DoctorQueueRow | null>(null)
  const [completeTarget, setCompleteTarget] = useState<DoctorQueueRow | null>(
    null,
  )
  const [draftNotes, setDraftNotes] = useState('')
  const [modalError, setModalError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const todayManila = getClinicTodayISO()

  const loadQueue = useCallback(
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
        .eq('queue_date', todayManila)
        .order('queue_seq', { ascending: true })

      if (fetchError) {
        setError('Unable to load your assigned queue. Please refresh and try again.')
      } else if (data) {
        setEntries(data as unknown as DoctorQueueRow[])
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
        await loadQueue(false)
      }
    })()
    return () => {
      active = false
    }
  }, [loadQueue])

  const activeEntries = useMemo(
    () =>
      entries.filter(
        (e) =>
          e.status === 'waiting' ||
          e.status === 'serving' ||
          e.status === 'in_progress',
      ),
    [entries],
  )

  const completedEntries = useMemo(
    () => entries.filter((e) => e.status === 'completed'),
    [entries],
  )

  const visibleEntries = useMemo(() => {
    if (filter === 'active') return activeEntries
    if (filter === 'completed') return completedEntries
    return entries
  }, [entries, activeEntries, completedEntries, filter])

  function getPatientName(entry: DoctorQueueRow): string {
    if (entry.entry_type === 'walk_in') {
      return entry.walkin_patient_name || 'Walk-in Patient'
    }
    return entry.patient?.full_name || 'Registered Patient'
  }

  function openStartModal(entry: DoctorQueueRow) {
    setStartTarget(entry)
    setDraftNotes(entry.consultation_notes ?? '')
    setModalError(null)
    setSuccessMessage(null)
  }

  function openNotesModal(entry: DoctorQueueRow) {
    setNotesTarget(entry)
    setDraftNotes(entry.consultation_notes ?? '')
    setModalError(null)
    setSuccessMessage(null)
  }

  function openCompleteModal(entry: DoctorQueueRow) {
    setCompleteTarget(entry)
    setDraftNotes(entry.consultation_notes ?? '')
    setModalError(null)
    setSuccessMessage(null)
  }

  async function submitQueueUpdate(
    entry: DoctorQueueRow,
    nextStatus: 'in_progress' | 'completed',
    notesValue: string,
    onDone: () => void,
    successText: string,
  ) {
    if (!supabase || submitting) return

    const parsed = notesSchema.safeParse(notesValue)
    if (!parsed.success) {
      setModalError(parsed.error.issues[0]?.message ?? 'Invalid notes.')
      return
    }

    setSubmitting(true)
    setModalError(null)

    try {
      const { error: rpcError } = await supabase.rpc(
        'update_queue_entry_status',
        {
          p_queue_entry_id: entry.id,
          p_status: nextStatus,
          p_consultation_notes: parsed.data,
        },
      )

      if (rpcError) {
        setModalError(rpcError.message)
        return
      }

      onDone()
      setSuccessMessage(successText)
      await loadQueue(true)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <DoctorLayout
      pageTitle="Assigned Queue"
      pageSubtitle={`Today's patients assigned to you in FIFO order (${formatClinicDate(todayManila)} · ${CLINIC_TIMEZONE}).`}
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
            title="My Consultation Queue"
            description="Only queue entries assigned to you are visible here."
            action={
              <Button
                type="button"
                variant="outline"
                size="sm"
                loading={refreshing}
                onClick={() => void loadQueue(true)}
                leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
              >
                Refresh
              </Button>
            }
          />
          <CardContent className="space-y-5">
            {/* Filter Tabs */}
            <div className="flex flex-wrap gap-2 border-b border-line pb-4">
              {(
                [
                  {
                    key: 'active',
                    label: 'Active Queue',
                    count: activeEntries.length,
                  },
                  {
                    key: 'completed',
                    label: 'Completed Today',
                    count: completedEntries.length,
                  },
                  { key: 'all', label: 'All Today', count: entries.length },
                ] as const
              ).map((tab) => {
                const isActive = filter === tab.key
                return (
                  <button
                    key={tab.key}
                    type="button"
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
                {Array.from({ length: 3 }).map((_, idx) => (
                  <div key={idx} className="h-24 rounded-xl bg-canvas" />
                ))}
              </div>
            ) : visibleEntries.length === 0 ? (
              <div className="rounded-xl border border-dashed border-line bg-canvas/50 p-8 text-center">
                <ClipboardList className="mx-auto h-8 w-8 text-muted/60" />
                <p className="mt-2 text-sm font-semibold text-ink">
                  No assigned queue tickets in this view
                </p>
                <p className="mt-1 text-xs text-muted">
                  Clinic staff will assign patients to your queue as they check
                  in or register as walk-ins.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {visibleEntries.map((entry) => {
                  const canStart =
                    entry.status === 'waiting' || entry.status === 'serving'
                  const isInProgress = entry.status === 'in_progress'
                  const canComplete =
                    entry.status === 'waiting' ||
                    entry.status === 'serving' ||
                    entry.status === 'in_progress'

                  return (
                    <article
                      key={entry.id}
                      className={[
                        'flex flex-col justify-between gap-4 rounded-xl border p-4 sm:flex-row sm:items-center sm:p-5',
                        isInProgress
                          ? 'border-brand/30 bg-brand-soft/35'
                          : 'border-line bg-surface',
                      ].join(' ')}
                    >
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <span className="rounded-lg bg-brand px-2.5 py-1 text-sm font-extrabold text-white">
                            {entry.queue_number}
                          </span>
                          <h3 className="text-base font-bold text-ink">
                            {getPatientName(entry)}
                          </h3>
                          <StatusBadge status={entry.status} />
                          <span className="rounded-md bg-canvas px-2 py-0.5 text-[11px] font-semibold text-muted uppercase">
                            {entry.entry_type === 'walk_in'
                              ? 'Walk-in'
                              : 'Appointment'}
                          </span>
                        </div>

                        <p className="text-xs text-muted">
                          Service:{' '}
                          <strong className="text-ink">
                            {entry.services?.name ?? 'Clinic Service'}
                          </strong>
                          {entry.services?.duration_minutes
                            ? ` (${entry.services.duration_minutes} mins)`
                            : ''}
                          {entry.entry_type === 'appointment' &&
                          entry.patient?.username
                            ? ` · @${entry.patient.username}`
                            : ''}
                          {entry.entry_type === 'walk_in' &&
                          entry.walkin_contact
                            ? ` · Contact: ${entry.walkin_contact}`
                            : ''}
                        </p>

                        {entry.consultation_notes && (
                          <div className="rounded-lg border border-line bg-surface/80 px-3 py-2 text-xs text-ink">
                            <span className="font-semibold text-muted">
                              Consultation Notes:{' '}
                            </span>
                            {entry.consultation_notes}
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap shrink-0 gap-2">
                        {canStart && (
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            onClick={() => openStartModal(entry)}
                            leftIcon={<Play className="h-3.5 w-3.5" />}
                          >
                            Start Consultation
                          </Button>
                        )}

                        {isInProgress && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => openNotesModal(entry)}
                            leftIcon={<FileText className="h-3.5 w-3.5" />}
                          >
                            {entry.consultation_notes
                              ? 'Edit Notes'
                              : 'Add Notes'}
                          </Button>
                        )}

                        {canComplete && (
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => openCompleteModal(entry)}
                            leftIcon={<UserCheck className="h-3.5 w-3.5" />}
                          >
                            Mark Completed
                          </Button>
                        )}
                      </div>
                    </article>
                  )
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Start Consultation Confirmation Modal */}
      <Modal
        open={Boolean(startTarget)}
        title="Start Consultation"
        description="This updates the patient's status to In Progress (and syncs any linked appointment)."
        onClose={() => setStartTarget(null)}
        disableClose={submitting}
      >
        {startTarget && (
          <div className="space-y-4">
            <div className="rounded-xl border border-line bg-canvas/70 p-4 text-sm">
              <p className="font-bold text-ink">
                {startTarget.queue_number} — {getPatientName(startTarget)}
              </p>
              <p className="mt-1 text-xs text-muted">
                {startTarget.services?.name ?? 'Clinic Service'}
              </p>
            </div>

            {modalError && (
              <div
                className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800"
                role="alert"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
                <p>{modalError}</p>
              </div>
            )}

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="start-notes"
                  className="block text-sm font-semibold text-ink"
                >
                  Initial Consultation Notes{' '}
                  <span className="font-normal text-muted">(Optional)</span>
                </label>
                <span className="text-xs text-muted">
                  {draftNotes.length}/1000
                </span>
              </div>
              <textarea
                id="start-notes"
                rows={3}
                maxLength={1000}
                placeholder="Optional brief consultation note..."
                value={draftNotes}
                onChange={(e) => setDraftNotes(e.target.value)}
                disabled={submitting}
                className="w-full rounded-lg border border-line bg-surface px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/70 focus:border-brand focus:outline-none focus:ring-4 focus:ring-brand/10 disabled:bg-canvas"
              />
            </div>

            <div className="flex flex-wrap justify-end gap-3 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setStartTarget(null)}
                disabled={submitting}
              >
                Cancel
              </Button>
              <Button
                type="button"
                loading={submitting}
                onClick={() =>
                  void submitQueueUpdate(
                    startTarget,
                    'in_progress',
                    draftNotes,
                    () => setStartTarget(null),
                    `Started consultation for ${startTarget.queue_number} (${getPatientName(startTarget)}).`,
                  )
                }
                leftIcon={<Play className="h-4 w-4" />}
              >
                {submitting ? 'Starting...' : 'Confirm Start'}
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Edit Consultation Notes Modal */}
      <Modal
        open={Boolean(notesTarget)}
        title="Consultation Notes"
        description="Save brief consultation status notes for this active visit."
        onClose={() => setNotesTarget(null)}
        disableClose={submitting}
      >
        {notesTarget && (
          <div className="space-y-4">
            <div className="rounded-xl border border-line bg-canvas/70 p-4 text-sm">
              <p className="font-bold text-ink">
                {notesTarget.queue_number} — {getPatientName(notesTarget)}
              </p>
              <p className="mt-1 text-xs text-muted">
                {notesTarget.services?.name ?? 'Clinic Service'}
              </p>
            </div>

            {modalError && (
              <div
                className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800"
                role="alert"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
                <p>{modalError}</p>
              </div>
            )}

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="edit-notes"
                  className="block text-sm font-semibold text-ink"
                >
                  Notes
                </label>
                <span className="text-xs text-muted">
                  {draftNotes.length}/1000
                </span>
              </div>
              <textarea
                id="edit-notes"
                rows={4}
                maxLength={1000}
                placeholder="Enter brief consultation summary or follow-up instructions..."
                value={draftNotes}
                onChange={(e) => setDraftNotes(e.target.value)}
                disabled={submitting}
                className="w-full rounded-lg border border-line bg-surface px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/70 focus:border-brand focus:outline-none focus:ring-4 focus:ring-brand/10 disabled:bg-canvas"
              />
            </div>

            <div className="flex flex-wrap justify-end gap-3 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setNotesTarget(null)}
                disabled={submitting}
              >
                Cancel
              </Button>
              <Button
                type="button"
                loading={submitting}
                onClick={() =>
                  void submitQueueUpdate(
                    notesTarget,
                    'in_progress',
                    draftNotes,
                    () => setNotesTarget(null),
                    `Saved consultation notes for ${notesTarget.queue_number}.`,
                  )
                }
                leftIcon={<Save className="h-4 w-4" />}
              >
                {submitting ? 'Saving...' : 'Save Notes'}
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Complete Consultation Confirmation Modal */}
      <Modal
        open={Boolean(completeTarget)}
        title="Complete Consultation"
        description="Completed consultations are archived into history and cannot be reopened."
        onClose={() => setCompleteTarget(null)}
        disableClose={submitting}
      >
        {completeTarget && (
          <div className="space-y-4">
            <div className="rounded-xl border border-line bg-canvas/70 p-4 text-sm">
              <p className="font-bold text-ink">
                {completeTarget.queue_number} — {getPatientName(completeTarget)}
              </p>
              <p className="mt-1 text-xs text-muted">
                {completeTarget.services?.name ?? 'Clinic Service'}
              </p>
            </div>

            {modalError && (
              <div
                className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800"
                role="alert"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
                <p>{modalError}</p>
              </div>
            )}

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="complete-notes"
                  className="block text-sm font-semibold text-ink"
                >
                  Final Consultation Notes{' '}
                  <span className="font-normal text-muted">(Optional)</span>
                </label>
                <span className="text-xs text-muted">
                  {draftNotes.length}/1000
                </span>
              </div>
              <textarea
                id="complete-notes"
                rows={4}
                maxLength={1000}
                placeholder="Add or finalize consultation notes before completing..."
                value={draftNotes}
                onChange={(e) => setDraftNotes(e.target.value)}
                disabled={submitting}
                className="w-full rounded-lg border border-line bg-surface px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/70 focus:border-brand focus:outline-none focus:ring-4 focus:ring-brand/10 disabled:bg-canvas"
              />
            </div>

            <div className="flex flex-wrap justify-end gap-3 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setCompleteTarget(null)}
                disabled={submitting}
              >
                Keep Active
              </Button>
              <Button
                type="button"
                loading={submitting}
                onClick={() =>
                  void submitQueueUpdate(
                    completeTarget,
                    'completed',
                    draftNotes,
                    () => setCompleteTarget(null),
                    `Marked ${completeTarget.queue_number} (${getPatientName(completeTarget)}) as Completed.`,
                  )
                }
                leftIcon={<UserCheck className="h-4 w-4" />}
              >
                {submitting ? 'Completing...' : 'Confirm Completion'}
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </DoctorLayout>
  )
}
