import { useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { z } from 'zod'
import { AlertCircle, CheckCircle2, LogIn, ShieldCheck } from 'lucide-react'
import clinicBg from '../assets/branding/clinic-background.jpg'
import clinicLogo from '../assets/branding/puericulture-logo.jpg'
import { Button } from '../components/ui/Button'
import { Input } from '../components/ui/Input'
import { useAuth } from '../contexts/auth-context'
import { getRoleHomePath } from '../lib/auth-routes'

const loginSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address.'),
  password: z.string().min(6, 'Password must be at least 6 characters.'),
})

interface LoginLocationState {
  message?: string
}

export function LoginPage() {
  const { signIn, authError, clearAuthError, isConfigured } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const locationState = location.state as LoginLocationState | null

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<{
    email?: string
    password?: string
  }>({})
  const [formError, setFormError] = useState<string | null>(null)

  const displayError = formError ?? authError

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError(null)
    clearAuthError()

    const parsed = loginSchema.safeParse({ email, password })
    if (!parsed.success) {
      const flattened = parsed.error.flatten().fieldErrors
      setFieldErrors({
        email: flattened.email?.[0],
        password: flattened.password?.[0],
      })
      return
    }

    setFieldErrors({})

    if (!isConfigured) {
      setFormError(
        'Backend authentication is not connected yet. Configure VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in .env.local.',
      )
      return
    }

    setSubmitting(true)
    try {
      const result = await signIn(parsed.data.email, parsed.data.password)
      if (result.error) {
        setFormError(result.error)
        return
      }

      if (result.profile) {
        navigate(getRoleHomePath(result.profile.role), { replace: true })
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas p-4 sm:p-6">
      <main className="grid w-full max-w-5xl overflow-hidden rounded-2xl border border-line bg-surface shadow-xl shadow-brand/10 md:grid-cols-2">
        {/* Left Brand Panel with Clinic Background & Logo */}
        <section className="relative flex flex-col justify-between overflow-hidden bg-brand-deeper p-8 text-white sm:p-12">
          <img
            src={clinicBg}
            alt=""
            aria-hidden="true"
            className="absolute inset-0 h-full w-full object-cover opacity-30"
          />
          <div
            className="absolute inset-0 bg-gradient-to-br from-brand/90 via-brand-dark/90 to-brand-deeper/95"
            aria-hidden="true"
          />

          <div className="relative z-10">
            <div className="flex items-center gap-4">
              <img
                src={clinicLogo}
                alt="Puericulture Clinic Logo"
                className="h-16 w-16 rounded-full border-2 border-white/80 bg-white object-cover shadow-md"
              />
              <div>
                <p className="text-xs font-semibold tracking-widest text-white/80 uppercase">
                  CQAMS
                </p>
                <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
                  CareQueue
                </h1>
              </div>
            </div>

            <p className="mt-4 max-w-sm text-sm leading-relaxed text-white/90">
              Clinic Queue &amp; Appointment Management System
            </p>
          </div>

          <div className="relative z-10 mt-12 space-y-3 md:mt-20">
            <h2 className="text-2xl font-bold leading-snug sm:text-3xl">
              Your Health, Our Priority.
            </h2>
            <p className="max-w-sm text-sm leading-relaxed text-white/85">
              Streamlined outpatient appointment scheduling, real-time queue
              monitoring, and coordinated clinic consultations.
            </p>
            <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3.5 py-1.5 text-xs font-medium text-white backdrop-blur-xs">
              <ShieldCheck className="h-4 w-4" />
              <span>Role-based access for Patients, Staff, Doctors &amp; Admins</span>
            </div>
          </div>
        </section>

        {/* Right Sign-In Form */}
        <section className="flex flex-col justify-center p-8 sm:p-12">
          <div>
            <span className="text-xs font-extrabold tracking-widest text-brand uppercase">
              Welcome to CareQueue
            </span>
            <h2 className="mt-2 text-2xl font-bold text-ink sm:text-3xl">
              Sign in to your account
            </h2>
            <p className="mt-1.5 text-sm text-muted">
              Enter your registered email and password to continue.
            </p>
          </div>

          {!isConfigured && (
            <div
              className="mt-6 flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-3 text-xs text-amber-900"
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

          {locationState?.message && !displayError && (
            <div
              className="mt-5 flex items-start gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-xs font-medium text-emerald-900"
              role="status"
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
              <p>{locationState.message}</p>
            </div>
          )}

          {displayError && (
            <div
              className="mt-5 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-3 text-xs font-medium text-red-800"
              role="alert"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
              <p>{displayError}</p>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
            <Input
              id="login-email"
              name="email"
              type="email"
              label="Email Address"
              placeholder="name@example.com"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              error={fieldErrors.email}
              disabled={submitting}
              required
            />

            <Input
              id="login-password"
              name="password"
              type="password"
              label="Password"
              placeholder="Enter your password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              error={fieldErrors.password}
              disabled={submitting}
              required
            />

            <div className="pt-2">
              <Button
                type="submit"
                size="lg"
                fullWidth
                loading={submitting}
                disabled={!isConfigured}
                leftIcon={<LogIn className="h-4 w-4" />}
              >
                {submitting ? 'Signing In...' : 'Sign In'}
              </Button>
            </div>
          </form>

          <p className="mt-6 text-center text-sm text-muted">
            New patient?{' '}
            <Link
              to="/register"
              className="font-semibold text-brand hover:underline"
            >
              Create a patient account
            </Link>
          </p>
        </section>
      </main>
    </div>
  )
}
