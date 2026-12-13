import { useNavigate } from 'react-router-dom'
import { Construction, ShieldCheck } from 'lucide-react'
import { DashboardShell, type NavItem } from '../components/layout/DashboardShell'
import { Card, CardContent, CardHeader } from '../components/ui/Card'
import { StatusBadge } from '../components/ui/StatusBadge'
import { useAuth } from '../contexts/auth-context'
import { ROLE_DISPLAY_LABELS } from '../lib/auth-routes'

interface RoleDashboardPlaceholderProps {
  portalLabel: string
  pageTitle: string
  pageSubtitle: string
  navItems: NavItem[]
  plannedModules: string[]
}

export function RoleDashboardPlaceholder({
  portalLabel,
  pageTitle,
  pageSubtitle,
  navItems,
  plannedModules,
}: RoleDashboardPlaceholderProps) {
  const { profile, signOut } = useAuth()
  const navigate = useNavigate()

  async function handleSignOut() {
    await signOut()
    navigate('/login', { replace: true })
  }

  if (!profile) {
    return null
  }

  const roleLabel = ROLE_DISPLAY_LABELS[profile.role]

  return (
    <DashboardShell
      portalLabel={portalLabel}
      pageTitle={pageTitle}
      pageSubtitle={pageSubtitle}
      userName={profile.full_name}
      userRoleLabel={roleLabel}
      navItems={navItems}
      onSignOut={() => void handleSignOut()}
    >
      <div className="space-y-6">
        {/* Welcome & Under-Development Notice */}
        <section className="rounded-2xl bg-brand p-6 text-white shadow-md sm:p-8">
          <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold">
            <Construction className="h-3.5 w-3.5" />
            <span>Portal Under Development — Milestone 2</span>
          </div>
          <h2 className="mt-3 text-2xl font-extrabold sm:text-3xl">
            Welcome, {profile.full_name}
          </h2>
          <p className="mt-2 max-w-2xl text-sm text-white/90">
            You are signed in via Supabase Authentication and routed to the{' '}
            <strong>{roleLabel}</strong> portal based on your verified database
            profile. Full clinic workflow modules for this portal are scheduled
            for upcoming milestones.
          </p>
        </section>

        <div className="grid gap-6 lg:grid-cols-2">
          {/* Verified Session & Profile Card */}
          <Card>
            <CardHeader
              title="Authenticated Account Details"
              description="Loaded live from public.profiles via Supabase RLS"
              action={
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                  <ShieldCheck className="h-4 w-4" />
                  RLS Verified
                </span>
              }
            />
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <div>
                <p className="text-xs font-medium text-muted">Full Name</p>
                <p className="mt-1 text-sm font-semibold text-ink">
                  {profile.full_name}
                </p>
              </div>
              <div>
                <p className="text-xs font-medium text-muted">Username</p>
                <p className="mt-1 text-sm font-semibold text-ink">
                  {profile.username}
                </p>
              </div>
              <div>
                <p className="text-xs font-medium text-muted">Email Address</p>
                <p className="mt-1 break-all text-sm font-semibold text-ink">
                  {profile.email}
                </p>
              </div>
              <div>
                <p className="text-xs font-medium text-muted">Database Role</p>
                <p className="mt-1 text-sm font-semibold text-ink">
                  {roleLabel} ({profile.role})
                </p>
              </div>
              <div>
                <p className="text-xs font-medium text-muted">Account Status</p>
                <div className="mt-1">
                  <StatusBadge status={profile.status} />
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Planned Modules Card */}
          <Card>
            <CardHeader
              title="Upcoming Portal Modules"
              description="Features scheduled to be built for this role"
            />
            <CardContent>
              <ul className="space-y-2.5 text-sm text-ink">
                {plannedModules.map((moduleName) => (
                  <li key={moduleName} className="flex items-start gap-2.5">
                    <span
                      className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-brand"
                      aria-hidden="true"
                    />
                    <span>{moduleName}</span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </div>
      </div>
    </DashboardShell>
  )
}
