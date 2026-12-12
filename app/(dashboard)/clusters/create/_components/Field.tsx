import type { ReactNode } from 'react'
export const control =
  'min-h-11 w-full min-w-0 rounded-lg border border-(--card-border) bg-(--card-bg) px-3 py-2 text-sm text-primary-wh40k focus-visible:ring-2 focus-visible:ring-(--accent)'
export function Field({
  label,
  id,
  hint,
  error,
  required,
  children
}: {
  label: string
  id: string
  hint?: string
  error?: string
  required?: boolean
  children: ReactNode
}) {
  return (
    <div className="min-w-0 space-y-1">
      <label className="block text-sm font-semibold" htmlFor={id}>
        {label}
        {required && <span aria-hidden="true"> *</span>}
      </label>
      {children}
      {(hint || error) && (
        <p
          id={id + '-hint'}
          role={error ? 'alert' : undefined}
          className={
            error
              ? 'border-l-2 border-(--danger) pl-2 text-xs font-semibold text-primary-wh40k'
              : 'text-xs text-secondary-wh40k'
          }
        >
          {error || hint}
        </p>
      )}
    </div>
  )
}
export function SkipStep({
  checked,
  change,
  label
}: {
  checked: boolean
  change: (checked: boolean) => void
  label: string
}) {
  return (
    <label className="mb-2 flex min-h-11 cursor-pointer items-center gap-2 text-sm font-semibold">
      <input
        type="checkbox"
        className="size-5 rounded accent-(--accent)"
        checked={checked}
        onChange={(e) => change(e.target.checked)}
      />
      {label}
    </label>
  )
}
