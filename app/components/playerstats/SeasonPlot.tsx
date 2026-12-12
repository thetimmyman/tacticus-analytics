'use client'

import { formatDamage } from '@tacticus/app-core/formatters'
import {
  DEFAULT_RECHARTS_TOOLTIP_PROPS,
  asNumericTooltipFormatter
} from '@tacticus/charting/tooltip'
import { DEFAULT_AXIS_STYLES } from '@tacticus/charting/styles'
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from '@/app/components/RechartsWrapper'
import { precise, signed } from './report-values'

export interface Series {
  key: string
  name: string
  color?: string
  dash?: string
  fit?: boolean
}

type Unit = 'percent' | 'score' | 'damage'
export function SeasonPlot({
  points,
  lines,
  unit,
  bars,
  height = 210
}: {
  points: Array<{ period: number; season: string }>
  lines: Series[]
  unit: Unit
  bars?: { key: string; name: string }
  height?: number
}) {
  const tick = { ...DEFAULT_AXIS_STYLES.tick, fill: 'var(--text-secondary)' }
  const first = points[0]?.period ?? 0
  const last = points.at(-1)?.period ?? first
  const ticks = points.map((p) => p.period)
  const extent: [number, number] =
    first === last
      ? [first - 1, first + 1]
      : [first - (bars ? 0.38 : 0), last + (bars ? 0.38 : 0)]
  const formatAxis = (value: number) =>
    unit === 'percent'
      ? value + '%'
      : unit === 'damage'
        ? formatDamage(value, 1)
        : String(value)
  const primaryBars = bars && lines.length === 0
  return (
    <div aria-hidden className="min-w-0 text-xs">
      <ResponsiveContainer width="100%" height={height}>
        <ComposedChart
          data={points}
          accessibilityLayer={false}
          margin={{
            top: 12,
            right: bars && !primaryBars ? 1 : 18,
            left: 0,
            bottom: 0
          }}
        >
          <CartesianGrid
            vertical={false}
            stroke="var(--card-border)"
            strokeDasharray="3 3"
          />
          <XAxis
            dataKey="period"
            type="number"
            ticks={ticks}
            domain={extent}
            allowDecimals={false}
            tick={tick}
            tickFormatter={(value) => 'S' + value}
            minTickGap={6}
            interval="preserveStartEnd"
            axisLine={false}
            tickLine={false}
          />
          <YAxis
            width={unit === 'score' ? 30 : 50}
            tick={tick}
            domain={
              unit === 'score'
                ? [0, 100]
                : unit === 'damage' && !primaryBars
                  ? ['auto', 'auto']
                  : [0, 'auto']
            }
            tickFormatter={formatAxis}
            axisLine={false}
            tickLine={false}
          />
          {bars && !primaryBars && (
            <YAxis
              yAxisId="volume"
              width={26}
              allowDecimals={false}
              orientation="right"
              tick={tick}
              axisLine={false}
              tickLine={false}
            />
          )}
          <Tooltip
            {...DEFAULT_RECHARTS_TOOLTIP_PROPS}
            labelFormatter={(period) => 'Season ' + period}
            formatter={asNumericTooltipFormatter((value, name) => [
              value == null
                ? '—'
                : name === bars?.name || unit === 'damage'
                  ? precise(value)
                  : unit === 'percent'
                    ? signed(value)
                    : value.toFixed(1),
              name ?? ''
            ])}
          />
          {bars && (
            <Bar
              dataKey={bars.key}
              yAxisId={primaryBars ? 0 : 'volume'}
              name={bars.name}
              fill="var(--accent)"
              fillOpacity={primaryBars ? 0.88 : 0.16}
              maxBarSize={40}
              radius={[4, 4, 0, 0]}
              isAnimationActive={false}
            />
          )}
          {lines.map((line) => (
            <Line
              key={line.key}
              dataKey={line.key}
              name={line.name}
              type="linear"
              stroke={line.color ?? 'var(--accent)'}
              strokeWidth={line.fit ? 1.7 : 2.5}
              strokeDasharray={line.dash ?? (line.fit ? '4 4' : undefined)}
              strokeOpacity={line.fit ? 0.8 : 1}
              dot={
                line.fit
                  ? false
                  : {
                      r: 3,
                      strokeWidth: 2,
                      fill: line.dash
                        ? 'var(--dropdown-bg-solid)'
                        : (line.color ?? 'var(--accent)')
                    }
              }
              activeDot={line.fit ? false : { r: 4 }}
              connectNulls={false}
              isAnimationActive={false}
            />
          ))}
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  )
}

export function SeriesMark({
  color = 'var(--accent)',
  dash
}: {
  color?: string
  dash?: string
}) {
  return (
    <svg
      width="23"
      height="12"
      aria-hidden
      viewBox="0 0 23 12"
      className="shrink-0"
    >
      <path
        d="M0 6H23"
        stroke={color}
        strokeWidth="2.5"
        strokeDasharray={dash}
      />
      <circle
        cx={11.5}
        cy={6}
        r={3}
        fill={dash ? 'var(--dropdown-bg-solid)' : color}
        stroke={color}
        strokeWidth={2}
      />
    </svg>
  )
}
