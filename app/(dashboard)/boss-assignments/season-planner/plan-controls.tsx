import type { ReactNode } from 'react'

export const fieldClass =
  'input-wh40k block min-h-11 w-full min-w-0 rounded-lg border border-(--card-border) bg-(--bg-primary) px-2 text-base text-primary-wh40k placeholder:text-secondary-wh40k [--select-arrow-space:1.5rem] [background-size:16px_16px] [background-position:right_4px_center] aria-invalid:border-(--danger) sm:text-sm'
export const quietClass =
  'inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-(--card-border) px-2.5 text-sm font-medium text-primary-wh40k hover:bg-(--hover-bg) focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-(--primary) disabled:cursor-not-allowed disabled:opacity-55'
export const accentSecondaryClass =
  'inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-[color-mix(in_srgb,var(--primary)_55%,var(--card-border))] bg-(--workspace-current-bg) px-3 text-sm font-semibold text-primary-wh40k transition-colors hover:border-(--primary) hover:bg-[color-mix(in_srgb,var(--primary)_18%,transparent)] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-(--primary) disabled:cursor-not-allowed disabled:opacity-55'
export const primaryClass =
  'inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-lg bg-linear-to-r/srgb from-(--cta-from) to-(--cta-to) px-3 text-sm font-semibold text-on-cta-wh40k hover:filter-none hover:inset-ring-1 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-(--primary) disabled:cursor-not-allowed disabled:opacity-55'

export const validLookback = (value: string) =>
  /^\d+$/.test(value) && Number(value) >= 1 && Number(value) <= 180
export const validSeason = (value: string) =>
  value === '' ||
  (/^[1-9]\d*$/.test(value) && Number.isSafeInteger(Number(value)))
export const validTime = (value: string) =>
  value === '' ||
  (/^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d{2}:\d{2})$/.test(value) &&
    Number.isFinite(Date.parse(value)))
export const passName = (loopIndex: number) =>
  loopIndex === 0 ? 'First pass' : 'Loop ' + loopIndex

export type Destination = 'setup' | 'schedule' | 'saved' | 'strategy' | 'budget'
export function jumpTo(section: Destination) {
  const target = document.getElementById('planner-' + section)
  target?.focus({ preventScroll: true })
  target?.scrollIntoView?.({ block: 'start' })
}

export function Jump({
  to,
  children
}: {
  to: Destination
  children: ReactNode
}) {
  return (
    <button
      type="button"
      className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-semibold text-primary-wh40k hover:bg-(--hover-bg) focus-visible:outline-2 focus-visible:outline-(--primary)"
      onClick={() => jumpTo(to)}
    >
      {children}
    </button>
  )
}
