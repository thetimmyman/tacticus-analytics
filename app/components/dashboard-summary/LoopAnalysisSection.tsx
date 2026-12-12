'use client'

import { Panel } from '@tacticus/ui-kit'
import { DEFAULT_AXIS_STYLES } from '@tacticus/charting/styles'
import { asNumericTooltipFormatter } from '@tacticus/charting/tooltip'
import type { Dispatch, SetStateAction } from 'react'
import { ChevronDown, ChevronRight } from 'lucide-react'
import {
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Line,
  Legend,
  Bar,
  ComposedChart
} from '@/app/components/RechartsWrapper'
import { formatNumber } from '@tacticus/app-core/formatters'
import { ChartErrorBoundary } from '@/app/components/error'
import {
  LoopExpandableTable,
  LoopFilterChips,
  LoopMobileGrid,
  sortLoopBossNames
} from '@/app/components/loop-analysis/LoopAnalysisScaffold'
import { tooltipStyles } from '@/app/components/dashboard-summary/chart-config'
import { resolveLoopBossLabel } from '@/app/components/dashboard-summary/coerce'

export type DashboardLoopAggregate = {
  loopIndex: number
  bosses: Array<{ name: string; avgDamage: number; isPrime: boolean }>
  totalAvgDamage: number
  avgDamagePerBoss: number
  bossCount: number
  bossTokens: number
  primeTokens: number
  totalTokens: number
  trend: 'improving' | 'declining' | 'stable'
}

interface LoopAnalysisSectionProps {
  dashboardLoopAggregates: DashboardLoopAggregate[]
  selectedDashboardBoss: string | null
  setSelectedDashboardBoss: Dispatch<SetStateAction<string | null>>
  showPrimesOnly: boolean
  setShowPrimesOnly: Dispatch<SetStateAction<boolean>>
  showLoopAnalysisTable: boolean
  setShowLoopAnalysisTable: Dispatch<SetStateAction<boolean>>
  expandedDashboardLoops: Set<number>
  toggleDashboardLoopExpanded: (loopIndex: number) => void
}

export function LoopAnalysisSection({
  dashboardLoopAggregates,
  selectedDashboardBoss,
  setSelectedDashboardBoss,
  showPrimesOnly,
  setShowPrimesOnly,
  showLoopAnalysisTable,
  setShowLoopAnalysisTable,
  expandedDashboardLoops,
  toggleDashboardLoopExpanded
}: LoopAnalysisSectionProps) {
  const keys = sortLoopBossNames(
    dashboardLoopAggregates.flatMap((row) =>
      row.bosses.map((boss) => boss.name)
    )
  )
  const target =
    selectedDashboardBoss && keys.includes(selectedDashboardBoss)
      ? selectedDashboardBoss
      : null
  const hasPrimes = dashboardLoopAggregates.some((row) =>
    row.bosses.some((boss) => boss.isPrime)
  )
  const primes = showPrimesOnly && hasPrimes && !target
  const averageLabel = target
    ? 'Avg. hit'
    : primes
      ? 'Avg. per prime'
      : 'Avg. per target'
  const headers = [
    ...(target ? [] : ['Sum of averages']),
    averageLabel,
    'Tokens',
    ...(target ? [] : [primes ? 'Primes' : 'Targets'])
  ]
  // The chart, desktop rows and phone cards share the same filtered values.
  const rows = dashboardLoopAggregates.map((row) => {
    const bosses = target
      ? row.bosses.filter((b) => b.name === target)
      : primes
        ? row.bosses.filter((b) => b.isPrime)
        : row.bosses
    const sum = bosses.reduce((n, b) => n + b.avgDamage, 0)
    const totalAvgDamage = bosses.length ? sum : null
    const avgDamage = bosses.length ? sum / bosses.length : null
    const tokens = row.totalTokens
      ? primes
        ? row.primeTokens
        : row.totalTokens
      : null
    const values = [
      ...(target ? [] : [totalAvgDamage]),
      avgDamage,
      tokens,
      ...(target ? [] : [bosses.length])
    ]
    return {
      loop: `Lap ${row.loopIndex}`,
      key: row.loopIndex,
      bosses,
      avgDamage,
      totalAvgDamage,
      tokens,
      values: values.map((value) =>
        value === null ? '—' : formatNumber(value)
      )
    }
  })
  function trendAt(index: number): DashboardLoopAggregate['trend'] {
    const current = rows[index]?.avgDamage
    const previous = rows[index - 1]?.avgDamage
    if (current == null || previous == null) return 'stable'
    if (current > previous * 1.05) return 'improving'
    if (current < previous * 0.95) return 'declining'
    return 'stable'
  }
  return (
    <Panel
      title="Lap analysis"
      headingLevel={2}
      meta={
        target
          ? 'Tokens cover the full lap for the chosen rarities. Damage follows the target.'
          : 'Legendary and Mythic average hits · tokens for selected rarities'
      }
    >
      <LoopFilterChips
        selectedKey={target ?? (primes ? '__primes__' : '__all__')}
        options={[
          { key: '__all__', label: 'All targets' },
          ...(hasPrimes ? [{ key: '__primes__', label: 'Primes only' }] : []),
          ...keys.map((name) => ({
            key: name,
            label: resolveLoopBossLabel(name)
          }))
        ]}
        onSelect={(key) => {
          setSelectedDashboardBoss(key.startsWith('__') ? null : key)
          setShowPrimesOnly(key === '__primes__')
        }}
      />
      <ChartErrorBoundary chartName="Lap analysis">
        <ResponsiveContainer width="100%" height={260}>
          <ComposedChart
            data={rows}
            margin={{ top: 12, right: 0, left: 0, bottom: 2 }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="var(--card-border)" />
            <XAxis dataKey="loop" tick={DEFAULT_AXIS_STYLES.tick} />
            <YAxis
              yAxisId="left"
              width={54}
              tick={DEFAULT_AXIS_STYLES.tick}
              tickFormatter={(value: number) => formatNumber(value, 1)}
            />
            <YAxis
              yAxisId="right"
              orientation="right"
              width={36}
              tick={DEFAULT_AXIS_STYLES.tick}
            />
            <Tooltip
              contentStyle={tooltipStyles}
              formatter={asNumericTooltipFormatter((value, name) => [
                value == null ? '—' : formatNumber(value),
                name ?? 'Value'
              ])}
            />
            <Legend
              formatter={(value) => (
                <span className="text-xs text-primary-wh40k">{value}</span>
              )}
            />
            <Bar
              yAxisId="right"
              dataKey="tokens"
              name="Tokens"
              fill="#facc15"
              isAnimationActive={false}
              opacity={0.7}
            />
            {!target && (
              <Line
                yAxisId="left"
                type="linear"
                isAnimationActive={false}
                dataKey="totalAvgDamage"
                name="Sum of averages"
                stroke="#10b981"
                strokeWidth={2}
                dot={{ fill: '#10b981' }}
              />
            )}
            <Line
              yAxisId="left"
              type="linear"
              isAnimationActive={false}
              dataKey="avgDamage"
              name={averageLabel}
              stroke="#3b82f6"
              strokeWidth={2}
              dot={{ fill: '#3b82f6' }}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </ChartErrorBoundary>

      {/* Collapsible Table */}
      <button
        type="button"
        onClick={() => setShowLoopAnalysisTable(!showLoopAnalysisTable)}
        aria-expanded={showLoopAnalysisTable}
        className="mt-3 flex min-h-11 items-center gap-2 rounded-lg border border-(--card-border) px-3 text-sm font-medium text-primary-wh40k hover:bg-(--hover-bg)"
      >
        <span className="inline-flex shrink-0" aria-hidden="true">
          {showLoopAnalysisTable ? (
            <ChevronDown className="h-4 w-4" />
          ) : (
            <ChevronRight className="h-4 w-4" />
          )}
        </span>
        <span>
          {showLoopAnalysisTable ? 'Hide lap table' : 'Show lap table'}
        </span>
      </button>

      {showLoopAnalysisTable && (
        <div className="mt-4 animate-in fade-in slide-in-from-top-2 duration-200">
          <LoopExpandableTable
            firstColumn="Lap"
            headers={headers}
            expanded={expandedDashboardLoops}
            onToggle={toggleDashboardLoopExpanded}
            rows={rows.map((row, index) => ({
              key: row.key,
              loopLabel: row.loop,
              trend: trendAt(index),
              cells: row.values.map((content) => ({
                content,
                className: 'tabular-nums text-primary-wh40k'
              })),
              detailHeaders: [primes ? 'Prime' : 'Target', 'Avg. hit'],
              detailRows: row.bosses.map((boss) => ({
                key: boss.name,
                cells: [
                  { content: resolveLoopBossLabel(boss.name) },
                  {
                    content: formatNumber(boss.avgDamage),
                    className: 'tabular-nums text-primary-wh40k'
                  }
                ]
              }))
            }))}
          />
          <LoopMobileGrid
            cards={rows.map((row, index) => ({
              key: row.key,
              title: row.loop,
              trend: trendAt(index),
              metrics: headers.map((label, i) => ({
                label,
                value: row.values[i],
                className: 'tabular-nums font-medium text-primary-wh40k'
              })),
              footer:
                !target && row.bosses.length > 0 ? (
                  <details>
                    <summary className="cursor-pointer min-h-11 py-3 font-medium text-primary-wh40k">
                      Average hits by target
                    </summary>
                    {row.bosses.map((boss) => (
                      <div
                        key={boss.name}
                        className="flex justify-between gap-2 border-t border-(--card-border) py-1"
                      >
                        <span className="wrap-anywhere">
                          {resolveLoopBossLabel(boss.name)}
                        </span>
                        <strong className="tabular-nums">
                          {formatNumber(boss.avgDamage)}
                        </strong>
                      </div>
                    ))}
                  </details>
                ) : undefined
            }))}
          />
        </div>
      )}
    </Panel>
  )
}
