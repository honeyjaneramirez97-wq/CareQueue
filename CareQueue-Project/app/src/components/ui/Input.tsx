import type { InputHTMLAttributes } from 'react'

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string
  error?: string
  hint?: string
}

export function Input({
  id,
  label,
  error,
  hint,
  className = '',
  ...props
}: InputProps) {
  const inputId = id || props.name

  return (
    <div className="space-y-1.5">
      <label
        htmlFor={inputId}
        className="block text-sm font-semibold text-ink"
      >
        {label}
      </label>
      <input
        id={inputId}
        className={[
          'w-full h-11 rounded-lg border bg-surface px-3.5 text-sm text-ink placeholder:text-muted/70',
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
      />
      {error ? (
        <p className="text-xs font-medium text-red-700" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className="text-xs text-muted">{hint}</p>
      ) : null}
    </div>
  )
}
