import { Lock, ChevronDown } from 'lucide-react'

/**
 * States inline exactly who can see the page, derived from the real predicate
 * (PLAYER_STATS_AUDIENCE), so widening access without updating it is visible.
 */

export interface PageAudienceNoticeProps {
  /** Most- to least-obvious. */
  audience: readonly string[]
  label?: string
  compact?: boolean
  footnote?: string
  className?: string
}

export function PageAudienceNotice({
  audience,
  compact = false,
  label = 'Restricted page',
  footnote,
  className = ''
}: PageAudienceNoticeProps) {
  if (audience.length === 0) return null
  if (compact) {
    const summary = (
      <span className="inline-flex min-h-11 min-w-0 items-center gap-2 py-1 text-xs text-secondary-wh40k">
        <Lock aria-hidden className="size-4 shrink-0" />
        <span className="wrap-anywhere">
          {label} {new Intl.ListFormat('en').format(audience)}
        </span>
        {footnote && (
          <ChevronDown
            aria-hidden
            className="ml-auto size-4 shrink-0 group-open:rotate-180"
          />
        )}
      </span>
    )
    return footnote ? (
      <details
        data-testid="page-audience-notice"
        className={`group min-w-0 ${className}`}
      >
        <summary className="flex cursor-pointer list-none rounded-md hover:text-primary-wh40k">
          {summary}
        </summary>
        <p className="pb-2 pl-6 text-sm text-secondary-wh40k">{footnote}</p>
      </details>
    ) : (
      summary
    )
  }

  return (
    <div
      className={`rounded-lg border border-(--card-border) bg-(--card-bg) px-3 py-2 ${className}`}
      data-testid="page-audience-notice"
    >
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 text-xs">
        <span className="inline-flex items-center gap-1.5 rounded-md bg-[color-mix(in_srgb,var(--danger)_18%,transparent)] px-2 py-1 font-semibold uppercase tracking-wide text-(--danger)">
          <Lock className="h-3 w-3" aria-hidden="true" />
          {label}
        </span>
        <span className="text-secondary-wh40k">visible to</span>
        {audience.map((who) => (
          <span
            key={who}
            className="rounded-md border border-(--card-border) px-2 py-1 text-primary-wh40k"
          >
            {who}
          </span>
        ))}
      </div>
      {footnote && (
        <p className="mt-1.5 text-[11px] leading-snug text-secondary-wh40k">
          {footnote}
        </p>
      )}
    </div>
  )
}
