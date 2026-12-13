import type { ReactNode } from 'react'

interface StatCardProps {
  label: string
  value: string | number
  subtitle?: string
  icon: ReactNode
}

export function StatCard({ label, value, subtitle, icon }: StatCardProps) {
  return (
    <div className="rounded-xl border border-line bg-surface p-5 shadow-xs">
      <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-lg bg-brand-soft text-brand">
        {icon}
      </div>
      <p className="text-xs font-medium text-muted">{label}</p>
      <p className="mt-1 text-3xl font-extrabold tracking-tight text-brand">
        {value}
      </p>
      {subtitle && <p className="mt-1 text-xs text-muted">{subtitle}</p>}
    </div>
  )
}
