import type { ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  CalendarCheck,
  ClipboardList,
  History,
  LayoutDashboard,
} from 'lucide-react'
import { useAuth } from '../../contexts/auth-context'
import { ROLE_DISPLAY_LABELS } from '../../lib/auth-routes'
import { DashboardShell, type NavItem } from './DashboardShell'

const DOCTOR_NAV_ITEMS: NavItem[] = [
  {
    to: '/doctor',
    label: 'Dashboard',
    icon: <LayoutDashboard className="h-4 w-4" />,
    end: true,
  },
  {
    to: '/doctor/queue',
    label: 'Assigned Queue',
    icon: <ClipboardList className="h-4 w-4" />,
  },
  {
    to: '/doctor/appointments',
    label: 'Assigned Appointments',
    icon: <CalendarCheck className="h-4 w-4" />,
  },
  {
    to: '/doctor/history',
    label: 'Consultation History',
    icon: <History className="h-4 w-4" />,
  },
]

interface DoctorLayoutProps {
  pageTitle: string
  pageSubtitle?: string
  children: ReactNode
}

export function DoctorLayout({
  pageTitle,
  pageSubtitle,
  children,
}: DoctorLayoutProps) {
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
      portalLabel="Doctor Portal"
      pageTitle={pageTitle}
      pageSubtitle={pageSubtitle}
      userName={`Dr. ${profile.full_name}`}
      userRoleLabel={ROLE_DISPLAY_LABELS[profile.role]}
      navItems={DOCTOR_NAV_ITEMS}
      onSignOut={() => void handleSignOut()}
    >
      {children}
    </DashboardShell>
  )
}
