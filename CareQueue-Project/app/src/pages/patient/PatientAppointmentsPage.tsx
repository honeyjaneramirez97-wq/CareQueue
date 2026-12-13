import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { z } from 'zod'
import {
  AlertCircle,
  Calendar,
  CalendarPlus,
  CheckCircle2,
  Clock,
  FileText,
  XCircle,
} from 'lucide-react'
import { PatientLayout } from '../../components/layout/PatientLayout'
import { Button } from '../../components/ui/Button'
import { Card, CardContent, CardHeader } from '../../components/ui/Card'
import { Input } from '../../components/ui/Input'
import { Modal } from '../../components/ui/Modal'
import { Select } from '../../components/ui/Select'
import { StatusBadge } from '../../components/ui/StatusBadge'
import { useAuth } from '../../contexts/auth-context'
import {
  CLINIC_TIMEZONE,
  DAY_OF_WEEK_LABELS,
  formatClinicDate,
  formatClinicTime,
  generateAvailableTimeSlots,
  getClinicTodayISO,
  getDayOfWeekFromISODate,
} from '../../lib/clinic-time'
import { supabase } from '../../lib/supabase'
import type { Appointment, ClinicSchedule, Service } from '../../types/database'

interface PatientAppointmentRow extends Appointment {
  services: {
    id: string
    name: string
    duration_minutes: number
    is_active: boolean
  } | null
}

type AppointmentFilter = 'upcoming' | 'past' | 'cancelled' | 'all'

const UPCOMING_STATUSES: ReadonlySet<Appointment['status']> = new Set([
  'pending',
  'confirmed',
  'checked_in',
  'in_progress',
])

const CANCELLABLE_STATUSES: ReadonlySet<Appointment['status']> = new Set([
  'pending',
  'confirmed',
])

const bookingSchema = z.object({
  serviceId: z.string().min(1, 'Please select a clinic service.'),
  appointmentDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Please choose a valid appointment date.'),
  appointmentTime: z.string().min(1, 'Please select an available time slot.'),
  notes: z
    .string()
    .trim()
    .max(500, 'Notes must not exceed 500 characters.')
    .optional(),
})

const cancelReasonSchema = z
  .string()
  .trim()
  .max(300, 'Cancellation reason must not exceed 300 characters.')

export function PatientAppointmentsPage() {
  const { profile } = useAuth()

  // Data state
  const [services, setServices] = useState<Service[]>([])
  const [schedules, setSchedules] = useState<ClinicSchedule[]>([])
  const [appointments, setAppointments] = useState<PatientAppointmentRow[]>([])
  const [loadingInitial, setLoadingInitial] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)

  // Booking form state
  const [serviceId, setServiceId] = useState('')
  const [appointmentDate, setAppointmentDate] = useState('')
  const [appointmentTime, setAppointmentTime] = useState('')
  const [notes, setNotes] = useState('')
  const [formErrors, setFormErrors] = useState<{
    serviceId?: string
    appointmentDate?: string
    appointmentTime?: string
    notes?: string
  }>({})
  const [bookingError, setBookingError] = useState<string | null>(null)
  const [bookingSuccess, setBookingSuccess] = useState<string | null>(null)
  const [reviewOpen, setReviewOpen] = useState(false)
  const [bookingSubmitting, setBookingSubmitting] = useState(false)

  // History filter & cancellation state
  const [activeFilter, setActiveFilter] = useState<AppointmentFilter>('upcoming')
  const [cancelTarget, setCancelTarget] =
    useState<PatientAppointmentRow | null>(null)
  const [cancelReason, setCancelReason] = useState('')
  const [cancelError, setCancelError] = useState<string | null>(null)
  const [cancelling, setCancelling] = useState(false)
  const [actionNotice, setActionNotice] = useState<string | null>(null)

  const todayManila = getClinicTodayISO()

  const fetchAppointments = useCallback(async () => {
    if (!supabase || !profile) return

    const { data, error } = await supabase
      .from('appointments')
      .select(
        'id, patient_id, service_id, doctor_id, appointment_date, appointment_time, status, notes, cancelled_reason, cancelled_by, cancelled_at, created_at, updated_at, services(id, name, duration_minutes, is_active)',
      )
      .eq('patient_id', profile.id)
      .order('appointment_date', { ascending: false })
      .order('appointment_time', { ascending: false })

    if (error) {
      setLoadError('Unable to refresh your appointment history. Please try again.')
      return
    }

    setAppointments((data ?? []) as unknown as PatientAppointmentRow[])
  }, [profile])

  useEffect(() => {
    if (!supabase || !profile) return

    const client = supabase
    const patientId = profile.id
    let cancelled = false

    async function loadPageData() {
      setLoadingInitial(true)
      setLoadError(null)

      const [servicesRes, schedulesRes, apptsRes] = await Promise.all([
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
        client
          .from('appointments')
          .select(
            'id, patient_id, service_id, doctor_id, appointment_date, appointment_time, status, notes, cancelled_reason, cancelled_by, cancelled_at, created_at, updated_at, services(id, name, duration_minutes, is_active)',
          )
          .eq('patient_id', patientId)
          .order('appointment_date', { ascending: false })
          .order('appointment_time', { ascending: false }),
      ])

      if (cancelled) return

      if (servicesRes.error || schedulesRes.error || apptsRes.error) {
        setLoadError(
          'Some appointment or clinic schedule data could not be loaded. Please refresh and try again.',
        )
      }

      if (servicesRes.data) setServices(servicesRes.data as Service[])
      if (schedulesRes.data) setSchedules(schedulesRes.data as ClinicSchedule[])
      if (apptsRes.data) {
        setAppointments(apptsRes.data as unknown as PatientAppointmentRow[])
      }

      setLoadingInitial(false)
    }

    void loadPageData()

    return () => {
      cancelled = true
    }
  }, [profile])

  const selectedService = useMemo(
    () => services.find((s) => s.id === serviceId) ?? null,
    [services, serviceId],
  )

  const selectedDayOfWeek = useMemo(
    () => (appointmentDate ? getDayOfWeekFromISODate(appointmentDate) : null),
    [appointmentDate],
  )

  const selectedSchedule = useMemo(() => {
    if (selectedDayOfWeek === null) return null
    return schedules.find((s) => s.day_of_week === selectedDayOfWeek) ?? null
  }, [schedules, selectedDayOfWeek])

  const isSelectedDayClosed = Boolean(
    appointmentDate && (!selectedSchedule || !selectedSchedule.is_open),
  )

  const isPastDate = Boolean(appointmentDate && appointmentDate < todayManila)

  const availableTimeSlots = useMemo(() => {
    if (
      !selectedService ||
      !appointmentDate ||
      isPastDate ||
      !selectedSchedule ||
      !selectedSchedule.is_open
    ) {
      return []
    }

    return generateAvailableTimeSlots(
      selectedSchedule.opening_time,
      selectedSchedule.closing_time,
      selectedService.duration_minutes,
      appointmentDate === todayManila,
    )
  }, [
    selectedService,
    appointmentDate,
    isPastDate,
    selectedSchedule,
    todayManila,
  ])

  const effectiveAppointmentTime = availableTimeSlots.some(
    (slot) => slot.value === appointmentTime,
  )
    ? appointmentTime
    : ''

  const selectedSlotLabel =
    availableTimeSlots.find((slot) => slot.value === effectiveAppointmentTime)
      ?.label ?? (effectiveAppointmentTime ? formatClinicTime(effectiveAppointmentTime) : '')

  // Filter counts & filtered list
  const categorizedAppointments = useMemo(() => {
    const upcoming = appointments
      .filter(
        (a) =>
          a.appointment_date >= todayManila && UPCOMING_STATUSES.has(a.status),
      )
      .sort((a, b) => {
        const dateCmp = a.appointment_date.localeCompare(b.appointment_date)
        return dateCmp !== 0
          ? dateCmp
          : a.appointment_time.localeCompare(b.appointment_time)
      })

    const past = appointments.filter(
      (a) =>
        (a.appointment_date < todayManila && a.status !== 'cancelled') ||
        a.status === 'completed',
    )

    const cancelledList = appointments.filter((a) => a.status === 'cancelled')

    return {
      upcoming,
      past,
      cancelled: cancelledList,
      all: appointments,
    }
  }, [appointments, todayManila])

  const visibleAppointments = categorizedAppointments[activeFilter]

  function handleReviewSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBookingError(null)
    setBookingSuccess(null)

    if (isPastDate) {
      setFormErrors({
        appointmentDate: 'Appointments cannot be booked for a past date.',
      })
      return
    }

    if (isSelectedDayClosed) {
      const dayLabel =
        selectedDayOfWeek !== null
          ? DAY_OF_WEEK_LABELS[selectedDayOfWeek]
          : 'the selected day'
      setFormErrors({
        appointmentDate: `The clinic is closed on ${dayLabel}. Please choose an open day.`,
      })
      return
    }

    const parsed = bookingSchema.safeParse({
      serviceId,
      appointmentDate,
      appointmentTime: effectiveAppointmentTime,
      notes,
    })

    if (!parsed.success) {
      const flattened = parsed.error.flatten().fieldErrors
      setFormErrors({
        serviceId: flattened.serviceId?.[0],
        appointmentDate: flattened.appointmentDate?.[0],
        appointmentTime: flattened.appointmentTime?.[0],
        notes: flattened.notes?.[0],
      })
      return
    }

    setFormErrors({})
    setReviewOpen(true)
  }

  async function handleConfirmBooking() {
    if (!supabase || !selectedService || !effectiveAppointmentTime) return

    setBookingSubmitting(true)
    setBookingError(null)

    try {
      const trimmedNotes = notes.trim()
      const { error } = await supabase.rpc('book_patient_appointment', {
        p_service_id: selectedService.id,
        p_appointment_date: appointmentDate,
        p_appointment_time: effectiveAppointmentTime,
        p_notes: trimmedNotes ? trimmedNotes : null,
      })

      if (error) {
        if (error.code === '23505') {
          setBookingError(
            'You already have an active appointment at this date and time.',
          )
        } else {
          setBookingError(error.message)
        }
        setReviewOpen(false)
        return
      }

      setReviewOpen(false)
      setBookingSuccess(
        `Appointment request submitted for ${selectedService.name} on ${formatClinicDate(appointmentDate)} at ${formatClinicTime(effectiveAppointmentTime)}. Status: Pending confirmation.`,
      )
      setServiceId('')
      setAppointmentDate('')
      setAppointmentTime('')
      setNotes('')
      setActiveFilter('upcoming')
      await fetchAppointments()
    } finally {
      setBookingSubmitting(false)
    }
  }

  function openCancelDialog(appointment: PatientAppointmentRow) {
    setCancelTarget(appointment)
    setCancelReason('')
    setCancelError(null)
    setActionNotice(null)
  }

  async function handleConfirmCancellation() {
    if (!supabase || !cancelTarget) return

    const parsedReason = cancelReasonSchema.safeParse(cancelReason)
    if (!parsedReason.success) {
      setCancelError(parsedReason.error.issues[0]?.message ?? 'Invalid reason.')
      return
    }

    setCancelling(true)
    setCancelError(null)

    try {
      const cleanReason = parsedReason.data
      const { error } = await supabase.rpc('cancel_patient_appointment', {
        p_appointment_id: cancelTarget.id,
        p_reason: cleanReason ? cleanReason : null,
      })

      if (error) {
        setCancelError(error.message)
        return
      }

      const cancelledService = cancelTarget.services?.name ?? 'Clinic Service'
      const cancelledDate = formatClinicDate(cancelTarget.appointment_date)
      const cancelledTime = formatClinicTime(cancelTarget.appointment_time)

      setCancelTarget(null)
      setCancelReason('')
      setActionNotice(
        `Appointment for ${cancelledService} on ${cancelledDate} at ${cancelledTime} has been cancelled.`,
      )
      await fetchAppointments()
    } finally {
      setCancelling(false)
    }
  }

  const filterTabs: { key: AppointmentFilter; label: string; count: number }[] = [
    {
      key: 'upcoming',
      label: 'Upcoming',
      count: categorizedAppointments.upcoming.length,
    },
    { key: 'past', label: 'Past', count: categorizedAppointments.past.length },
    {
      key: 'cancelled',
      label: 'Cancelled',
      count: categorizedAppointments.cancelled.length,
    },
    { key: 'all', label: 'All', count: categorizedAppointments.all.length },
  ]

  return (
    <PatientLayout
      pageTitle="My Appointments"
      pageSubtitle={`Book outpatient appointments and manage your bookings (${CLINIC_TIMEZONE}).`}
    >
      <div className="space-y-6">
        {loadError && (
          <div
            className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
            role="alert"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
            <p>{loadError}</p>
          </div>
        )}

        {/* BOOKING FORM CARD */}
        <Card>
          <CardHeader
            title="Book an Appointment"
            description="Select an active clinic service, an open clinic date, and a time slot within operating hours."
          />
          <CardContent>
            {bookingSuccess && (
              <div
                className="mb-5 flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900"
                role="status"
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                <p>{bookingSuccess}</p>
              </div>
            )}

            {bookingError && (
              <div
                className="mb-5 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800"
                role="alert"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
                <p>{bookingError}</p>
              </div>
            )}

            {loadingInitial ? (
              <div className="grid gap-4 sm:grid-cols-3 animate-pulse">
                <div className="h-16 rounded-lg bg-canvas" />
                <div className="h-16 rounded-lg bg-canvas" />
                <div className="h-16 rounded-lg bg-canvas" />
              </div>
            ) : services.length === 0 ? (
              <div className="rounded-xl border border-dashed border-line bg-canvas/50 p-6 text-center text-sm text-muted">
                No active clinic services are available for booking right now.
              </div>
            ) : (
              <form
                onSubmit={handleReviewSubmit}
                className="space-y-5"
                noValidate
              >
                <div className="grid gap-4 md:grid-cols-3">
                  <Select
                    id="booking-service"
                    name="serviceId"
                    label="Clinic Service"
                    placeholder="Select a service"
                    value={serviceId}
                    onChange={(e) => {
                      setServiceId(e.target.value)
                      setAppointmentTime('')
                      setBookingError(null)
                    }}
                    options={services.map((s) => ({
                      value: s.id,
                      label: `${s.name} (${s.duration_minutes} mins)`,
                    }))}
                    error={formErrors.serviceId}
                    disabled={bookingSubmitting}
                    required
                  />

                  <Input
                    id="booking-date"
                    name="appointmentDate"
                    type="date"
                    label="Appointment Date"
                    min={todayManila}
                    value={appointmentDate}
                    onChange={(e) => {
                      setAppointmentDate(e.target.value)
                      setAppointmentTime('')
                      setBookingError(null)
                      setFormErrors((prev) => ({
                        ...prev,
                        appointmentDate: undefined,
                      }))
                    }}
                    error={formErrors.appointmentDate}
                    disabled={bookingSubmitting}
                    required
                  />

                  <Select
                    id="booking-time"
                    name="appointmentTime"
                    label="Available Time Slot"
                    placeholder={
                      !serviceId || !appointmentDate
                        ? 'Select service & date first'
                        : isSelectedDayClosed
                          ? 'Clinic closed on this day'
                          : availableTimeSlots.length === 0
                            ? 'No remaining slots today'
                            : 'Select a time slot'
                    }
                    value={effectiveAppointmentTime}
                    onChange={(e) => {
                      setAppointmentTime(e.target.value)
                      setBookingError(null)
                    }}
                    options={availableTimeSlots}
                    error={formErrors.appointmentTime}
                    disabled={
                      bookingSubmitting ||
                      !selectedService ||
                      !appointmentDate ||
                      isPastDate ||
                      isSelectedDayClosed ||
                      availableTimeSlots.length === 0
                    }
                    required
                  />
                </div>

                {/* Live Schedule Context Banner */}
                {appointmentDate && !isPastDate && selectedDayOfWeek !== null && (
                  <div
                    className={
                      isSelectedDayClosed
                        ? 'flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-900'
                        : 'flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-canvas/70 px-3.5 py-2.5 text-xs text-muted'
                    }
                  >
                    {isSelectedDayClosed ? (
                      <>
                        <AlertCircle className="h-4 w-4 shrink-0 text-amber-700" />
                        <span>
                          The clinic is closed on{' '}
                          <strong>{DAY_OF_WEEK_LABELS[selectedDayOfWeek]}</strong>
                          . Please choose an open clinic day.
                        </span>
                      </>
                    ) : selectedSchedule ? (
                      <>
                        <span>
                          <strong>{DAY_OF_WEEK_LABELS[selectedDayOfWeek]}</strong>{' '}
                          clinic hours:{' '}
                          <strong className="text-ink">
                            {formatClinicTime(selectedSchedule.opening_time)} –{' '}
                            {formatClinicTime(selectedSchedule.closing_time)}
                          </strong>{' '}
                          ({CLINIC_TIMEZONE})
                        </span>
                        {selectedService && (
                          <span>
                            {availableTimeSlots.length} slot
                            {availableTimeSlots.length === 1 ? '' : 's'} fit{' '}
                            {selectedService.duration_minutes}-min duration
                          </span>
                        )}
                      </>
                    ) : null}
                  </div>
                )}

                {/* Optional Notes */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="booking-notes"
                      className="block text-sm font-semibold text-ink"
                    >
                      Appointment Notes{' '}
                      <span className="font-normal text-muted">(Optional)</span>
                    </label>
                    <span className="text-xs text-muted">
                      {notes.length}/500
                    </span>
                  </div>
                  <textarea
                    id="booking-notes"
                    name="notes"
                    rows={3}
                    maxLength={500}
                    placeholder="Briefly describe the reason for your visit (optional)"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    disabled={bookingSubmitting}
                    className="w-full rounded-lg border border-line bg-surface px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/70 transition-colors focus:border-brand focus:outline-none focus:ring-4 focus:ring-brand/10 disabled:bg-canvas disabled:text-muted"
                  />
                  {formErrors.notes && (
                    <p className="text-xs font-medium text-red-700" role="alert">
                      {formErrors.notes}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <p className="text-xs text-muted">
                    New appointments start as <strong>Pending</strong> until
                    confirmed by clinic staff.
                  </p>
                  <Button
                    type="submit"
                    disabled={bookingSubmitting || isSelectedDayClosed}
                    leftIcon={<CalendarPlus className="h-4 w-4" />}
                  >
                    Review &amp; Book Appointment
                  </Button>
                </div>
              </form>
            )}
          </CardContent>
        </Card>

        {/* APPOINTMENT HISTORY CARD */}
        <Card>
          <CardHeader
            title="Appointment History"
            description="Your clinic appointments loaded live from CareQueue"
          />
          <CardContent className="space-y-5">
            {actionNotice && (
              <div
                className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900"
                role="status"
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                <p>{actionNotice}</p>
              </div>
            )}

            {/* Filter Tabs */}
            <div
              className="flex flex-wrap gap-2 border-b border-line pb-4"
              role="tablist"
              aria-label="Filter appointments"
            >
              {filterTabs.map((tab) => {
                const isActive = activeFilter === tab.key
                return (
                  <button
                    key={tab.key}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setActiveFilter(tab.key)}
                    className={[
                      'inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer',
                      isActive
                        ? 'bg-brand text-white shadow-xs'
                        : 'bg-brand-soft/70 text-brand hover:bg-brand-soft',
                    ].join(' ')}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={[
                        'rounded-full px-2 py-0.5 text-[11px] font-bold',
                        isActive
                          ? 'bg-white/20 text-white'
                          : 'bg-white text-brand',
                      ].join(' ')}
                    >
                      {tab.count}
                    </span>
                  </button>
                )
              })}
            </div>

            {/* Appointment List */}
            {loadingInitial ? (
              <div className="space-y-3 animate-pulse">
                {Array.from({ length: 3 }).map((_, idx) => (
                  <div key={idx} className="h-24 rounded-xl bg-canvas" />
                ))}
              </div>
            ) : visibleAppointments.length === 0 ? (
              <div className="rounded-xl border border-dashed border-line bg-canvas/50 p-8 text-center">
                <Calendar className="mx-auto h-8 w-8 text-muted/60" />
                <p className="mt-2 text-sm font-semibold text-ink">
                  No {activeFilter === 'all' ? '' : `${activeFilter} `}
                  appointments found
                </p>
                <p className="mt-1 text-xs text-muted">
                  {activeFilter === 'upcoming'
                    ? 'Use the booking form above to schedule a new clinic appointment.'
                    : 'Appointments matching this filter will appear here.'}
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {visibleAppointments.map((appt) => {
                  const canCancel = CANCELLABLE_STATUSES.has(appt.status)
                  return (
                    <article
                      key={appt.id}
                      className="flex flex-col justify-between gap-4 rounded-xl border border-line bg-surface p-4 transition-colors hover:border-brand/25 sm:flex-row sm:items-center sm:p-5"
                    >
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <h4 className="text-base font-bold text-ink">
                            {appt.services?.name ?? 'Clinic Service'}
                          </h4>
                          {appt.services?.is_active === false && (
                            <span className="rounded-md bg-stone-100 px-2 py-0.5 text-[11px] font-medium text-muted">
                              Inactive Service
                            </span>
                          )}
                          <StatusBadge status={appt.status} />
                          {appt.services?.duration_minutes && (
                            <span className="text-xs text-muted">
                              · {appt.services.duration_minutes} mins
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-4 text-xs font-medium text-ink">
                          <span className="inline-flex items-center gap-1.5">
                            <Calendar className="h-3.5 w-3.5 text-brand" />
                            {formatClinicDate(appt.appointment_date)}
                          </span>
                          <span className="inline-flex items-center gap-1.5">
                            <Clock className="h-3.5 w-3.5 text-brand" />
                            {formatClinicTime(appt.appointment_time)}
                          </span>
                        </div>

                        {appt.notes && (
                          <p className="flex items-start gap-1.5 text-xs text-muted">
                            <FileText className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                            <span>Notes: {appt.notes}</span>
                          </p>
                        )}

                        {appt.status === 'cancelled' && appt.cancelled_reason && (
                          <p className="text-xs text-red-700">
                            Cancellation reason: {appt.cancelled_reason}
                          </p>
                        )}
                      </div>

                      {canCancel && (
                        <div className="shrink-0">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => openCancelDialog(appt)}
                            leftIcon={<XCircle className="h-4 w-4 text-red-700" />}
                            className="border-red-200 text-red-700 hover:border-red-300 hover:bg-red-50"
                          >
                            Cancel
                          </Button>
                        </div>
                      )}
                    </article>
                  )
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* BOOKING REVIEW & CONFIRMATION MODAL */}
      <Modal
        open={reviewOpen}
        title="Confirm Appointment Booking"
        description="Please review your appointment details before submitting."
        onClose={() => setReviewOpen(false)}
        disableClose={bookingSubmitting}
      >
        <div className="space-y-4">
          <div className="rounded-xl border border-line bg-canvas/70 p-4 space-y-2.5 text-sm">
            <div className="flex justify-between gap-3">
              <span className="text-muted">Service</span>
              <span className="font-semibold text-ink text-right">
                {selectedService?.name}
              </span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-muted">Duration</span>
              <span className="font-semibold text-ink">
                {selectedService?.duration_minutes} minutes
              </span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-muted">Date</span>
              <span className="font-semibold text-ink">
                {appointmentDate ? formatClinicDate(appointmentDate) : '—'}
              </span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-muted">Time ({CLINIC_TIMEZONE})</span>
              <span className="font-semibold text-ink">
                {selectedSlotLabel}
              </span>
            </div>
            {notes.trim() && (
              <div className="border-t border-line pt-2.5">
                <span className="block text-xs text-muted">Notes</span>
                <p className="mt-0.5 text-xs font-medium text-ink">
                  {notes.trim()}
                </p>
              </div>
            )}
          </div>

          <div className="flex flex-wrap justify-end gap-3 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setReviewOpen(false)}
              disabled={bookingSubmitting}
            >
              Edit Details
            </Button>
            <Button
              type="button"
              loading={bookingSubmitting}
              onClick={() => void handleConfirmBooking()}
            >
              {bookingSubmitting ? 'Submitting...' : 'Confirm Booking'}
            </Button>
          </div>
        </div>
      </Modal>

      {/* CANCELLATION CONFIRMATION MODAL */}
      <Modal
        open={Boolean(cancelTarget)}
        title="Cancel Appointment"
        description="This action marks your appointment as cancelled and cannot be undone."
        onClose={() => setCancelTarget(null)}
        disableClose={cancelling}
      >
        {cancelTarget && (
          <div className="space-y-4">
            <div className="rounded-xl border border-line bg-canvas/70 p-4 space-y-1.5 text-sm">
              <p className="font-bold text-ink">
                {cancelTarget.services?.name ?? 'Clinic Service'}
              </p>
              <p className="text-xs text-muted">
                {formatClinicDate(cancelTarget.appointment_date)} at{' '}
                {formatClinicTime(cancelTarget.appointment_time)} (
                {CLINIC_TIMEZONE})
              </p>
            </div>

            {cancelError && (
              <div
                className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800"
                role="alert"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
                <p>{cancelError}</p>
              </div>
            )}

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="cancel-reason"
                  className="block text-sm font-semibold text-ink"
                >
                  Reason for Cancellation{' '}
                  <span className="font-normal text-muted">(Optional)</span>
                </label>
                <span className="text-xs text-muted">
                  {cancelReason.length}/300
                </span>
              </div>
              <textarea
                id="cancel-reason"
                rows={3}
                maxLength={300}
                placeholder="e.g., Schedule conflict, feeling better..."
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                disabled={cancelling}
                className="w-full rounded-lg border border-line bg-surface px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/70 focus:border-brand focus:outline-none focus:ring-4 focus:ring-brand/10 disabled:bg-canvas"
              />
            </div>

            <div className="flex flex-wrap justify-end gap-3 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setCancelTarget(null)}
                disabled={cancelling}
              >
                Keep Appointment
              </Button>
              <Button
                type="button"
                variant="danger"
                loading={cancelling}
                onClick={() => void handleConfirmCancellation()}
              >
                {cancelling ? 'Cancelling...' : 'Confirm Cancellation'}
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </PatientLayout>
  )
}
