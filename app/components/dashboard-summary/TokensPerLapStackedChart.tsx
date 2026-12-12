'use client'

import {
  DEFAULT_RECHARTS_TOOLTIP_PROPS,
  asNumericTooltipFormatter
} from '@tacticus/charting/tooltip'
import {
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  BarChart,
  Bar
} from '@/app/components/RechartsWrapper'
import { Panel } from '@tacticus/ui-kit'
import { ReportStatus, type ReportState } from './ReportStatus'
import { formatNumber } from '@tacticus/app-core/formatters'
import { ChartErrorBoundary } from '@/app/components/error'
import {
  COLORS,
  axisStyles
} from '@/app/components/dashboard-summary/chart-config'
import type { LoopTokenSetData } from '@/app/components/dashboard-summary/types'

interface TokensPerLapStackedChartProps {
  state: ReportState
  retry: () => void
  loopTokenDataBySet: LoopTokenSetData | null
}

const levelColors: Record<string, string> = {
  L1: '#10B981', // Green
  L2: '#3B82F6', // Blue
  L3: '#F59E0B', // Amber
  L4: '#8B5CF6', // Violet
  L5: '#EF4444', // Red
  M1: '#9333EA', // Purple
  M2: '#A855F7',
  M3: '#C084FC',
  M4: '#D8B4FE',
  M5: '#E9D5FF'
}
const swatch = (key: string, i: number) =>
  levelColors[key] || COLORS[i % COLORS.length]

export function TokensPerLapStackedChart({
  state,
  retry,
  loopTokenDataBySet
}: TokensPerLapStackedChartProps) {
  const keys = loopTokenDataBySet?.levelKeys ?? []
  const rows = loopTokenDataBySet?.chartData ?? []
  return (
    <Panel
      title="Tokens by stage"
      meta="Legendary and Mythic sets in the selected rarities"
      headingLevel={2}
    >
      {state !== 'ready' || !keys.length || !rows.length ? (
        <ReportStatus
          name="Token breakdown"
          state={state}
          retry={retry}
          empty="No Legendary or Mythic stages to compare"
        />
      ) : (
        <>
          <ChartErrorBoundary chartName="Tokens per lap">
            <ResponsiveContainer width="100%" height={270}>
              <BarChart
                data={rows}
                margin={{ top: 8, right: 10, bottom: 0, left: 0 }}
              >
                <CartesianGrid
                  vertical={false}
                  stroke="var(--card-border)"
                  strokeDasharray="3 3"
                />
                <XAxis
                  {...axisStyles}
                  dataKey="lap"
                  tickFormatter={(n: number) => `Lap ${n}`}
                />
                <YAxis
                  {...axisStyles}
                  width={38}
                  tickFormatter={(n: number) => formatNumber(n, 0)}
                />
                <Tooltip
                  contentStyle={DEFAULT_RECHARTS_TOOLTIP_PROPS.contentStyle}
                  labelFormatter={(value) => `Lap ${String(value)}`}
                  formatter={asNumericTooltipFormatter((value, name) => [
                    value == null ? '—' : formatNumber(value, 0),
                    name ?? 'Tokens'
                  ])}
                />
                {keys.map((key, i) => (
                  <Bar
                    key={key}
                    dataKey={key}
                    stackId="a"
                    fill={swatch(key, i)}
                    name={key}
                    isAnimationActive={false}
                    maxBarSize={68}
                  />
                ))}
              </BarChart>
            </ResponsiveContainer>
          </ChartErrorBoundary>
          <ul
            aria-label="Stage totals"
            className="mt-2 flex flex-wrap justify-center gap-x-4 gap-y-1 text-sm"
          >
            {keys.map((key, i) => (
              <li key={key} className="flex items-center gap-1.5">
                <span
                  aria-hidden
                  className="size-2.5 rounded-sm"
                  style={{ backgroundColor: swatch(key, i) }}
                />
                {key}
                <strong className="tabular-nums">
                  {formatNumber(
                    rows.reduce((sum, row) => sum + Number(row[key] ?? 0), 0),
                    0
                  )}
                </strong>
              </li>
            ))}
          </ul>
          <details className="mt-2 border-t border-(--card-border)">
            <summary className="min-h-11 cursor-pointer py-3 text-sm font-medium">
              View stage counts by lap
            </summary>
            <ul className="divide-y divide-(--card-border) text-sm">
              {rows.map((row) => (
                <li
                  key={row.lap}
                  className="flex flex-wrap gap-x-4 gap-y-1 py-2 tabular-nums"
                >
                  <strong>Lap {row.lap}</strong>
                  {keys.map((key) => (
                    <span key={key} className="text-secondary-wh40k">
                      {key}{' '}
                      <b className="text-primary-wh40k">
                        {formatNumber(Number(row[key] ?? 0), 0)}
                      </b>
                    </span>
                  ))}
                </li>
              ))}
            </ul>
          </details>
        </>
      )}
    </Panel>
  )
}
