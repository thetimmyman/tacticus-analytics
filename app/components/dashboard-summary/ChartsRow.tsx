'use client'

import { useState } from 'react'
import { Panel } from '@tacticus/ui-kit'
import { ReportStatus, type ReportState } from './ReportStatus'
import { getBossDisplayName } from '@/app/lib/resolvers/boss-identity'
import {
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  LineChart,
  Line
} from '@/app/components/RechartsWrapper'
import {
  formatNumber,
  formatDamage,
  formatPercentage
} from '@tacticus/app-core/formatters'
import { asNumericTooltipFormatter } from '@tacticus/charting/tooltip'
import {
  getRarityPrefix,
  normalizeRarity
} from '@tacticus/app-core/rarity-utils'
import { ChartErrorBoundary } from '@/app/components/error'
import {
  COLORS,
  tooltipStyles,
  axisStyles,
  gridStyles,
  lineChartMargins
} from '@/app/components/dashboard-summary/chart-config'
import { resolveLoopBossLabel } from '@/app/components/dashboard-summary/coerce'
import { CustomPieTooltip } from '@/app/components/dashboard-summary/CustomPieTooltip'
import type { BossPerformanceSummary } from '@/app/components/dashboard-summary/types'

interface ChartsRowProps {
  targetState: ReportState
  damageState: ReportState
  retryDamage: () => void
  bossPerformance: BossPerformanceSummary[]
  processedDamageByBossLoop: Array<Record<string, unknown> & { loop: number }>
  damageBossSeries: string[]
}

export function ChartsRow({
  targetState,
  damageState,
  retryDamage,
  bossPerformance,
  processedDamageByBossLoop,
  damageBossSeries
}: ChartsRowProps) {
  const [chosen, setChosen] = useState<string | null>(null)
  const focused = chosen && damageBossSeries.includes(chosen) ? chosen : null
  const total = bossPerformance.reduce((sum, row) => sum + row.hitCount, 0)
  const targets = bossPerformance.map((row, i) => {
    const rarity = normalizeRarity(row.rarity)
    const stage = (rarity ? getRarityPrefix(rarity) : '') + row.tier
    return {
      name: stage + ' ' + getBossDisplayName(row.boss),
      value: row.hitCount,
      fill: COLORS[i % COLORS.length]
    }
  })
  return (
    <div className="grid min-w-0 grid-cols-1 gap-(--kit-gap) lg:grid-cols-2">
      <Panel
        title="Tokens by boss"
        meta="Selected rarities · boss hits only"
        headingLevel={2}
      >
        {targetState !== 'ready' || !total ? (
          <ReportStatus
            state={targetState}
            name="Boss distribution"
            empty="No boss tokens to compare"
          />
        ) : (
          <div className="grid min-w-0 items-center gap-3 sm:grid-cols-[2fr_3fr]">
            <ChartErrorBoundary chartName="Boss distribution">
              <div className="relative min-w-0">
                <ResponsiveContainer width="100%" height={200}>
                  <PieChart margin={{ top: 2, left: 2, right: 2, bottom: 2 }}>
                    <Pie
                      data={targets}
                      dataKey="value"
                      innerRadius="68%"
                      outerRadius="96%"
                      stroke="var(--card-bg)"
                      strokeWidth={2}
                      isAnimationActive={false}
                    />
                    <Tooltip
                      content={<CustomPieTooltip />}
                      wrapperStyle={{ zIndex: 2 }}
                    />
                  </PieChart>
                </ResponsiveContainer>
                <div
                  aria-hidden
                  className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center"
                >
                  <strong className="text-xl tabular-nums text-primary-wh40k">
                    {formatNumber(total, 0)}
                  </strong>
                  <span className="text-xs text-secondary-wh40k">tokens</span>
                </div>
              </div>
            </ChartErrorBoundary>
            <ul
              aria-label="Share of boss tokens"
              className="min-w-0 divide-y divide-(--card-border) text-sm"
            >
              {targets.map((row) => (
                <li
                  key={row.name}
                  className="grid grid-cols-[auto_1fr_auto_auto] items-center gap-2 py-2"
                >
                  <span
                    aria-hidden
                    className="size-2.5 rounded-sm"
                    style={{ backgroundColor: row.fill }}
                  />
                  <span className="wrap-anywhere">{row.name}</span>
                  <strong className="tabular-nums">
                    {formatNumber(row.value, 0)}
                  </strong>
                  <span className="w-13 text-right text-xs tabular-nums text-secondary-wh40k">
                    {formatPercentage(row.value / total)}
                  </span>
                </li>
              ))}
              <li className="flex items-center justify-between pt-2 font-semibold">
                Total{' '}
                <span className="tabular-nums">{formatNumber(total, 0)}</span>
              </li>
            </ul>
          </div>
        )}
      </Panel>
      <Panel
        title="Average damage by lap"
        meta="Choose a target to isolate its line. Choose it again to restore all lines."
        headingLevel={2}
      >
        {damageState !== 'ready' ||
        !damageBossSeries.length ||
        !processedDamageByBossLoop.length ? (
          <ReportStatus
            name="Damage chart"
            state={damageState}
            retry={retryDamage}
            empty="No damage history to compare"
          />
        ) : (
          <>
            <ChartErrorBoundary chartName="Damage trend">
              <ResponsiveContainer width="100%" height={214}>
                <LineChart
                  data={processedDamageByBossLoop}
                  margin={{
                    ...lineChartMargins,
                    bottom: 0,
                    right: 12,
                    left: 0,
                    top: 12
                  }}
                >
                  <CartesianGrid {...gridStyles} vertical={false} />
                  {damageBossSeries.map((boss, i) =>
                    !focused || focused === boss ? (
                      <Line
                        key={boss}
                        type="linear"
                        dataKey={boss}
                        stroke={COLORS[i % COLORS.length]}
                        name={resolveLoopBossLabel(boss)}
                        strokeWidth={2.5}
                        connectNulls={false}
                        isAnimationActive={false}
                      />
                    ) : null
                  )}
                  <XAxis
                    dataKey="loop"
                    {...axisStyles}
                    tickFormatter={(value: number) => `Lap ${value}`}
                  />
                  <YAxis
                    width={50}
                    {...axisStyles}
                    tickFormatter={(value: number) => formatDamage(value)}
                  />
                  <Tooltip
                    contentStyle={tooltipStyles}
                    labelFormatter={(value) => `Lap ${String(value)}`}
                    formatter={asNumericTooltipFormatter((value, name) => [
                      value == null ? '—' : formatDamage(value, 2),
                      name ?? 'Damage'
                    ])}
                  />
                </LineChart>
              </ResponsiveContainer>
            </ChartErrorBoundary>
            <div
              role="group"
              aria-label="Isolate a damage series"
              className="flex flex-wrap gap-1.5"
            >
              {damageBossSeries.map((boss, i) => (
                <button
                  type="button"
                  key={boss}
                  aria-pressed={focused === boss}
                  onClick={() => setChosen(focused === boss ? null : boss)}
                  className="inline-flex min-h-11 min-w-11 items-center gap-1.5 rounded-lg border border-(--card-border) px-2 text-left text-xs font-medium wrap-anywhere text-primary-wh40k hover:bg-(--hover-bg) aria-pressed:border-(--primary) aria-pressed:bg-(--hover-bg)"
                >
                  <span
                    aria-hidden
                    className="size-2.5 shrink-0 rounded-sm"
                    style={{ backgroundColor: COLORS[i % COLORS.length] }}
                  />
                  {resolveLoopBossLabel(boss)}
                </button>
              ))}
            </div>
            {focused && (
              <ul
                aria-label="Average hit by lap"
                className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-secondary-wh40k"
                aria-live="polite"
              >
                {processedDamageByBossLoop.map((row) => {
                  const value = row[focused]
                  return (
                    <li key={row.loop}>
                      Lap {row.loop}{' '}
                      <strong className="tabular-nums text-primary-wh40k">
                        {typeof value === 'number'
                          ? formatDamage(value, 2)
                          : '—'}
                      </strong>
                    </li>
                  )
                })}
              </ul>
            )}
          </>
        )}
      </Panel>
    </div>
  )
}
