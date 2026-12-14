import { useId } from 'react'
import {
  type Measure,
  type Period,
  trendGeometry,
  measureValue,
  measures
} from './guild-measures'

type Props = {
  periods: Period[]
  measure: Measure
  selected: number
  reference: number
  change: (season: string) => void
}

export function SeasonPlot({
  periods,
  measure,
  selected,
  reference,
  change
}: Props) {
  const id = useId()
  const chart = trendGeometry(periods, measure)
  const target = chart.points[selected]
  const base = chart.points[reference]
  const current = periods[selected]
  if (!target || !current) return null
  const label =
    'Season ' +
    target.season +
    ' · ' +
    measures[measure] +
    ' · ' +
    (target.y === null
      ? 'No data'
      : measureValue(measure, current.data?.[measure]))
  const lines = chart.lines.filter((line) => line.length > 1)
  const markers = new Set([0, periods.length - 1])
  for (const index of [selected, reference, ...periods.map((_, i) => i)]) {
    if (index >= 0 && [...markers].every((i) => Math.abs(i - index) >= 2))
      markers.add(index)
  }
  const visible = (index: number) => periods.length <= 5 || markers.has(index)
  return (
    <div className="no-transition relative my-1 rounded-lg px-1 pt-4 pb-8 focus-within:outline-2 focus-within:outline-offset-1 focus-within:outline-(--accent)">
      <div
        className="@container/plot relative mr-4 ml-14 h-36 sm:h-48 xl:h-52"
        aria-hidden
      >
        {chart.ticks.map(({ y, label }) => (
          <div
            key={y}
            className="absolute inset-x-0 border-t border-(--card-border)"
            style={{ top: y + '%' }}
          >
            <span className="absolute right-full -mt-px -translate-y-1/2 pr-2 text-xs text-secondary-wh40k">
              {label}
            </span>
          </div>
        ))}
        <svg
          className="absolute inset-0 size-full overflow-visible"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          aria-hidden
        >
          <defs>
            <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
              <stop stopColor="var(--accent)" stopOpacity="0.36" />
              <stop offset="1" stopColor="var(--accent)" stopOpacity=".025" />
            </linearGradient>
          </defs>
          {chart.zero != null && (
            <line
              x1="0"
              x2="100"
              y1={chart.zero}
              y2={chart.zero}
              vectorEffect="non-scaling-stroke"
              stroke="var(--text-secondary)"
            />
          )}
          {lines.map((line) => {
            const start = line[0]!,
              end = line[line.length - 1]!
            const path = 'M' + line.map((p) => p.x + ',' + p.y).join(' L')
            return (
              <g key={start.x}>
                <path
                  fill={'url(#' + id + ')'}
                  d={path + ' L' + end.x + ',100 L' + start.x + ',100 Z'}
                />
                <path
                  fill="none"
                  stroke="var(--text-accent)"
                  strokeWidth="2.5"
                  strokeLinejoin="round"
                  vectorEffect="non-scaling-stroke"
                  d={path}
                />
              </g>
            )
          })}
        </svg>
        {chart.fit &&
          lines.length === 1 &&
          lines[0]?.length === periods.length && (
            <svg
              className="absolute inset-0 size-full"
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              aria-hidden
            >
              <line
                x1="0"
                x2="100"
                y1={chart.fit.start}
                y2={chart.fit.end}
                stroke="var(--text-secondary)"
                strokeWidth="1.5"
                strokeDasharray="4 5"
                vectorEffect="non-scaling-stroke"
              />
            </svg>
          )}
        {base && (
          <div
            className="absolute inset-y-0 border-l border-dashed border-(--text-secondary)"
            style={{ left: base.x + '%' }}
          />
        )}
        <div
          className="absolute inset-y-0 w-px bg-(--text-accent)"
          style={{ left: target.x + '%' }}
        />
        {chart.points.map(({ x, y, season }, i) => (
          <div
            key={season}
            className="absolute inset-y-0"
            style={{ left: x + '%' }}
          >
            {y != null ? (
              <span
                className={
                  'absolute -translate-1/2 rounded-full border-2 border-(--text-accent) ' +
                  (selected === i
                    ? 'z-10 size-3.5 bg-(--text-accent) ring-4 ring-(--accent)/25'
                    : reference === i
                      ? 'size-3 bg-(--dropdown-bg-solid) border-(--text-primary)'
                      : 'size-2 bg-(--dropdown-bg-solid)')
                }
                style={{ top: y + '%' }}
              />
            ) : (
              <span className="absolute top-1/2 -translate-1/2 text-secondary-wh40k">
                —
              </span>
            )}
            <span
              className={
                'absolute top-full mt-2 -translate-x-1/2 text-xs ' +
                (i === selected
                  ? 'font-bold text-primary-wh40k'
                  : i === reference
                    ? 'font-semibold underline underline-offset-2'
                    : 'text-secondary-wh40k') +
                (visible(i) ? '' : ' hidden @[21rem]/plot:block')
              }
            >
              {season}
            </span>
          </div>
        ))}
        {!chart.lines.length && (
          <span className="absolute inset-x-0 top-1/2 -translate-y-1/2 bg-(--dropdown-bg-solid) p-2 text-center text-sm">
            No values for this measure
          </span>
        )}
      </div>
      <input
        type="range"
        min={0}
        max={periods.length - 1}
        value={selected}
        step={1}
        aria-label="Inspect season"
        aria-valuetext={label}
        onChange={(e) => {
          const p = periods[e.target.valueAsNumber]
          if (p) change(p.season)
        }}
        className="absolute inset-y-0 right-2 left-12 h-full w-[calc(100%-3.5rem)] cursor-ew-resize opacity-0"
      />
    </div>
  )
}
