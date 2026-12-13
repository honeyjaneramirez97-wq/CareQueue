import type { ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  BarChart3,
  CalendarClock,
  LayoutDashboard,
  Stethoscope,
  Users,
} from 'lucide-react'
import { useAuth } from '../../contexts/auth-context'
import { ROLE_DISPLAY_LABELS } from '../../lib/auth-routes'
import { DashboardShell, type NavItem } from './DashboardShell'

const ADMIN_NAV_ITEMS: NavItem[] = [
  {
    to: '/admin',
    label: 'Dashboard',
    icon: <LayoutDashboard className="h-4 w-4" />,
    end: true,
  },
  {
    to: '/admin/users',
    label: 'User Management',
    icon: <Users className="h-4 w-4" />,
  },
  {
    to: '/admin/services',
    label: 'Clinic Services',
    icon: <Stethoscope className="h-4 w-4" />,
  },
  {
    to: '/admin/schedules',
    label: 'Schedules',
    icon: <CalendarClock className="h-4 w-4" />,
  },
  {
    to: '/admin/reports',
    label: 'Reports',
    icon: <BarChart3 className="h-4 w-4" />,
  },
]

interface AdminLayoutProps {
  pageTitle: string
  pageSubtitle?: string
  children: ReactNode
}

export function AdminLayout({
  pageTitle,
  pageSubtitle,
  children,
}: AdminLayoutProps) {
  const { profile, signOut } = useAuth()
  const navigate = useNavigate()

  async function handleSignOut() {
    await signOut()
    navigate('/login', { replace: true })
  }

  if (!profile) {
    return null
  }

  return (
    <DashboardShell
      portalLabel="Admin Portal"
      pageTitle={pageTitle}
      pageSubtitle={pageSubtitle}
      userName={profile.full_name}
      userRoleLabel={ROLE_DISPLAY_LABELS[profile.role]}
      navItems={ADMIN_NAV_ITEMS}
      onSignOut={() => void handleSignOut()}
    >
      {children}
    </DashboardShell>
  )
}
