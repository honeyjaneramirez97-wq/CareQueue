import type { UserRole } from '../types/database'

export const ROLE_HOME_PATHS: Record<UserRole, string> = {
  patient: '/patient',
  staff: '/staff',
  doctor: '/doctor',
  admin: '/admin',
}

export const ROLE_DISPLAY_LABELS: Record<UserRole, string> = {
  patient: 'Patient',
  staff: 'Clinic Staff',
  doctor: 'Doctor',
  admin: 'Administrator',
}

export function getRoleHomePath(role: UserRole): string {
  return ROLE_HOME_PATHS[role]
}
