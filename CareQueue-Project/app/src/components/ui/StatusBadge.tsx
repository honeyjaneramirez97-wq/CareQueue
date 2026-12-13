type BadgeStatus =
  | 'active'
  | 'inactive'
  | 'pending'
  | 'confirmed'
  | 'checked_in'
  | 'waiting'
  | 'serving'
  | 'in_progress'
  | 'completed'
  | 'cancelled'
  | 'skipped'

interface StatusBadgeProps {
  status: BadgeStatus
  label?: string
}

const statusStyles: Record<BadgeStatus, { classes: string; defaultLabel: string }> = {
  active: { classes: 'bg-emerald-50 text-emerald-800 ring-emerald-200', defaultLabel: 'Active' },
  confirmed: { classes: 'bg-emerald-50 text-emerald-800 ring-emerald-200', defaultLabel: 'Confirmed' },
  checked_in: { classes: 'bg-sky-50 text-sky-800 ring-sky-200', defaultLabel: 'Checked In' },
  serving: { classes: 'bg-blue-50 text-blue-800 ring-blue-200', defaultLabel: 'Serving' },
  in_progress: { classes: 'bg-indigo-50 text-indigo-800 ring-indigo-200', defaultLabel: 'In Progress' },
  pending: { classes: 'bg-amber-50 text-amber-800 ring-amber-200', defaultLabel: 'Pending' },
  waiting: { classes: 'bg-amber-50 text-amber-800 ring-amber-200', defaultLabel: 'Waiting' },
  completed: { classes: 'bg-stone-100 text-stone-700 ring-stone-200', defaultLabel: 'Completed' },
  skipped: { classes: 'bg-orange-50 text-orange-800 ring-orange-200', defaultLabel: 'Skipped' },
  inactive: { classes: 'bg-red-50 text-red-800 ring-red-200', defaultLabel: 'Inactive' },
  cancelled: { classes: 'bg-red-50 text-red-800 ring-red-200', defaultLabel: 'Cancelled' },
}

export function StatusBadge({ status, label }: StatusBadgeProps) {
  const config = statusStyles[status]
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${config.classes}`}
    >
      {label ?? config.defaultLabel}
    </span>
  )
}
