import type { ReactNode } from 'react'
import { ArrowDown, ArrowUp, Minus } from 'lucide-react'
import { cn } from './cn'

export type StatSize = 'sm' | 'md' | 'lg'
export type StatDeltaDirection = 'up' | 'down' | 'flat'
/** Whether the change is favourable. Independent of direction (a fall in losses is good). */
export type StatDeltaTone = 'neutral' | 'good' | 'bad'

export interface StatDelta {
  /** The change as the reader should see it, e.g. `3.2%` or `12`. Do not rely on a sign. */
  value: ReactNode
  direction: StatDeltaDirection
  tone?: StatDeltaTone
}

export interface StatProps {
  label: ReactNode
  value: ReactNode
  delta?: StatDelta
  size?: StatSize
  align?: 'start' | 'end'
  className?: string
}

const valueSize: Record<StatSize, string> = {
  sm: 'text-sm',
  md: 'text-sm sm:text-base',
  lg: 'text-base sm:text-xl'
}

const directionIcon = {
  up: ArrowUp,
  down: ArrowDown,
  flat: Minus
} as const

const directionWord: Record<StatDeltaDirection, string> = {
  up: 'Increase',
  down: 'Decrease',
  flat: 'No change'
}

const toneWord: Record<StatDeltaTone, string> = {
  neutral: '',
  good: ', favourable',
  bad: ', unfavourable'
}

// Only the arrow takes the status colour. The words stay in the text colour, and the
// arrow shape and screen-reader text carry direction and tone.
const toneIcon: Record<StatDeltaTone, string> = {
  neutral: 'text-secondary-wh40k',
  good: 'text-(--success)',
  bad: 'text-(--danger)'
}

/**
 * Unboxed label and value. Use inside a `Panel` or a `MetricBar`; a boxed tile
 * is `MetricCard`. Numbers use tabular figures so columns of stats line up.
 */
export function Stat({
  label,
  value,
  delta,
  size = 'md',
  align = 'start',
  className
}: StatProps) {
  const tone = delta?.tone ?? 'neutral'
  const DeltaIcon = delta ? directionIcon[delta.direction] : null
  return (
    <div
      className={cn(
        'flex min-w-0 flex-col',
        align === 'end' && 'items-end text-right',
        className
      )}
    >
      <span className="text-micro font-semibold uppercase tracking-wide text-secondary-wh40k">
        {label}
      </span>
      <span
        className={cn(
          'font-semibold tabular-nums text-primary-wh40k',
          valueSize[size]
        )}
      >
        {value}
      </span>
      {delta && DeltaIcon && (
        <span className="inline-flex items-center gap-0.5 text-micro tabular-nums text-secondary-wh40k sm:text-xs">
          <DeltaIcon
            className={cn('h-3 w-3 shrink-0', toneIcon[tone])}
            aria-hidden="true"
          />
          <span className="sr-only">
            {directionWord[delta.direction]}
            {toneWord[tone]}:{' '}
          </span>
          {delta.value}
        </span>
      )}
    </div>
  )
}
