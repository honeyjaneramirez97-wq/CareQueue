export type UserRole = 'patient' | 'staff' | 'doctor' | 'admin'
export type AccountStatus = 'active' | 'inactive'

export type AppointmentStatus =
  | 'pending'
  | 'confirmed'
  | 'checked_in'
  | 'in_progress'
  | 'completed'
  | 'cancelled'

export type QueueEntryType = 'appointment' | 'walk_in'

export type QueueStatus =
  | 'waiting'
  | 'serving'
  | 'in_progress'
  | 'completed'
  | 'skipped'
  | 'cancelled'

export interface Profile {
  id: string
  full_name: string
  username: string
  email: string
  role: UserRole
  status: AccountStatus
  created_at: string
  updated_at: string
}

export interface Service {
  id: string
  name: string
  description: string
  duration_minutes: number
  is_active: boolean
  created_at: string
  updated_at: string
}

export interface ClinicSchedule {
  id: string
  day_of_week: number // 0 = Sunday .. 6 = Saturday
  opening_time: string
  closing_time: string
  is_open: boolean
  created_at: string
  updated_at: string
}

export interface Appointment {
  id: string
  patient_id: string
  service_id: string
  doctor_id: string | null
  appointment_date: string
  appointment_time: string
  status: AppointmentStatus
  notes: string | null
  cancelled_reason: string | null
  cancelled_by: string | null
  cancelled_at: string | null
  created_at: string
  updated_at: string
}

export interface QueueEntry {
  id: string
  queue_date: string
  queue_seq: number
  queue_number: string
  entry_type: QueueEntryType
  appointment_id: string | null
  patient_id: string | null
  walkin_patient_name: string | null
  walkin_contact: string | null
  service_id: string
  doctor_id: string | null
  status: QueueStatus
  consultation_notes: string | null
  called_at: string | null
  completed_at: string | null
  created_by: string | null
  created_at: string
  updated_at: string
}

export interface DailyQueueSummary {
  currently_serving: string | null
  next_in_queue: string | null
  waiting_count: number
  completed_count: number
}
