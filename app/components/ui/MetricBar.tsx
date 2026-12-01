import type { ReactNode } from 'react'
import clsx from 'clsx'
import { Stat, type StatProps } from '@tacticus/ui-kit'
import { BarMeter, type BarMeterTone } from './BarMeter'

export interface MetricBarStat extends Pick<
  StatProps,
  'label' | 'value' | 'delta'
> {
  key: string
}

export interface MetricBarProps {
  /** Names the bar for assistive technology, so it is plain text. */
  label: string
  meta?: ReactNode
  /** 0..100 position of the bar. */
  value: number
  /** 0..100 goal tick. */
  target?: number
  tone?: BarMeterTone
  /** Up to four figures beside the bar; they stack under it on phones. */
  stats?: MetricBarStat[]
  className?: string
}

/**
 * One row of a leaderboard or progress list: identity, a thin bar with an optional
 * target tick, and a compact cluster of stats. Wide screens lay it out in a row;
 * below 640px the identity sits above the bar and the stats share one line.
 */
export function MetricBar({
  label,
  meta,
  value,
  target,
  tone = 'accent',
  stats = [],
  className
}: MetricBarProps) {
  return (
    <div
      className={clsx(
        'grid min-w-0 grid-cols-1 gap-1.5 px-(--kit-pad) py-(--kit-row-y) sm:grid-cols-[minmax(8rem,14rem)_minmax(6rem,1fr)_auto] sm:items-center sm:gap-3',
        className
      )}
    >
      <div className="min-w-0">
        <div className="break-words text-xs font-semibold text-primary-wh40k sm:text-sm">
          {label}
        </div>
        {meta && (
          <div className="text-micro text-secondary-wh40k sm:text-xs">
            {meta}
          </div>
        )}
      </div>
      <BarMeter
        value={value}
        target={target}
        tone={tone}
        size="xs"
        ariaLabel={label}
        animate={false}
      />
      {stats.length > 0 && (
        <div
          className="grid gap-x-3 sm:flex sm:gap-x-4"
          style={{
            gridTemplateColumns: `repeat(${stats.length}, minmax(0, 1fr))`
          }}
        >
          {stats.map(({ key, ...stat }) => (
            <Stat key={key} size="sm" {...stat} />
          ))}
        </div>
      )}
    </div>
  )
}
