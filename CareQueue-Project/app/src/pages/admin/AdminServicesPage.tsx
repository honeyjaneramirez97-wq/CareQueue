import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { z } from 'zod'
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Pencil,
  Plus,
  Power,
  RefreshCw,
  Stethoscope,
} from 'lucide-react'
import { AdminLayout } from '../../components/layout/AdminLayout'
import { Button } from '../../components/ui/Button'
import { Card, CardContent, CardHeader } from '../../components/ui/Card'
import { Input } from '../../components/ui/Input'
import { Modal } from '../../components/ui/Modal'
import { StatusBadge } from '../../components/ui/StatusBadge'
import { supabase } from '../../lib/supabase'
import type { Service } from '../../types/database'

const serviceSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Service name must be at least 2 characters.')
    .max(100, 'Service name must not exceed 100 characters.'),
  description: z
    .string()
    .trim()
    .max(500, 'Description must not exceed 500 characters.'),
  durationMinutes: z
    .number()
    .int('Duration must be a whole number.')
    .min(5, 'Duration must be at least 5 minutes.')
    .max(240, 'Duration must not exceed 240 minutes.'),
})

export function AdminServicesPage() {
  const [services, setServices] = useState<Service[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)

  // Add/Edit modal state
  const [formOpen, setFormOpen] = useState(false)
  const [editingService, setEditingService] = useState<Service | null>(null)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [durationStr, setDurationStr] = useState('30')
  const [fieldErrors, setFieldErrors] = useState<{
    name?: string
    description?: string
    durationMinutes?: string
  }>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  // Activate/Deactivate modal
  const [toggleTarget, setToggleTarget] = useState<Service | null>(null)
  const [toggling, setToggling] = useState(false)

  const loadServices = useCallback(async (isRefresh = false) => {
    if (!supabase) return

    if (isRefresh) {
      setRefreshing(true)
    } else {
      setLoading(true)
    }
    setError(null)

    const { data, error: fetchError } = await supabase
      .from('services')
      .select(
        'id, name, description, duration_minutes, is_active, created_at, updated_at',
      )
      .order('name', { ascending: true })

    if (fetchError) {
      setError('Unable to load clinic services. Please refresh and try again.')
    } else if (data) {
      setServices(data as Service[])
    }

    setLoading(false)
    setRefreshing(false)
  }, [])

  useEffect(() => {
    let active = true
    void (async () => {
      if (active) {
        await loadServices(false)
      }
    })()
    return () => {
      active = false
    }
  }, [loadServices])

  function openAddModal() {
    setEditingService(null)
    setName('')
    setDescription('')
    setDurationStr('30')
    setFieldErrors({})
    setFormError(null)
    setFormOpen(true)
  }

  function openEditModal(service: Service) {
    setEditingService(service)
    setName(service.name)
    setDescription(service.description)
    setDurationStr(String(service.duration_minutes))
    setFieldErrors({})
    setFormError(null)
    setFormOpen(true)
  }

  async function handleSaveService(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase || saving) return

    setFormError(null)
    const parsed = serviceSchema.safeParse({
      name,
      description,
      durationMinutes: Number(durationStr),
    })

    if (!parsed.success) {
      const flattened = parsed.error.flatten().fieldErrors
      setFieldErrors({
        name: flattened.name?.[0],
        description: flattened.description?.[0],
        durationMinutes: flattened.durationMinutes?.[0],
      })
      return
    }

    setFieldErrors({})
    setSaving(true)

    try {
      if (editingService) {
        const { error: updateError } = await supabase
          .from('services')
          .update({
            name: parsed.data.name,
            description: parsed.data.description,
            duration_minutes: parsed.data.durationMinutes,
          })
          .eq('id', editingService.id)

        if (updateError) {
          setFormError(
            updateError.code === '23505'
              ? 'A clinic service with this name already exists.'
              : updateError.message,
          )
          return
        }

        setSuccessMessage(`Updated clinic service "${parsed.data.name}".`)
      } else {
        const { error: insertError } = await supabase.from('services').insert({
          name: parsed.data.name,
          description: parsed.data.description,
          duration_minutes: parsed.data.durationMinutes,
          is_active: true,
        })

        if (insertError) {
          setFormError(
            insertError.code === '23505'
              ? 'A clinic service with this name already exists.'
              : insertError.message,
          )
          return
        }

        setSuccessMessage(`Added new clinic service "${parsed.data.name}".`)
      }

      setFormOpen(false)
      await loadServices(true)
    } finally {
      setSaving(false)
    }
  }

  async function handleConfirmToggle() {
    if (!supabase || !toggleTarget || toggling) return

    setToggling(true)
    setError(null)
    setSuccessMessage(null)

    try {
      const nextActive = !toggleTarget.is_active
      const { error: updateError } = await supabase
        .from('services')
        .update({ is_active: nextActive })
        .eq('id', toggleTarget.id)

      if (updateError) {
        setError(updateError.message)
        setToggleTarget(null)
        return
      }

      setSuccessMessage(
        `"${toggleTarget.name}" is now ${nextActive ? 'Active (available for booking)' : 'Inactive (hidden from new bookings; history preserved)'}.`,
      )
      setToggleTarget(null)
      await loadServices(true)
    } finally {
      setToggling(false)
    }
  }

  return (
    <AdminLayout
      pageTitle="Clinic Services"
      pageSubtitle="Add, edit, or deactivate outpatient services without deleting historical appointment records."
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
            title="Outpatient Services"
            description="Deactivating a service hides it from new bookings while preserving all historical visits."
            action={
              <div className="flex flex-wrap items-center gap-2.5">
                <Button
                  type="button"
                  size="sm"
                  onClick={openAddModal}
                  leftIcon={<Plus className="h-4 w-4" />}
                >
                  Add Service
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  loading={refreshing}
                  onClick={() => void loadServices(true)}
                  leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
                >
                  Refresh
                </Button>
              </div>
            }
          />
          <CardContent>
            {loading ? (
              <div className="space-y-3 animate-pulse">
                {Array.from({ length: 3 }).map((_, idx) => (
                  <div key={idx} className="h-16 rounded-xl bg-canvas" />
                ))}
              </div>
            ) : services.length === 0 ? (
              <div className="rounded-xl border border-dashed border-line bg-canvas/50 p-8 text-center">
                <Stethoscope className="mx-auto h-8 w-8 text-muted/60" />
                <p className="mt-2 text-sm font-semibold text-ink">
                  No clinic services configured yet
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[740px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-line bg-canvas/70 text-xs font-bold tracking-wide text-muted uppercase">
                      <th className="px-4 py-3">Service Name</th>
                      <th className="px-4 py-3">Description</th>
                      <th className="px-4 py-3">Duration</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {services.map((service) => (
                      <tr key={service.id} className="hover:bg-canvas/40">
                        <td className="px-4 py-3.5 font-semibold text-ink">
                          {service.name}
                        </td>
                        <td className="px-4 py-3.5 text-xs text-muted max-w-sm">
                          {service.description || '—'}
                        </td>
                        <td className="px-4 py-3.5 text-xs font-semibold text-ink">
                          <span className="inline-flex items-center gap-1.5">
                            <Clock className="h-3.5 w-3.5 text-brand" />
                            {service.duration_minutes} mins
                          </span>
                        </td>
                        <td className="px-4 py-3.5">
                          <StatusBadge
                            status={service.is_active ? 'active' : 'inactive'}
                            label={service.is_active ? 'Active' : 'Inactive'}
                          />
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          <div className="flex flex-wrap justify-end gap-2">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => openEditModal(service)}
                              leftIcon={<Pencil className="h-3.5 w-3.5" />}
                            >
                              Edit
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant={
                                service.is_active ? 'outline' : 'secondary'
                              }
                              onClick={() => setToggleTarget(service)}
                              leftIcon={<Power className="h-3.5 w-3.5" />}
                              className={
                                service.is_active
                                  ? 'border-red-200 text-red-700 hover:border-red-300 hover:bg-red-50'
                                  : ''
                              }
                            >
                              {service.is_active ? 'Deactivate' : 'Activate'}
                            </Button>
                          </div>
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

      {/* Add / Edit Service Modal */}
      <Modal
        open={formOpen}
        title={editingService ? 'Edit Clinic Service' : 'Add Clinic Service'}
        description="Configure service details and appointment duration (5–240 minutes)."
        onClose={() => setFormOpen(false)}
        disableClose={saving}
      >
        <form onSubmit={handleSaveService} className="space-y-4" noValidate>
          {formError && (
            <div
              className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800"
              role="alert"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
              <p>{formError}</p>
            </div>
          )}

          <Input
            id="service-name"
            label="Service Name"
            placeholder="e.g., Pediatric Consultation"
            value={name}
            onChange={(e) => setName(e.target.value)}
            error={fieldErrors.name}
            disabled={saving}
            required
          />

          <div className="space-y-1.5">
            <label
              htmlFor="service-description"
              className="block text-sm font-semibold text-ink"
            >
              Description
            </label>
            <textarea
              id="service-description"
              rows={3}
              maxLength={500}
              placeholder="Brief overview of what this clinic service covers..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              disabled={saving}
              className="w-full rounded-lg border border-line bg-surface px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/70 focus:border-brand focus:outline-none focus:ring-4 focus:ring-brand/10 disabled:bg-canvas"
            />
            {fieldErrors.description && (
              <p className="text-xs font-medium text-red-700" role="alert">
                {fieldErrors.description}
              </p>
            )}
          </div>

          <Input
            id="service-duration"
            type="number"
            min={5}
            max={240}
            step={5}
            label="Duration (Minutes)"
            value={durationStr}
            onChange={(e) => setDurationStr(e.target.value)}
            error={fieldErrors.durationMinutes}
            hint="Used to calculate valid appointment time slots within operating hours."
            disabled={saving}
            required
          />

          <div className="flex flex-wrap justify-end gap-3 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setFormOpen(false)}
              disabled={saving}
            >
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              {saving
                ? 'Saving...'
                : editingService
                  ? 'Save Changes'
                  : 'Add Service'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Activate / Deactivate Confirmation Modal */}
      <Modal
        open={Boolean(toggleTarget)}
        title={
          toggleTarget?.is_active ? 'Deactivate Service' : 'Activate Service'
        }
        description={
          toggleTarget?.is_active
            ? 'Patients and staff will no longer see this service for new bookings, while past appointments remain preserved.'
            : 'This service will immediately become available for patient booking and walk-ins.'
        }
        onClose={() => setToggleTarget(null)}
        disableClose={toggling}
      >
        {toggleTarget && (
          <div className="space-y-4">
            <div className="rounded-xl border border-line bg-canvas/70 p-4 text-sm">
              <p className="font-bold text-ink">{toggleTarget.name}</p>
              <p className="mt-1 text-xs text-muted">
                {toggleTarget.duration_minutes} mins ·{' '}
                {toggleTarget.description || 'No description'}
              </p>
            </div>

            <div className="flex flex-wrap justify-end gap-3 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setToggleTarget(null)}
                disabled={toggling}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant={toggleTarget.is_active ? 'danger' : 'primary'}
                loading={toggling}
                onClick={() => void handleConfirmToggle()}
              >
                {toggling
                  ? 'Updating...'
                  : toggleTarget.is_active
                    ? 'Confirm Deactivation'
                    : 'Confirm Activation'}
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </AdminLayout>
  )
}
