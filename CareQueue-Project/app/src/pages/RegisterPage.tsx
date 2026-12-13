import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { z } from 'zod'
import { AlertCircle, CheckCircle2, UserPlus } from 'lucide-react'
import clinicLogo from '../assets/branding/puericulture-logo.jpg'
import { Button } from '../components/ui/Button'
import { Input } from '../components/ui/Input'
import { useAuth } from '../contexts/auth-context'
import { getRoleHomePath } from '../lib/auth-routes'

const registerSchema = z
  .object({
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
    email: z.string().trim().email('Please enter a valid email address.'),
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters long.'),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match.',
  })

type RegisterErrors = Partial<
  Record<'fullName' | 'username' | 'email' | 'password' | 'confirmPassword', string>
>

export function RegisterPage() {
  const { signUp, isConfigured } = useAuth()
  const navigate = useNavigate()

  const [fullName, setFullName] = useState('')
  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [errors, setErrors] = useState<RegisterErrors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError(null)
    setSuccessMessage(null)

    const parsed = registerSchema.safeParse({
      fullName,
      username,
      email,
      password,
      confirmPassword,
    })

    if (!parsed.success) {
      const flattened = parsed.error.flatten().fieldErrors
      setErrors({
        fullName: flattened.fullName?.[0],
        username: flattened.username?.[0],
        email: flattened.email?.[0],
        password: flattened.password?.[0],
        confirmPassword: flattened.confirmPassword?.[0],
      })
      return
    }

    setErrors({})

    if (!isConfigured) {
      setFormError(
        'Backend registration is not connected yet. Configure VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in .env.local.',
      )
      return
    }

    setSubmitting(true)
    try {
      const result = await signUp({
        fullName: parsed.data.fullName,
        username: parsed.data.username,
        email: parsed.data.email,
        password: parsed.data.password,
      })

      if (result.error) {
        setFormError(result.error)
        return
      }

      if (result.requiresEmailConfirmation) {
        setSuccessMessage(
          result.message ??
            'Account created! Please check your email inbox to confirm your account before signing in.',
        )
        setFullName('')
        setUsername('')
        setEmail('')
        setPassword('')
        setConfirmPassword('')
        return
      }

      if (result.profile) {
        navigate(getRoleHomePath(result.profile.role), { replace: true })
      } else {
        navigate('/login', {
          replace: true,
          state: {
            message:
              result.message ??
              'Patient account created! You can now sign in.',
          },
        })
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas px-4 py-10">
      <main className="w-full max-w-lg rounded-2xl border border-line bg-surface p-8 shadow-xl shadow-brand/10 sm:p-10">
        <div className="flex flex-col items-center text-center">
          <img
            src={clinicLogo}
            alt="Puericulture Clinic Logo"
            className="h-16 w-16 rounded-full border border-line object-cover shadow-xs"
          />
          <h1 className="mt-3 text-2xl font-extrabold text-brand">
            Care<span className="text-brand-dark">Queue</span>
          </h1>
          <p className="mt-1 text-xs text-muted">
            Clinic Queue &amp; Appointment Management System
          </p>
        </div>

        <div className="mt-6 border-t border-line pt-6">
          <h2 className="text-xl font-bold text-ink">Create Patient Account</h2>
          <p className="mt-1 text-sm text-muted">
            Fill in your details below to register for online appointment
            booking.
          </p>
        </div>

        {!isConfigured && (
          <div
            className="mt-5 flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-3 text-xs text-amber-900"
            role="status"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
            <p>
              <strong>Configuration Required:</strong> Add{' '}
              <code className="font-mono">VITE_SUPABASE_URL</code> and{' '}
              <code className="font-mono">VITE_SUPABASE_PUBLISHABLE_KEY</code>{' '}
              to <code className="font-mono">.env.local</code> and restart the
              dev server.
            </p>
          </div>
        )}

        {formError && (
          <div
            className="mt-5 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-3 text-xs font-medium text-red-800"
            role="alert"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
            <p>{formError}</p>
          </div>
        )}

        {successMessage && (
          <div
            className="mt-5 flex items-start gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-xs font-medium text-emerald-900"
            role="status"
          >
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
            <div className="space-y-1.5">
              <p>{successMessage}</p>
              <Link
                to="/login"
                className="inline-block font-bold text-emerald-800 underline"
              >
                Go to Sign In
              </Link>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
          <Input
            id="reg-fullname"
            name="fullName"
            label="Full Name"
            placeholder="Enter your full name"
            autoComplete="name"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            error={errors.fullName}
            disabled={submitting}
            required
          />

          <Input
            id="reg-username"
            name="username"
            label="Username"
            placeholder="Choose a username"
            autoComplete="username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            error={errors.username}
            hint="3–50 characters: letters, numbers, dots, underscores, or hyphens (stored lowercase)."
            disabled={submitting}
            required
          />

          <Input
            id="reg-email"
            name="email"
            type="email"
            label="Email Address"
            placeholder="name@example.com"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            error={errors.email}
            disabled={submitting}
            required
          />

          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              id="reg-password"
              name="password"
              type="password"
              label="Password"
              placeholder="Minimum 8 characters"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              error={errors.password}
              disabled={submitting}
              required
            />

            <Input
              id="reg-confirm"
              name="confirmPassword"
              type="password"
              label="Confirm Password"
              placeholder="Re-enter password"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              error={errors.confirmPassword}
              disabled={submitting}
              required
            />
          </div>

          <div className="pt-2">
            <Button
              type="submit"
              size="lg"
              fullWidth
              loading={submitting}
              disabled={!isConfigured}
              leftIcon={<UserPlus className="h-4 w-4" />}
            >
              {submitting ? 'Creating Account...' : 'Create Account'}
            </Button>
          </div>
        </form>

        <p className="mt-6 text-center text-sm text-muted">
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-brand hover:underline">
            Sign in here
          </Link>
        </p>

        <p className="mt-3 text-center text-xs text-muted">
          Note: Public registration creates Patient accounts only. Clinic Staff
          and Doctor accounts are issued by the Administrator.
        </p>
      </main>
    </div>
  )
}
