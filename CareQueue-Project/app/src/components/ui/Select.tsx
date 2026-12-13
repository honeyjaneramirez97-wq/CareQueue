import type { SelectHTMLAttributes } from 'react'

interface SelectOption {
  value: string
  label: string
}

interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label: string
  options: SelectOption[]
  placeholder?: string
  error?: string
}

export function Select({
  id,
  label,
  options,
  placeholder,
  error,
  className = '',
  ...props
}: SelectProps) {
  const selectId = id || props.name

  return (
    <div className="space-y-1.5">
      <label
        htmlFor={selectId}
        className="block text-sm font-semibold text-ink"
      >
        {label}
      </label>
      <select
        id={selectId}
        className={[
          'w-full h-11 rounded-lg border bg-surface px-3.5 text-sm text-ink',
          'transition-colors focus:outline-none focus:ring-4',
          error
            ? 'border-red-500 focus:border-red-600 focus:ring-red-500/15'
            : 'border-line focus:border-brand focus:ring-brand/10',
          'disabled:bg-canvas disabled:text-muted disabled:cursor-not-allowed',
          className,
        ]
          .filter(Boolean)
          .join(' ')}
        aria-invalid={Boolean(error)}
        {...props}
      >
        {placeholder && <option value="">{placeholder}</option>}
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
      {error && (
        <p className="text-xs font-medium text-red-700" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}
