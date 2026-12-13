import type { ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  CalendarCheck,
  Clock,
  LayoutDashboard,
  Stethoscope,
  UserCircle,
} from 'lucide-react'
import { useAuth } from '../../contexts/auth-context'
import { ROLE_DISPLAY_LABELS } from '../../lib/auth-routes'
import { DashboardShell, type NavItem } from './DashboardShell'

const PATIENT_NAV_ITEMS: NavItem[] = [
  {
    to: '/patient',
    label: 'Dashboard',
    icon: <LayoutDashboard className="h-4 w-4" />,
    end: true,
  },
  {
    to: '/patient/services',
    label: 'Clinic Services',
    icon: <Stethoscope className="h-4 w-4" />,
  },
  {
    to: '/patient/appointments',
    label: 'My Appointments',
    icon: <CalendarCheck className="h-4 w-4" />,
  },
  {
    to: '/patient/queue',
    label: 'Queue Monitor',
    icon: <Clock className="h-4 w-4" />,
  },
  {
    to: '/patient/profile',
    label: 'My Profile',
    icon: <UserCircle className="h-4 w-4" />,
  },
]

interface PatientLayoutProps {
  pageTitle: string
  pageSubtitle?: string
  children: ReactNode
}

export function PatientLayout({
  pageTitle,
  pageSubtitle,
  children,
}: PatientLayoutProps) {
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
      portalLabel="Patient Portal"
      pageTitle={pageTitle}
      pageSubtitle={pageSubtitle}
      userName={profile.full_name}
      userRoleLabel={ROLE_DISPLAY_LABELS[profile.role]}
      navItems={PATIENT_NAV_ITEMS}
      onSignOut={() => void handleSignOut()}
    >
      {children}
    </DashboardShell>
  )
}
