import type { ReactNode } from 'react'
import { cn } from './cn'

export interface PageHeaderProps {
  title: ReactNode
  kicker?: ReactNode
  /** Chips or short facts beside the title row, such as a scope or freshness. */
  meta?: ReactNode
  description?: ReactNode
  /** Page-level controls. They sit at the end on wide screens and wrap beneath on phones. */
  actions?: ReactNode
  /** Heading level of `title` (default 1). */
  headingLevel?: 1 | 2
  className?: string
}

/**
 * Title block for a page or a major section. The title wraps, never truncates.
 */
export function PageHeader({
  title,
  kicker,
  meta,
  description,
  actions,
  headingLevel = 1,
  className
}: PageHeaderProps) {
  const Heading = headingLevel === 1 ? 'h1' : 'h2'
  return (
    <header
      className={cn(
        'mb-(--kit-gap) flex min-w-0 flex-wrap items-start gap-x-4 gap-y-2',
        className
      )}
    >
      <div className="min-w-0 basis-full sm:flex-1 sm:basis-0">
        {kicker && (
          <div className="text-xs font-semibold uppercase tracking-wider text-secondary-wh40k">
            {kicker}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <Heading className="min-w-0 text-xl font-bold tracking-tight wrap-anywhere text-primary-wh40k sm:text-2xl">
            {title}
          </Heading>
          {meta}
        </div>
        {description && (
          <p className="mt-1 max-w-prose text-sm wrap-anywhere text-secondary-wh40k">
            {description}
          </p>
        )}
      </div>
      {actions && (
        <div className="flex min-w-0 max-w-full basis-full flex-wrap items-center gap-1.5 sm:basis-auto sm:justify-end">
          {actions}
        </div>
      )}
    </header>
  )
}
