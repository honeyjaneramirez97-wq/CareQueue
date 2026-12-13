import { useState, type FormEvent } from 'react'
import { z } from 'zod'
import {
  AlertCircle,
  CheckCircle2,
  Pencil,
  Save,
  ShieldCheck,
  X,
} from 'lucide-react'
import { PatientLayout } from '../../components/layout/PatientLayout'
import { Button } from '../../components/ui/Button'
import { Card, CardContent, CardHeader } from '../../components/ui/Card'
import { Input } from '../../components/ui/Input'
import { StatusBadge } from '../../components/ui/StatusBadge'
import { useAuth } from '../../contexts/auth-context'
import { ROLE_DISPLAY_LABELS } from '../../lib/auth-routes'
import { supabase } from '../../lib/supabase'

const profileUpdateSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, 'Full name must be at least 2 characters.')
    .max(100, 'Full name must not exceed 100 characters.'),
  username: z
    .string()
    .trim()
    .min(3, 'Username must be 3 to 50 characters.')
    .max(50, 'Username must be 3 to 50 characters.')
    .regex(
      /^[a-zA-Z0-9._-]+$/,
      'Use letters, numbers, dots, underscores, or hyphens only.',
    ),
})

export function PatientProfilePage() {
  const { profile, refreshProfile } = useAuth()

  const [isEditing, setIsEditing] = useState(false)
  const [fullName, setFullName] = useState(profile?.full_name ?? '')
  const [username, setUsername] = useState(profile?.username ?? '')
  const [saving, setSaving] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<{
    fullName?: string
    username?: string
  }>({})
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)

  if (!profile) {
    return null
  }

  const avatarInitial = profile.full_name.trim().charAt(0).toUpperCase() || 'P'

  function startEditing() {
    if (!profile) return
    setFullName(profile.full_name)
    setUsername(profile.username)
    setFieldErrors({})
    setError(null)
    setSuccess(null)
    setIsEditing(true)
  }

  function cancelEditing() {
    if (!profile) return
    setFullName(profile.full_name)
    setUsername(profile.username)
    setFieldErrors({})
    setError(null)
    setIsEditing(false)
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase || !profile) return

    setError(null)
    setSuccess(null)

    const parsed = profileUpdateSchema.safeParse({ fullName, username })
    if (!parsed.success) {
      const flattened = parsed.error.flatten().fieldErrors
      setFieldErrors({
        fullName: flattened.fullName?.[0],
        username: flattened.username?.[0],
      })
      return
    }

    setFieldErrors({})
    setSaving(true)

    try {
      const normalizedUsername = parsed.data.username.toLowerCase()
      const { error: updateError } = await supabase
        .from('profiles')
        .update({
          full_name: parsed.data.fullName,
          username: normalizedUsername,
        })
        .eq('id', profile.id)

      if (updateError) {
        if (updateError.code === '23505') {
          setError(
            'That username is already taken. Please choose a different username.',
          )
        } else {
          setError(updateError.message)
        }
        return
      }

      await refreshProfile()
      setSuccess('Your profile details have been updated.')
      setIsEditing(false)
    } finally {
      setSaving(false)
    }
  }

  return (
    <PatientLayout
      pageTitle="My Profile"
      pageSubtitle="View and manage your personal CareQueue account information."
    >
      <div className="max-w-3xl space-y-6">
        <Card>
          <CardHeader
            title="Account Information"
            description="Verified against your CareQueue patient profile"
            action={
              !isEditing ? (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={startEditing}
                  leftIcon={<Pencil className="h-3.5 w-3.5" />}
                >
                  Edit Profile
                </Button>
              ) : null
            }
          />
          <CardContent className="space-y-6">
            {/* Profile Summary Banner */}
            <div className="flex flex-wrap items-center gap-4 rounded-xl bg-brand-soft/75 p-5">
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-brand text-2xl font-extrabold text-white shadow-xs">
                {avatarInitial}
              </div>
              <div className="min-w-0 flex-1">
                <h2 className="truncate text-lg font-bold text-ink">
                  {profile.full_name}
                </h2>
                <p className="text-xs font-semibold text-brand">
                  {ROLE_DISPLAY_LABELS[profile.role]} Account
                </p>
              </div>
              <StatusBadge status={profile.status} />
            </div>

            {error && (
              <div
                className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-3 text-xs font-medium text-red-800"
                role="alert"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
                <p>{error}</p>
              </div>
            )}

            {success && (
              <div
                className="flex items-start gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-xs font-medium text-emerald-900"
                role="status"
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                <p>{success}</p>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-5" noValidate>
              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  id="profile-fullname"
                  name="fullName"
                  label="Full Name"
                  value={isEditing ? fullName : profile.full_name}
                  onChange={(e) => setFullName(e.target.value)}
                  error={fieldErrors.fullName}
                  disabled={!isEditing || saving}
                  required
                />

                <Input
                  id="profile-username"
                  name="username"
                  label="Username"
                  value={isEditing ? username : profile.username}
                  onChange={(e) => setUsername(e.target.value)}
                  error={fieldErrors.username}
                  hint={
                    isEditing
                      ? 'Stored in lowercase (3–50 chars, letters/numbers/._-).'
                      : undefined
                  }
                  disabled={!isEditing || saving}
                  required
                />

                <Input
                  id="profile-email"
                  name="email"
                  label="Email Address"
                  value={profile.email}
                  disabled
                  hint="Managed through authentication settings."
                />

                <Input
                  id="profile-role"
                  name="role"
                  label="Account Role"
                  value={ROLE_DISPLAY_LABELS[profile.role]}
                  disabled
                  hint="Restricted field managed by clinic administrators."
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-canvas/60 px-4 py-3">
                <div className="flex items-center gap-2 text-xs text-muted">
                  <ShieldCheck className="h-4 w-4 text-emerald-700" />
                  <span>Account Status</span>
                </div>
                <StatusBadge status={profile.status} />
              </div>

              {isEditing && (
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <Button
                    type="submit"
                    loading={saving}
                    leftIcon={<Save className="h-4 w-4" />}
                  >
                    {saving ? 'Saving...' : 'Save Changes'}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={cancelEditing}
                    disabled={saving}
                    leftIcon={<X className="h-4 w-4" />}
                  >
                    Cancel
                  </Button>
                </div>
              )}
            </form>
          </CardContent>
        </Card>
      </div>
    </PatientLayout>
  )
}
