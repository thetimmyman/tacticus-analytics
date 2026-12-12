'use client'

import { ChevronDown } from 'lucide-react'
import {
  formatDamage,
  formatDuration,
  formatPercentage
} from '@tacticus/app-core/formatters'
import { Stat } from '@tacticus/ui-kit'
import { ChartErrorBoundary } from '@/app/components/error'
import type { DamageByBossLoopResult } from '@/app/lib/data/dashboard-calculations'
import {
  bossMetricTooltips,
  type TrendDirection
} from './boss-performance-tooltips'
import { type BossMetrics } from './boss-performance-trends-types'
import { getProblemSeverityColor } from './boss-performance-trend-visuals'
import { PerformanceNotes } from './PerformanceNotes'

export type DetailedLoopStat =
  DamageByBossLoopResult['detailedData'][number] & {
    lap: number
    trend: TrendDirection
    durationMinutes: number | null
  }

const timing = (minutes: number | null) =>
  minutes === null ? '—' : formatDuration(minutes * 60)
const priorities = {
  high: 'Needs attention',
  medium: 'Review',
  low: 'Performing well'
}

function TargetDetails({
  boss,
  rows
}: {
  boss: BossMetrics
  rows: DetailedLoopStat[]
}) {
  return (
    <div className="border-t border-(--card-border) px-3 py-2">
      <div className="grid grid-cols-2 gap-3 py-1 sm:grid-cols-4">
        <Stat label="Total damage" value={formatDamage(boss.totalDamage)} />
        <Stat label="Best hit" value={formatDamage(boss.maxDamage)} />
        <Stat
          label="Avg. time to kill"
          value={timing(boss.averageTimeToKill)}
        />
        <Stat
          label="Last time to kill"
          value={timing(boss.lastLoopTimeToKill)}
        />
        <Stat
          label="Damage per hour"
          value={
            boss.avgDamagePerHour === null
              ? '—'
              : formatDamage(boss.avgDamagePerHour)
          }
        />
        <Stat label="Damage trend" value={boss.timeTrend} />
        <Stat label="Token trend" value={boss.tokenTrend} />
        <Stat label="Priority" value={boss.problemSeverity} />
      </div>
      {boss.trendAnalysis && (
        <p className="mt-2 text-sm text-secondary-wh40k">
          Trend: {boss.trendAnalysis.direction} ·{' '}
          {Math.round(boss.trendAnalysis.confidence)}% confidence
        </p>
      )}
      <PerformanceNotes
        label="How to read this result"
        notes={[
          bossMetricTooltips.damageEfficiency(boss),
          bossMetricTooltips.tokenUsage(boss),
          bossMetricTooltips.timeToKill(boss),
          bossMetricTooltips.damagePerHour(boss),
          bossMetricTooltips.priority(boss),
          ...(boss.consistencyScore ? [bossMetricTooltips.analytics(boss)] : [])
        ]}
      />
      {rows.length ? (
        <div
          role="region"
          aria-label={boss.name + ' results by lap'}
          tabIndex={0}
          className="overflow-x-auto rounded-lg border border-(--card-border)"
        >
          <table className="w-full text-right text-xs whitespace-nowrap tabular-nums sm:text-sm">
            <thead className="text-secondary-wh40k">
              <tr>
                {[
                  'Lap',
                  'Best hit',
                  'Avg. hit',
                  'Total damage',
                  'Hits',
                  'Duration',
                  'Trend'
                ].map((name) => (
                  <th
                    scope="col"
                    key={name}
                    className="px-3 py-2 font-medium first:sticky first:left-0 first:bg-(--dropdown-bg-solid) first:text-left"
                  >
                    {name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.loop} className="border-t border-(--card-border)">
                  <th
                    scope="row"
                    className="sticky left-0 bg-(--dropdown-bg-solid) px-3 py-2 text-left font-semibold"
                  >
                    Lap {row.lap}
                  </th>
                  <td className="px-3 py-2">{formatDamage(row.maxDamage)}</td>
                  <td className="px-3 py-2">{formatDamage(row.avgDamage)}</td>
                  <td className="px-3 py-2">{formatDamage(row.totalDamage)}</td>
                  <td className="px-3 py-2">{row.hitCount}</td>
                  <td className="px-3 py-2">{timing(row.durationMinutes)}</td>
                  <td className="px-3 py-2">{row.trend}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-sm text-secondary-wh40k">
          No lap breakdown recorded for this target.
        </p>
      )}
    </div>
  )
}

export function BossPerformanceBossList({
  bossMetrics,
  expandedBosses,
  toggleBossExpansion,
  getDetailedLoopStats
}: {
  bossMetrics: BossMetrics[]
  expandedBosses: Set<string>
  toggleBossExpansion: (bossId: string) => void
  getDetailedLoopStats: (bossName: string, level: string) => DetailedLoopStat[]
}) {
  return (
    <ChartErrorBoundary chartName="Boss Performance Trends">
      <ul className="space-y-2">
        {bossMetrics.map((boss) => {
          const name = (boss.level + ' ' + boss.name).trim()
          const key = name + '-' + boss.encounterId
          const expanded = expandedBosses.has(key)
          return (
            <li
              key={key}
              className="min-w-0 overflow-hidden rounded-lg border border-(--card-border)"
            >
              <button
                type="button"
                aria-expanded={expanded}
                className="grid min-h-11 w-full grid-cols-[1fr_auto] items-center gap-x-2 gap-y-1 p-3 text-left hover:bg-(--hover-bg) sm:grid-cols-[minmax(8rem,1.6fr)_1fr_1fr_1fr_auto]"
                onClick={() => toggleBossExpansion(key)}
              >
                <span className="flex min-w-0 flex-col items-start gap-1">
                  <span className="font-semibold wrap-anywhere">{name}</span>
                  <span
                    className={`rounded border-l-2 px-1.5 py-0.5 text-xs text-primary-wh40k ${getProblemSeverityColor(boss.problemSeverity)}`}
                  >
                    {priorities[boss.problemSeverity]}
                  </span>
                </span>
                <span className="flex flex-col text-xs text-secondary-wh40k">
                  Avg. hit
                  <strong className="text-sm tabular-nums text-primary-wh40k">
                    {formatDamage(boss.averageDamagePerHit)}
                  </strong>
                </span>
                <span className="text-xs tabular-nums text-secondary-wh40k">
                  {boss.consistencyScore
                    ? `Consistency: ${boss.consistencyScore.score}/100 · ${boss.consistencyScore.rating}`
                    : `Variance: ${formatPercentage(boss.variance / 100, 0)}`}
                </span>
                <span className="text-xs tabular-nums text-secondary-wh40k">
                  {boss.hitCount} {boss.hitCount === 1 ? 'token' : 'tokens'}
                </span>
                <ChevronDown
                  aria-hidden
                  size={18}
                  className={`shrink-0 justify-self-end text-secondary-wh40k max-sm:col-start-3 max-sm:row-span-2 max-sm:row-start-1 ${expanded ? 'rotate-180' : ''}`}
                />
              </button>
              {expanded && (
                <TargetDetails
                  boss={boss}
                  rows={getDetailedLoopStats(boss.name, boss.level)}
                />
              )}
            </li>
          )
        })}
      </ul>
    </ChartErrorBoundary>
  )
}
