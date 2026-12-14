'use client'

import { useId, useState } from 'react'
import { ChartLine, ChevronDown } from 'lucide-react'
import {
  DEFAULT_RECHARTS_TOOLTIP_PROPS,
  asNumericTooltipFormatter
} from '@tacticus/charting/tooltip'
import { DEFAULT_AXIS_STYLES } from '@tacticus/charting/styles'
import { formatDamage } from '@tacticus/app-core/formatters'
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
import {
  type PlayerLaps,
  type LapSummary,
  type TargetLap,
  lapTargetLabel
} from './report-laps'
import { relativeChange, precise } from '../report-values'
import { Change } from './LapBreakdown'
import { formatDuration } from './format-duration'

const targetId = (row: TargetLap) =>
  (row.isPrime ? 'prime:' : 'main:') + row.bossName
const targetLabel = (row: TargetLap) =>
  lapTargetLabel(row.bossName) + (row.isPrime ? ' · Prime' : '')

export function LoopAnalysisSection({
  laps,
  guildName
}: {
  laps: PlayerLaps
  guildName: string
}) {
  const [chart, setChart] = useState(false)
  const [selected, setSelected] = useState('')
  const targets = new Map(
    laps
      .timeline()
      .flatMap((row) => row.entries)
      .map((target) => [targetId(target), target])
  )
  const target = targets.get(selected)
  const results = laps.timeline(target)
  const id = useId()

  return (
    <section
      aria-label="Lap analysis"
      className="min-w-0 space-y-3 rounded-xl border border-(--card-border) bg-(--card-bg) p-(--kit-pad)"
    >
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-semibold">Lap analysis</h3>
        <div className="flex min-w-0 flex-auto flex-wrap items-center justify-end gap-2 sm:flex-initial">
          <select
            aria-label="Lap target"
            value={target ? selected : ''}
            onChange={(e) => setSelected(e.target.value)}
            className="min-h-11 min-w-0 flex-1 rounded-lg border border-(--card-border) bg-(--dropdown-bg-solid) pl-2 pr-8 text-sm text-primary-wh40k sm:max-w-72"
          >
            <option value="">All targets</option>
            {Array.from(targets, ([key, row]) => (
              <option value={key} key={key}>
                {targetLabel(row)}
              </option>
            ))}
          </select>
          <button
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-(--card-border) bg-(--surface-well) px-3 text-sm font-semibold text-secondary-wh40k hover:bg-(--hover-bg) hover:text-primary-wh40k aria-pressed:border-[color-mix(in_srgb,var(--accent)_45%,var(--card-border))] aria-pressed:bg-(--card-bg) aria-pressed:text-primary-wh40k aria-pressed:shadow-[inset_0_-2px_0_var(--accent)]"
            type="button"
            aria-pressed={chart}
            onClick={() => setChart((v) => !v)}
          >
            <ChartLine size={17} aria-hidden /> Chart
          </button>
        </div>
      </div>
      <p className="text-xs text-secondary-wh40k wrap-anywhere">
        Average damage per hit compared with {guildName}. Change measures the
        difference from the preceding lap. Hits exclude zero damage.
      </p>
      {chart && <LapChart results={results} />}
      <div className="hidden grid-cols-[1fr_repeat(5,minmax(0,1fr))_44px] gap-x-1 px-2 text-right text-xs text-secondary-wh40k md:grid">
        <span className="text-left">Lap</span>
        <span>Damage</span>
        <span>Hits</span>
        <span>Avg hit</span>
        <span>Guild avg</span>
        <span>Change</span>
      </div>
      <ol className="divide-y divide-(--card-border) border-t border-(--card-border) tabular-nums">
        {results.map((row, i) => (
          <LapLine
            key={row.loop}
            row={row}
            id={id + '-' + row.loop}
            previous={results[i - 1]}
          />
        ))}
      </ol>
    </section>
  )
}

function LapLine({
  row,
  id,
  previous
}: {
  row: LapSummary
  id: string
  previous?: LapSummary
}) {
  const [open, setOpen] = useState(false)
  const recorded = !!row.entries.length
  const change = relativeChange(row.average, previous?.average)
  const body = (
    <>
      <strong className="col-span-2 text-left md:col-span-1">
        Lap {row.lap}
      </strong>
      {recorded ? (
        <>
          <span className="order-3 font-semibold md:order-none">
            <span className="block text-xs font-normal text-secondary-wh40k md:sr-only">
              Damage
            </span>
            {precise(row.total)}
          </span>
          <span className="order-4 md:order-none">
            <span className="block text-xs text-secondary-wh40k md:sr-only">
              Hits
            </span>
            {row.hits}
          </span>
          <span className="order-5 md:order-none">
            <span className="block text-xs text-secondary-wh40k md:sr-only">
              Avg hit
            </span>
            {precise(row.average)}
          </span>
        </>
      ) : (
        <span className="col-span-3 order-4 text-left text-secondary-wh40k md:order-none">
          No hits recorded
        </span>
      )}
      <span className="order-6 md:order-none">
        <span className="block text-xs text-secondary-wh40k md:sr-only">
          Guild avg
        </span>
        {precise(row.guild)}
      </span>
      <span className="text-right">
        <span className="sr-only">Change </span>
        <Change value={change} />
      </span>
      {recorded ? (
        <ChevronDown
          className={
            'justify-self-end md:justify-self-center ' +
            (open ? 'rotate-180' : '')
          }
          aria-hidden
          size={17}
        />
      ) : (
        <span />
      )}
    </>
  )
  const grid =
    'grid min-h-12 w-full grid-cols-[1.22fr_0.6fr_1.09fr_1.09fr] items-center gap-x-1 gap-y-2 rounded-lg py-2 text-left text-sm wrap-anywhere md:grid-cols-[1fr_repeat(5,minmax(0,1fr))_44px] md:px-2 md:text-right'
  return (
    <li>
      {recorded ? (
        <button
          type="button"
          aria-expanded={open}
          aria-controls={open ? id : undefined}
          onClick={() => setOpen((v) => !v)}
          className={grid + ' text-primary-wh40k hover:bg-(--hover-bg)'}
        >
          {body}
        </button>
      ) : (
        <div className={grid}>{body}</div>
      )}
      {open && recorded && (
        <div
          id={id}
          className="mb-2 rounded-lg border border-(--card-border) bg-(--dropdown-bg-solid) p-2.5"
        >
          <p className="mb-2 flex flex-wrap gap-x-3 text-xs text-secondary-wh40k">
            <span>
              {row.entries.length}{' '}
              {row.entries.length === 1 ? 'target' : 'targets'}
            </span>
            <span>Best hit {precise(row.best)}</span>
            {row.seconds != null && (
              <span>Elapsed {formatDuration(row.seconds)}</span>
            )}
          </p>
          <table className="w-full table-fixed text-right text-xs tabular-nums sm:text-sm">
            <thead>
              <tr className="text-secondary-wh40k">
                <th scope="col" className="w-2/5 text-left font-medium">
                  Target
                </th>
                <th scope="col" className="font-medium">
                  Damage
                </th>
                <th scope="col" className="font-medium">
                  Avg hit
                </th>
                <th scope="col" className="font-medium">
                  Hits
                </th>
              </tr>
            </thead>
            <tbody>
              {row.entries.map((entry) => (
                <tr
                  key={targetId(entry)}
                  className="border-t border-(--card-border)"
                >
                  <th
                    scope="row"
                    className="py-2 pr-1 text-left font-medium wrap-anywhere"
                  >
                    {targetLabel(entry)}
                  </th>
                  <td className="wrap-anywhere">
                    {precise(entry.totalDamage)}
                  </td>
                  <td className="wrap-anywhere">
                    {precise(entry.hitCount ? entry.avgDamage : null)}
                  </td>
                  <td>{entry.hitCount}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </li>
  )
}

function LapChart({ results }: { results: LapSummary[] }) {
  return (
    <figure className="min-w-0 text-xs text-secondary-wh40k">
      <figcaption className="mb-2 flex flex-wrap justify-center gap-x-4 gap-y-1">
        <span className="flex items-center gap-1.5">
          <span aria-hidden className="h-0.5 w-4 bg-(--accent)" />
          Player avg hit
        </span>
        <span className="flex items-center gap-1.5">
          <span
            aria-hidden
            className="w-4 border-t-2 border-dashed border-(--text-secondary)"
          />
          Guild avg hit
        </span>
        <span className="flex items-center gap-1.5">
          <span aria-hidden className="size-2.5 bg-(--accent) opacity-30" />
          Hits
        </span>
      </figcaption>
      <div aria-hidden>
        <ResponsiveContainer width="100%" height={230}>
          <ComposedChart
            data={results}
            accessibilityLayer={false}
            margin={{ top: 10, right: 2, left: 0, bottom: 0 }}
          >
            <CartesianGrid
              vertical={false}
              stroke="var(--card-border)"
              strokeDasharray="3 3"
            />
            <XAxis
              dataKey="lap"
              tick={DEFAULT_AXIS_STYLES.tick}
              tickFormatter={(lap) => 'Lap ' + lap}
              minTickGap={8}
            />
            <YAxis
              yAxisId="damage"
              width={51}
              tick={DEFAULT_AXIS_STYLES.tick}
              tickFormatter={(v: number) => formatDamage(v, 1)}
            />
            <YAxis
              yAxisId="hits"
              orientation="right"
              width={27}
              allowDecimals={false}
              tick={DEFAULT_AXIS_STYLES.tick}
            />
            <Tooltip
              contentStyle={DEFAULT_RECHARTS_TOOLTIP_PROPS.contentStyle}
              labelFormatter={(lap) => 'Lap ' + lap}
              formatter={asNumericTooltipFormatter((value, name) => [
                precise(value),
                name ?? ''
              ])}
            />
            <Bar
              yAxisId="hits"
              dataKey="hits"
              name="Hits"
              fill="var(--accent)"
              fillOpacity={0.22}
              maxBarSize={40}
              radius={[4, 4, 0, 0]}
              isAnimationActive={false}
            />
            <Line
              yAxisId="damage"
              dataKey="guild"
              name="Guild avg hit"
              stroke="var(--text-secondary)"
              strokeDasharray="5 4"
              strokeWidth={2}
              dot={{ r: 2 }}
              isAnimationActive={false}
            />
            <Line
              yAxisId="damage"
              dataKey="average"
              name="Player avg hit"
              stroke="var(--accent)"
              strokeWidth={2.5}
              dot={{ r: 3 }}
              isAnimationActive={false}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </figure>
  )
}
