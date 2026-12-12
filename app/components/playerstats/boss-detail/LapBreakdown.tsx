'use client'

import { formatPercentageDiff } from '@tacticus/app-core/formatters'
import { formatDuration } from './format-duration'
import { lapScore, relativeChange, type LapRecord } from './report-laps'
import type { BossStatDetail } from '../types'

export function Change({ value }: { value: number | null }) {
  if (value == null)
    return (
      <span className="text-secondary-wh40k">
        <span className="sr-only">No earlier result</span>—
      </span>
    )
  return (
    <span
      className={
        value === 0
          ? 'text-secondary-wh40k'
          : value > 0
            ? 'text-(--success)'
            : 'text-(--danger)'
      }
    >
      {formatPercentageDiff(value, 1)}
    </span>
  )
}

export function precise(value: number | null | undefined) {
  return value == null || !Number.isFinite(value)
    ? '—'
    : Math.round(value).toLocaleString('en-US')
}

export function LapBreakdown({
  records,
  stats,
  failed,
  pending
}: {
  records: LapRecord[]
  stats: BossStatDetail
  failed: boolean
  pending: boolean
}) {
  if (!records.length)
    return (
      <p className="p-3 text-sm text-secondary-wh40k">
        {pending
          ? 'Loading laps…'
          : failed
            ? 'Lap details unavailable. Retry the player laps below.'
            : 'No loop details available for this boss'}
      </p>
    )
  return (
    <div className="space-y-2 p-2 sm:p-3">
      <p className="text-xs text-secondary-wh40k">
        Change compares average hits with the last recorded lap. Effective
        average excludes sweeps and zeroes. Score compares the lap average with
        the selected guild’s season average for this target.
      </p>
      <ol className="grid gap-2 sm:grid-cols-2 xl:grid-cols-1">
        {records.map((row, index) => {
          const prior = records[index - 1]
          const change = relativeChange(
            row.hitCount ? row.avgDamage : null,
            prior?.hitCount ? prior.avgDamage : null
          )
          const score = lapScore(row, stats)
          const metrics = [
            ['Total', precise(row.totalDamage)],
            ['Avg hit', precise(row.hitCount ? row.avgDamage : null)],
            ['Best hit', precise(row.hitCount ? row.maxDamage : null)],
            ['Effective avg', precise(row.effAvgDamage)],
            ['Score', score?.toFixed(2) ?? '—'],
            ['Time', row.seconds != null ? formatDuration(row.seconds) : '—'],
            ['Hits', row.hitCount],
            ['Sweeps', row.sweepCount],
            ['One-shots', row.oneShotCount],
            ['Crashes', row.crashCount]
          ] as const
          return (
            <li
              key={row.loop}
              className="min-w-0 rounded-lg border border-(--card-border) bg-(--card-bg) p-2.5 text-left text-sm xl:flex xl:items-center xl:gap-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-x-3 xl:flex-col xl:items-start">
                <strong className="whitespace-nowrap">Lap {row.lap}</strong>
                <span className="text-xs font-semibold">
                  <Change value={change} />
                </span>
              </div>
              <dl className="mt-2 grid flex-1 grid-cols-3 gap-x-2 gap-y-1.5 tabular-nums min-[430px]:grid-cols-4 sm:grid-cols-3 md:grid-cols-4 xl:mt-0 xl:grid-cols-[repeat(6,minmax(0,1.25fr))_repeat(4,minmax(0,1fr))] xl:text-right">
                {metrics.map(([name, value]) => (
                  <div key={name} className="min-w-0 wrap-anywhere">
                    <dt className="text-xs text-secondary-wh40k">{name}</dt>
                    <dd className="font-medium">{value ?? '—'}</dd>
                  </div>
                ))}
              </dl>
            </li>
          )
        })}
      </ol>
    </div>
  )
}
