export const CLINIC_TIMEZONE = 'Asia/Manila'

export const DAY_OF_WEEK_LABELS: Record<number, string> = {
  0: 'Sunday',
  1: 'Monday',
  2: 'Tuesday',
  3: 'Wednesday',
  4: 'Thursday',
  5: 'Friday',
  6: 'Saturday',
}

/**
 * Returns today's date in Asia/Manila as YYYY-MM-DD.
 */
export function getClinicTodayISO(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: CLINIC_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date())
}

/**
 * Returns today's day_of_week (0 = Sunday .. 6 = Saturday) in Asia/Manila.
 */
export function getClinicTodayDayOfWeek(): number {
  const weekday = new Intl.DateTimeFormat('en-US', {
    timeZone: CLINIC_TIMEZONE,
    weekday: 'short',
  }).format(new Date())

  const map: Record<string, number> = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
  }
  return map[weekday] ?? 0
}

/**
 * Returns the day_of_week (0 = Sunday .. 6 = Saturday) for a YYYY-MM-DD date string
 * without browser-timezone day shifting.
 */
export function getDayOfWeekFromISODate(dateISO: string): number | null {
  const [year, month, day] = dateISO.split('-').map(Number)
  if (!year || !month || !day) {
    return null
  }
  return new Date(Date.UTC(year, month - 1, day, 12, 0, 0)).getUTCDay()
}

/**
 * Returns the current time in Asia/Manila as minutes since midnight (0..1439).
 */
export function getClinicNowMinutes(): number {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: CLINIC_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(new Date())

  const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? '0')
  const minute = Number(parts.find((p) => p.type === 'minute')?.value ?? '0')
  return (hour % 24) * 60 + minute
}

/**
 * Parses a PostgreSQL TIME string ("08:00:00" or "17:30") into minutes since midnight.
 */
export function parseTimeToMinutes(timeValue: string): number | null {
  const [hourStr, minStr] = timeValue.split(':')
  const hour = Number(hourStr)
  const minute = Number(minStr ?? '0')
  if (Number.isNaN(hour) || Number.isNaN(minute)) {
    return null
  }
  return hour * 60 + minute
}

/**
 * Converts minutes since midnight to a PostgreSQL TIME string ("HH:MM:00").
 */
export function minutesToPGTime(totalMinutes: number): string {
  const hours = Math.floor(totalMinutes / 60)
  const minutes = totalMinutes % 60
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:00`
}

/**
 * Formats a PostgreSQL TIME string ("08:00:00" or "17:30") into "8:00 AM" / "5:30 PM".
 */
export function formatClinicTime(timeValue: string): string {
  const parts = timeValue.split(':')
  const hourNum = Number(parts[0])
  const minuteNum = Number(parts[1] ?? '0')

  if (Number.isNaN(hourNum) || Number.isNaN(minuteNum)) {
    return timeValue
  }

  const period = hourNum >= 12 ? 'PM' : 'AM'
  const hour12 = hourNum % 12 === 0 ? 12 : hourNum % 12
  const minuteStr = String(minuteNum).padStart(2, '0')
  return `${hour12}:${minuteStr} ${period}`
}

/**
 * Formats a PostgreSQL DATE string ("YYYY-MM-DD") into a readable clinic date (e.g., "Sat, Dec 5, 2026").
 */
export function formatClinicDate(dateISO: string): string {
  const [year, month, day] = dateISO.split('-').map(Number)
  if (!year || !month || !day) {
    return dateISO
  }
  const dt = new Date(Date.UTC(year, month - 1, day, 12, 0, 0))
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(dt)
}

export interface TimeSlotOption {
  value: string // "HH:MM:00"
  label: string // "8:00 AM – 8:20 AM"
}

/**
 * Generates valid appointment time slots based strictly on clinic opening/closing times,
 * the selected service duration, and Asia/Manila current time (for same-day bookings).
 */
export function generateAvailableTimeSlots(
  openingTime: string,
  closingTime: string,
  durationMinutes: number,
  isToday: boolean,
): TimeSlotOption[] {
  const openMins = parseTimeToMinutes(openingTime)
  const closeMins = parseTimeToMinutes(closingTime)

  if (
    openMins === null ||
    closeMins === null ||
    durationMinutes <= 0 ||
    closeMins <= openMins
  ) {
    return []
  }

  const nowManilaMins = isToday ? getClinicNowMinutes() : -1
  const slots: TimeSlotOption[] = []

  for (
    let start = openMins;
    start + durationMinutes <= closeMins;
    start += durationMinutes
  ) {
    // For same-day appointments, match PostgreSQL's appointment_time > v_time_manila rule
    if (isToday && start <= nowManilaMins) {
      continue
    }

    const startPG = minutesToPGTime(start)
    const endPG = minutesToPGTime(start + durationMinutes)
    slots.push({
      value: startPG,
      label: `${formatClinicTime(startPG)} – ${formatClinicTime(endPG)}`,
    })
  }

  return slots
}
