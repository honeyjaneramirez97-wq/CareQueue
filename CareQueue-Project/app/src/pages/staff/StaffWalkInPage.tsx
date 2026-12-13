import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { z } from 'zod'
import {
  AlertCircle,
  CheckCircle2,
  ListOrdered,
  Ticket,
  UserPlus,
} from 'lucide-react'
import { StaffLayout } from '../../components/layout/StaffLayout'
import { Button } from '../../components/ui/Button'
import { Card, CardContent, CardHeader } from '../../components/ui/Card'
import { Input } from '../../components/ui/Input'
import { Modal } from '../../components/ui/Modal'
import { Select } from '../../components/ui/Select'
import {
  CLINIC_TIMEZONE,
  formatClinicDate,
  getClinicTodayISO,
} from '../../lib/clinic-time'
import { supabase } from '../../lib/supabase'
import type { QueueEntry, Service } from '../../types/database'

interface ActiveDoctor {
  id: string
  full_name: string
}

const walkInSchema = z.object({
  patientName: z
    .string()
    .trim()
    .min(2, 'Patient full name must be at least 2 characters.')
    .max(100, 'Patient full name must not exceed 100 characters.'),
  contact: z
    .string()
    .trim()
    .max(100, 'Contact details must not exceed 100 characters.')
    .optional(),
  serviceId: z.string().min(1, 'Please select an active clinic service.'),
  doctorId: z.string().optional(),
})

interface IssuedTicketInfo {
  queueNumber: string
  patientName: string
  serviceName: string
  doctorName: string | null
  queueDate: string
}

export function StaffWalkInPage() {
  const [services, setServices] = useState<Service[]>([])
  const [doctors, setDoctors] = useState<ActiveDoctor[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)

  // Form state
  const [patientName, setPatientName] = useState('')
  const [contact, setContact] = useState('')
  const [serviceId, setServiceId] = useState('')
  const [doctorId, setDoctorId] = useState('')
  const [fieldErrors, setFieldErrors] = useState<{
    patientName?: string
    contact?: string
    serviceId?: string
  }>({})

  const [reviewOpen, setReviewOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [issuedTicket, setIssuedTicket] = useState<IssuedTicketInfo | null>(
    null,
  )

  const todayManila = getClinicTodayISO()

  useEffect(() => {
    if (!supabase) return

    const client = supabase
    let cancelled = false

    async function loadOptions() {
      setLoading(true)
      setLoadError(null)

      const [servicesRes, doctorsRes] = await Promise.all([
        client
          .from('services')
          .select(
            'id, name, description, duration_minutes, is_active, created_at, updated_at',
          )
          .eq('is_active', true)
          .order('name', { ascending: true }),
        client.rpc('list_active_doctors'),
      ])

      if (cancelled) return

      if (servicesRes.error || doctorsRes.error) {
        setLoadError(
          'Unable to load active clinic services or doctors. Please refresh and try again.',
        )
      }

      if (servicesRes.data) setServices(servicesRes.data as Service[])
      if (doctorsRes.data) setDoctors(doctorsRes.data as ActiveDoctor[])

      setLoading(false)
    }

    void loadOptions()

    return () => {
      cancelled = true
    }
  }, [])

  const selectedService = services.find((s) => s.id === serviceId) ?? null
  const selectedDoctor = doctors.find((d) => d.id === doctorId) ?? null

  function handleReview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSubmitError(null)

    const parsed = walkInSchema.safeParse({
      patientName,
      contact,
      serviceId,
      doctorId,
    })

    if (!parsed.success) {
      const flattened = parsed.error.flatten().fieldErrors
      setFieldErrors({
        patientName: flattened.patientName?.[0],
        contact: flattened.contact?.[0],
        serviceId: flattened.serviceId?.[0],
      })
      return
    }

    setFieldErrors({})
    setReviewOpen(true)
  }

  async function handleConfirmRegistration() {
    if (!supabase || !selectedService || submitting) return

    setSubmitting(true)
    setSubmitError(null)

    try {
      const cleanName = patientName.trim()
      const cleanContact = contact.trim()

      const { data, error } = await supabase.rpc('generate_queue_entry', {
        p_entry_type: 'walk_in',
        p_service_id: selectedService.id,
        p_queue_date: null,
        p_appointment_id: null,
        p_patient_id: null,
        p_walkin_patient_name: cleanName,
        p_walkin_contact: cleanContact ? cleanContact : null,
        p_doctor_id: doctorId ? doctorId : null,
      })

      if (error) {
        setSubmitError(error.message)
        setReviewOpen(false)
        return
      }

      const created = data as QueueEntry
      setIssuedTicket({
        queueNumber: created.queue_number,
        patientName: cleanName,
        serviceName: selectedService.name,
        doctorName: selectedDoctor ? selectedDoctor.full_name : null,
        queueDate: created.queue_date,
      })

      setReviewOpen(false)
      setPatientName('')
      setContact('')
      setServiceId('')
      setDoctorId('')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <StaffLayout
      pageTitle="Walk-in Patient Registration"
      pageSubtitle={`Issue an atomic daily queue number for walk-in visits (${formatClinicDate(todayManila)} · ${CLINIC_TIMEZONE}).`}
    >
      <div className="max-w-3xl space-y-6">
        {loadError && (
          <div
            className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
            role="alert"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
            <p>{loadError}</p>
          </div>
        )}

        {/* Issued Queue Ticket Confirmation */}
        {issuedTicket && (
          <Card className="border-emerald-200 bg-emerald-50/70">
            <CardContent className="flex flex-col items-start justify-between gap-5 sm:flex-row sm:items-center">
              <div className="space-y-1.5">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-800 uppercase">
                  <CheckCircle2 className="h-4 w-4" />
                  Walk-in Registered &amp; Queued
                </span>
                <p className="text-sm text-emerald-950">
                  <strong>{issuedTicket.patientName}</strong> ·{' '}
                  {issuedTicket.serviceName}
                  {issuedTicket.doctorName
                    ? ` · Dr. ${issuedTicket.doctorName}`
                    : ''}
                </p>
                <p className="text-xs text-emerald-800">
                  Queue Date: {formatClinicDate(issuedTicket.queueDate)}
                </p>
                <div className="pt-2">
                  <Link to="/staff/queue">
                    <Button
                      variant="secondary"
                      size="sm"
                      leftIcon={<ListOrdered className="h-4 w-4" />}
                    >
                      View in Queue Management
                    </Button>
                  </Link>
                </div>
              </div>

              <div className="rounded-2xl border border-emerald-200 bg-white px-6 py-4 text-center shadow-xs">
                <p className="text-[10px] font-bold tracking-widest text-muted uppercase">
                  Queue Number
                </p>
                <p className="mt-1 text-4xl font-extrabold text-brand">
                  {issuedTicket.queueNumber}
                </p>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Walk-in Registration Form */}
        <Card>
          <CardHeader
            title="Register Walk-in Patient"
            description="Queue numbers are generated atomically by the clinic database for today's queue."
          />
          <CardContent>
            {submitError && (
              <div
                className="mb-5 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800"
                role="alert"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
                <p>{submitError}</p>
              </div>
            )}

            {loading ? (
              <div className="space-y-4 animate-pulse">
                <div className="h-12 rounded-lg bg-canvas" />
                <div className="h-12 rounded-lg bg-canvas" />
                <div className="h-12 rounded-lg bg-canvas" />
              </div>
            ) : services.length === 0 ? (
              <div className="rounded-xl border border-dashed border-line bg-canvas/50 p-6 text-center text-sm text-muted">
                No active clinic services are currently available.
              </div>
            ) : (
              <form onSubmit={handleReview} className="space-y-4" noValidate>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Input
                    id="walkin-name"
                    name="patientName"
                    label="Patient Full Name"
                    placeholder="Enter patient's full name"
                    value={patientName}
                    onChange={(e) => setPatientName(e.target.value)}
                    error={fieldErrors.patientName}
                    disabled={submitting}
                    required
                  />

                  <Input
                    id="walkin-contact"
                    name="contact"
                    label="Contact Information (Optional)"
                    placeholder="Phone number or contact note"
                    value={contact}
                    onChange={(e) => setContact(e.target.value)}
                    error={fieldErrors.contact}
                    disabled={submitting}
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <Select
                    id="walkin-service"
                    name="serviceId"
                    label="Clinic Service"
                    placeholder="Select an active service"
                    value={serviceId}
                    onChange={(e) => setServiceId(e.target.value)}
                    options={services.map((s) => ({
                      value: s.id,
                      label: `${s.name} (${s.duration_minutes} mins)`,
                    }))}
                    error={fieldErrors.serviceId}
                    disabled={submitting}
                    required
                  />

                  <Select
                    id="walkin-doctor"
                    name="doctorId"
                    label="Assign Doctor (Optional)"
                    placeholder="Unassigned (assign later)"
                    value={doctorId}
                    onChange={(e) => setDoctorId(e.target.value)}
                    options={doctors.map((d) => ({
                      value: d.id,
                      label: `Dr. ${d.full_name}`,
                    }))}
                    disabled={submitting}
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                  <p className="text-xs text-muted">
                    Ticket will be added to today&apos;s queue (
                    <strong>{todayManila}</strong>) with status{' '}
                    <strong>Waiting</strong>.
                  </p>
                  <Button
                    type="submit"
                    disabled={submitting}
                    leftIcon={<UserPlus className="h-4 w-4" />}
                  >
                    Review &amp; Issue Queue Number
                  </Button>
                </div>
              </form>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Confirmation Modal */}
      <Modal
        open={reviewOpen}
        title="Confirm Walk-in Registration"
        description="Verify the walk-in patient details before issuing a queue number."
        onClose={() => setReviewOpen(false)}
        disableClose={submitting}
      >
        <div className="space-y-4">
          <div className="rounded-xl border border-line bg-canvas/70 p-4 space-y-2.5 text-sm">
            <div className="flex justify-between gap-3">
              <span className="text-muted">Patient Name</span>
              <span className="font-semibold text-ink">
                {patientName.trim()}
              </span>
            </div>
            {contact.trim() && (
              <div className="flex justify-between gap-3">
                <span className="text-muted">Contact</span>
                <span className="font-semibold text-ink">{contact.trim()}</span>
              </div>
            )}
            <div className="flex justify-between gap-3">
              <span className="text-muted">Service</span>
              <span className="font-semibold text-ink">
                {selectedService?.name}
              </span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-muted">Assigned Doctor</span>
              <span className="font-semibold text-ink">
                {selectedDoctor
                  ? `Dr. ${selectedDoctor.full_name}`
                  : 'Unassigned'}
              </span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-muted">Queue Date</span>
              <span className="font-semibold text-ink">
                {formatClinicDate(todayManila)}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap justify-end gap-3 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setReviewOpen(false)}
              disabled={submitting}
            >
              Edit Details
            </Button>
            <Button
              type="button"
              loading={submitting}
              onClick={() => void handleConfirmRegistration()}
              leftIcon={<Ticket className="h-4 w-4" />}
            >
              {submitting ? 'Generating Ticket...' : 'Issue Queue Number'}
            </Button>
          </div>
        </div>
      </Modal>
    </StaffLayout>
  )
}
