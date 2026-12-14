import { useId, type HTMLAttributes, type ReactNode } from 'react'
import { cn } from './cn'

export type PanelVariant = 'default' | 'inset' | 'raised'

// Surfaces come from the runtime theme tokens only. `inset` is a recessed well
// (`--surface-well`, inner shadow); `raised` adds an outer shadow and a border
// mixed toward the accent, so the three differ by more than hue.
const variantStyles: Record<PanelVariant, string> = {
  default: 'border-(--card-border) bg-(--card-bg) shadow-xs',
  inset: 'border-(--card-border) bg-(--surface-well) shadow-inner',
  raised:
    'border-[color-mix(in_srgb,var(--accent)_40%,var(--card-border))] bg-(--card-bg) shadow-md'
}

export interface PanelProps extends Omit<HTMLAttributes<HTMLElement>, 'title'> {
  variant?: PanelVariant
  /** Small label above the title. */
  kicker?: ReactNode
  title?: ReactNode
  /** Secondary line under the title (counts, freshness, scope). */
  meta?: ReactNode
  /** Controls for the panel. They sit beside the title and wrap beneath it on phones. */
  actions?: ReactNode
  footer?: ReactNode
  /** Heading level of `title` (default 3). */
  headingLevel?: 2 | 3 | 4
  /** Drops the body padding, for a table or list that owns its own. */
  flush?: boolean
  as?: 'section' | 'div' | 'article'
}

/**
 * The one card container for compact displays. Padding and gaps read
 * `--kit-pad` and `--kit-gap` (globals.css), which tighten below 640px.
 * Pass `title` to make the panel a labelled region.
 */
export function Panel({
  variant = 'default',
  kicker,
  title,
  meta,
  actions,
  footer,
  headingLevel = 3,
  flush = false,
  as: Tag = 'section',
  className,
  children,
  ...props
}: PanelProps) {
  const titleId = useId()
  const Heading = `h${headingLevel}` as 'h2' | 'h3' | 'h4'
  const hasHeader = Boolean(kicker || title || meta || actions)
  return (
    <Tag
      aria-labelledby={title ? titleId : undefined}
      className={cn(
        'min-w-0 overflow-hidden rounded-xl border',
        variantStyles[variant],
        className
      )}
      {...props}
    >
      {hasHeader && (
        <div className="flex flex-wrap items-start gap-x-3 gap-y-1.5 border-b border-(--card-border) px-(--kit-pad) py-[calc(var(--kit-pad)*0.7)]">
          <div className="min-w-0 basis-full sm:flex-1 sm:basis-0">
            {kicker && (
              <div className="font-mono text-micro font-semibold uppercase tracking-[0.09em] text-secondary-wh40k">
                {kicker}
              </div>
            )}
            {title && (
              <Heading
                id={titleId}
                className="text-base font-semibold leading-snug tracking-[-0.01em] wrap-anywhere text-primary-wh40k"
              >
                {title}
              </Heading>
            )}
            {meta && (
              <div className="text-xs wrap-anywhere text-secondary-wh40k">
                {meta}
              </div>
            )}
          </div>
          {actions && (
            <div className="flex min-w-0 max-w-full basis-full flex-wrap items-center gap-1.5 sm:basis-auto sm:justify-end">
              {actions}
            </div>
          )}
        </div>
      )}
      <div className={cn(!flush && 'p-(--kit-pad)')}>{children}</div>
      {footer && (
        <div className="border-t border-(--card-border) px-(--kit-pad) py-[calc(var(--kit-pad)*0.6)] text-xs wrap-anywhere text-secondary-wh40k">
          {footer}
        </div>
      )}
    </Tag>
  )
}
