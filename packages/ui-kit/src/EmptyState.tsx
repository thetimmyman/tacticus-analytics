import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import clsx from 'clsx'

export interface EmptyStateProps {
  icon?: LucideIcon
  title?: ReactNode
  children?: ReactNode
  action?: ReactNode
  /** Defaults to `md`. */
  size?: 'sm' | 'md' | 'lg'
  className?: string
}

const sizeClass = {
  sm: 'p-4 gap-2',
  md: 'px-4 py-6 gap-2 sm:p-8 sm:gap-3',
  lg: 'px-4 py-8 gap-3 sm:p-12 sm:gap-4'
} as const

export function EmptyState({
  icon: EmptyIcon,
  title,
  children,
  action,
  size = 'md',
  className
}: EmptyStateProps) {
  return (
    <div
      className={clsx(
        'flex flex-col items-center justify-center text-center text-secondary-wh40k',
        sizeClass[size],
        className
      )}
    >
      {EmptyIcon && (
        <EmptyIcon className="size-9 text-secondary-wh40k" aria-hidden="true" />
      )}
      {title && (
        <p className="max-w-full text-sm font-semibold wrap-anywhere text-primary-wh40k">
          {title}
        </p>
      )}
      {children && (
        <div className="max-w-prose text-sm wrap-anywhere">{children}</div>
      )}
      {action && <div className="max-w-full pt-1">{action}</div>}
    </div>
  )
}
