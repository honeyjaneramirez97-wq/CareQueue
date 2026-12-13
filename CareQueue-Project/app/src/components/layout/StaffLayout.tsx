import type { ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  CalendarCheck,
  LayoutDashboard,
  ListOrdered,
  UserPlus,
} from 'lucide-react'
import { useAuth } from '../../contexts/auth-context'
import { ROLE_DISPLAY_LABELS } from '../../lib/auth-routes'
import { DashboardShell, type NavItem } from './DashboardShell'

const STAFF_NAV_ITEMS: NavItem[] = [
  {
    to: '/staff',
    label: 'Dashboard',
    icon: <LayoutDashboard className="h-4 w-4" />,
    end: true,
  },
  {
    to: '/staff/appointments',
    label: 'Appointments',
    icon: <CalendarCheck className="h-4 w-4" />,
  },
  {
    to: '/staff/queue',
    label: 'Queue Management',
    icon: <ListOrdered className="h-4 w-4" />,
  },
  {
    to: '/staff/walk-in',
    label: 'Walk-in Registration',
    icon: <UserPlus className="h-4 w-4" />,
  },
]

interface StaffLayoutProps {
  pageTitle: string
  pageSubtitle?: string
  children: ReactNode
}

export function StaffLayout({
  pageTitle,
  pageSubtitle,
  children,
}: StaffLayoutProps) {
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
      portalLabel="Clinic Staff Portal"
      pageTitle={pageTitle}
      pageSubtitle={pageSubtitle}
      userName={profile.full_name}
      userRoleLabel={ROLE_DISPLAY_LABELS[profile.role]}
      navItems={STAFF_NAV_ITEMS}
      onSignOut={() => void handleSignOut()}
    >
      {children}
    </DashboardShell>
  )
}
