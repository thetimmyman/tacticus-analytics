'use client'

import { ChevronDown } from 'lucide-react'
import {
  formatDamage,
  formatDuration,
  formatPercentage
} from '@tacticus/app-core/formatters'
import { Stat } from '@tacticus/ui-kit'
import { BossPortrait } from '@/app/components/ui/BossPortrait'
import { ChartErrorBoundary } from '@/app/components/error'
import {
  bossMetricTooltips,
  type TrendDirection
} from './boss-performance-tooltips'
import type {
  BossMetrics,
  DetailedLoopStat
} from './boss-performance-trends-types'
import { getProblemSeverityColor } from './boss-performance-trend-visuals'
import { PerformanceNotes } from './PerformanceNotes'

const direction = (trend: TrendDirection, lower = false) =>
  trend === 'unavailable'
    ? '—'
    : trend === 'stable'
      ? 'Steady'
      : (trend === 'improving') !== lower
        ? 'Up'
        : 'Down'
const timing = (minutes: number | null) =>
  minutes === null ? '—' : formatDuration(minutes * 60)
const priorities = {
  high: 'Needs attention',
  medium: 'Review',
  low: 'Performing well'
}

const percentChange = new Intl.NumberFormat('en-US', {
  style: 'percent',
  maximumFractionDigits: 1,
  signDisplay: 'exceptZero'
})

function LastChange({ rows }: { rows: DetailedLoopStat[] }) {
  const first = rows[0],
    previous = rows.at(-2),
    last = rows.at(-1)
  if (
    !first ||
    !last ||
    !previous ||
    previous.avgDamage <= 0 ||
    first.lap >= last.lap
  )
    return (
      <span className="text-xs text-secondary-wh40k max-sm:hidden">
        {last ? 'One lap' : 'No laps'}
      </span>
    )
  const maximum = Math.max(1, ...rows.map((item) => item.avgDamage))
  const points = rows.map((item) => ({
    x: 3 + (90 * (item.lap - first.lap)) / (last.lap - first.lap),
    y: 29 - (25 * item.avgDamage) / maximum,
    lap: item.lap
  }))
  const latest = points.at(-1)!
  return (
    <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 text-xs tabular-nums text-secondary-wh40k max-sm:col-span-2">
      <svg
        aria-hidden
        viewBox="0 0 96 32"
        className="h-auto w-20 max-w-full text-(--accent)"
      >
        <path d="M3 29H93" stroke="var(--card-border)" />
        {points.map((point, index) => {
          const start = points[index - 1]
          if (!start) return null
          return (
            <line
              key={point.lap}
              x1={start.x}
              y1={start.y}
              x2={point.x}
              y2={point.y}
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeDasharray={point.lap > start.lap + 1 ? '2 4' : undefined}
            />
          )
        })}
        <circle cx={latest.x} cy={latest.y} r="3" fill="currentColor" />
      </svg>
      <span>
        Lap {previous.lap} → {last.lap}{' '}
        <strong className="text-primary-wh40k">
          {percentChange.format(
            (last.avgDamage - previous.avgDamage) / previous.avgDamage
          )}
        </strong>
        <span className="sr-only"> average hit change</span>
      </span>
    </span>
  )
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
      <div className="grid grid-cols-2 gap-3 py-1 sm:grid-cols-3 lg:grid-cols-4">
        <Stat label="Hits averaged" value={boss.hitCount} />
        <Stat label="Total damage" value={formatDamage(boss.totalDamage)} />
        <Stat label="Tokens" value={boss.tokenCount ?? '—'} />
        <Stat label="Avg. hit" value={formatDamage(boss.averageDamagePerHit)} />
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
        <Stat label="Damage trend" value={direction(boss.timeTrend)} />
        <Stat label="Token trend" value={direction(boss.tokenTrend, true)} />
        <Stat
          label="Clear time trend"
          value={direction(boss.durationTrend, true)}
        />
        <Stat
          label="Avg. vs best"
          value={formatPercentage(boss.damageEfficiencyPct / 100, 1)}
        />
      </div>
      {boss.trendAnalysis && (
        <p className="mt-2 text-sm text-secondary-wh40k">
          Overall trend · {boss.trendAnalysis.direction} ·{' '}
          {Math.round(boss.trendAnalysis.confidence)}% confidence
        </p>
      )}
      <PerformanceNotes
        label="How to read this result"
        notes={[
          'Changes compare the last two measured laps. Differences below 5% count as steady. A dash means there is no comparison yet.',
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
                  'Tokens',
                  'Time span',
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
                  <td className="px-3 py-2">{row.tokenCount}</td>
                  <td className="px-3 py-2">{timing(row.durationMinutes)}</td>
                  <td className="px-3 py-2">{direction(row.trend)}</td>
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
  toggleBossExpansion
}: {
  bossMetrics: BossMetrics[]
  expandedBosses: Set<string>
  toggleBossExpansion: (bossId: string) => void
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
                className="grid min-h-11 w-full grid-cols-[1fr_auto] items-center gap-x-2 gap-y-1 p-3 text-left hover:bg-(--hover-bg) sm:grid-cols-[minmax(9rem,1.75fr)_1fr_1.25fr_0.8fr_1.35fr_auto]"
                onClick={() => toggleBossExpansion(key)}
              >
                <span className="flex min-w-0 items-center gap-2">
                  <span aria-hidden className="shrink-0 max-[365px]:hidden">
                    <BossPortrait
                      size="small"
                      bossName={boss.name}
                      lazy={false}
                      variant="portrait"
                    />
                  </span>
                  <span className="flex min-w-0 flex-col items-start gap-1">
                    <span className="font-semibold wrap-anywhere">{name}</span>
                    <span
                      className={`rounded border-l-2 px-1.5 py-0.5 text-xs text-primary-wh40k ${getProblemSeverityColor(boss.problemSeverity)}`}
                    >
                      {priorities[boss.problemSeverity]}
                    </span>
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
                    : `Avg. vs best · ${formatPercentage(boss.damageEfficiencyPct / 100, 1)}`}
                </span>
                <span className="text-xs tabular-nums text-secondary-wh40k">
                  {boss.tokenCount == null
                    ? boss.hitCount + (boss.hitCount === 1 ? ' hit' : ' hits')
                    : boss.tokenCount +
                      (boss.tokenCount === 1 ? ' token' : ' tokens')}
                </span>
                <LastChange rows={boss.rows} />
                <ChevronDown
                  aria-hidden
                  size={18}
                  className={`shrink-0 justify-self-end text-secondary-wh40k max-sm:col-start-3 max-sm:row-span-3 max-sm:row-start-1 ${expanded ? 'rotate-180' : ''}`}
                />
              </button>
              {expanded && <TargetDetails boss={boss} rows={boss.rows} />}
            </li>
          )
        })}
      </ul>
    </ChartErrorBoundary>
  )
}
