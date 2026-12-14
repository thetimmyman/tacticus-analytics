'use client'

import { useRef, useState } from 'react'
import { ArrowLeftRight, TrendingUp } from 'lucide-react'
import { Panel } from '@tacticus/ui-kit'
import type { GuildTrendsRow } from '@/app/lib/calculations/experimental/guild-trends'
import {
  generateTrendlineData,
  formatCAGR,
  formatTrendPerSeason,
  seasonNumberX
} from '@/app/lib/utils/trend-analysis'
import {
  measureKeys,
  measures,
  measureChange,
  measureValue,
  percentMeasure,
  seasonWindow,
  trendGeometry,
  type Measure,
  type Period
} from './guild-measures'
import { SeasonPlot } from './SeasonPlot'

const explanations: Record<Measure, string> = {
  total_damage:
    'Legendary and Mythic main bosses. Partial-health finishes are excluded.',
  total_battles: 'One token per battle, across all rarities and encounters.',
  avg_damage_per_token:
    'Mean damage per qualifying Legendary or Mythic main boss hit.',
  participation_rate:
    'Unique attackers divided by today’s roster size, capped at 100%.',
  reliability_score:
    'Consistency across boss averages, up to 100. Requires at least two bosses.',
  vs_cluster_percent:
    'Battle-weighted difference from cluster averages on matching bosses.'
}

export function TrendDirection({
  data,
  measure
}: {
  data: GuildTrendsRow[]
  measure: Measure
}) {
  const trend = generateTrendlineData(
    data,
    (row) => row[measure],
    seasonNumberX
  )
  if (!trend) return null
  const slope = percentMeasure(measure) || measure === 'reliability_score'
  if (!slope && trend.cagr == null) return null
  return (
    <span className="inline-flex flex-wrap items-baseline gap-x-1">
      <span>{slope ? 'Trend per season' : 'Compound growth per season'}</span>
      <strong className="text-primary-wh40k">
        {slope
          ? formatTrendPerSeason(
              trend.slope,
              percentMeasure(measure) ? ' pp' : ''
            )
          : formatCAGR(trend.cagr)}
      </strong>
    </span>
  )
}

function MeasurePicker({
  periods,
  hasCluster,
  measure,
  current,
  reference,
  select
}: {
  periods: Period[]
  hasCluster: boolean
  measure: Measure
  current: Period
  reference: Period | undefined
  select: (key: Measure, trigger: HTMLButtonElement) => void
}) {
  return (
    <div
      role="group"
      aria-label="Chart measure"
      className="grid min-w-0 grid-cols-2 gap-1.5 sm:grid-cols-3 lg:grid-cols-2 lg:gap-2"
    >
      {measureKeys
        .filter((key) => hasCluster || key !== 'vs_cluster_percent')
        .map((key) => {
          const n = current.data?.[key]
          const chart = trendGeometry(periods, key)
          const change = measureChange(key, n, reference?.data?.[key])
          return (
            <button
              key={key}
              type="button"
              aria-pressed={measure === key}
              onClick={(event) => select(key, event.currentTarget)}
              className="no-transition relative flex min-h-14 min-w-0 flex-col justify-center overflow-hidden rounded-lg border border-(--card-border) bg-(--dropdown-bg-solid) px-2 py-1.5 text-left leading-tight hover:border-(--text-secondary) focus-visible:-outline-offset-3 aria-pressed:border-(--text-accent) aria-pressed:bg-[color-mix(in_srgb,var(--accent)_9%,var(--dropdown-bg-solid))] aria-pressed:inset-ring-1 aria-pressed:inset-ring-(--text-accent) sm:px-3"
            >
              <span className="flex w-full flex-wrap items-center justify-between gap-x-1 text-xs font-medium text-secondary-wh40k">
                {measures[key]}
                {chart.lines.length > 0 && periods.length > 1 && (
                  <svg
                    viewBox="0 0 100 100"
                    preserveAspectRatio="none"
                    className="hidden h-4 w-12 overflow-visible text-accent-wh40k xl:block"
                    aria-hidden
                  >
                    {chart.lines.map((line) => (
                      <polyline
                        key={line[0]?.x}
                        points={line.map((p) => p.x + ',' + p.y).join(' ')}
                        vectorEffect="non-scaling-stroke"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        fill="none"
                      />
                    ))}
                  </svg>
                )}
              </span>
              <span className="mt-0.5 flex w-full flex-wrap items-baseline justify-between gap-x-1">
                <strong className="text-base tracking-tight lg:text-lg">
                  {measureValue(key, n, true)}
                </strong>
                {reference && (
                  <span className="text-xs text-secondary-wh40k">
                    <span className="sr-only">Change </span>
                    {change}
                  </span>
                )}
              </span>
            </button>
          )
        })}
    </div>
  )
}

const picker =
  'h-11 min-w-0 w-full rounded-lg border border-(--card-border) bg-(--dropdown-bg-solid) pl-2 text-base font-semibold sm:text-sm [--select-arrow-space:1.5rem] [background-size:16px_16px] [background-position:right_4px_center]'
function SeasonChoice({
  periods,
  value,
  label,
  choose
}: {
  periods: Period[]
  value: string
  label: string
  choose: (season: string) => void
}) {
  return (
    <label className="flex min-w-0 flex-1 flex-col gap-1 text-xs font-medium text-secondary-wh40k">
      {label}
      <select
        className={picker}
        aria-label={label === 'Season' ? label : 'Compare with season'}
        value={value}
        onChange={(e) => choose(e.currentTarget.value)}
      >
        {[...periods].reverse().map((p) => (
          <option key={p.season} value={p.season}>
            S{p.season}
          </option>
        ))}
      </select>
    </label>
  )
}

interface Props {
  data: GuildTrendsRow[]
  latestSeason: string
  hasCluster: boolean
}
export function TrendChartCard({ data, latestSeason, hasCluster }: Props) {
  const periods = seasonWindow(data, latestSeason)
  const [choice, setChoice] = useState<Measure>('total_damage')
  const heading = useRef<HTMLHeadingElement>(null)
  function selectMeasure(key: Measure, trigger: HTMLButtonElement) {
    setChoice(key)
    // On a short phone the choices can be a screen below the plot. Reveal
    // the comparison without moving focus or scrolling past the selected button.
    if (!heading.current?.offsetHeight) return
    requestAnimationFrame(() => {
      if (!heading.current || !trigger.isConnected) return
      const viewport = getComputedStyle(document.documentElement)
      const top = parseFloat(viewport.scrollPaddingTop) || 56
      const bottom =
        window.innerHeight - (parseFloat(viewport.scrollPaddingBottom) || 0)
      const delta = heading.current.getBoundingClientRect().top - top - 4
      if (delta < 0) {
        const reveal = Math.max(
          delta,
          trigger.getBoundingClientRect().bottom + 4 - bottom
        )
        if (reveal < 0) window.scrollBy({ top: reveal, behavior: 'instant' })
      }
    })
  }
  const [which, setWhich] = useState<string>()
  const [versus, setVersus] = useState<string>()
  const measure =
    !hasCluster && choice === 'vs_cluster_percent' ? 'total_damage' : choice
  const current = periods.find((p) => p.season === which) ?? periods.at(-1)
  if (!current) return null
  const selected = periods.indexOf(current)
  const reference =
    periods.find((p) => p.season === versus && p !== current) ??
    periods[selected - 1] ??
    periods[selected + 1]
  const n = current.data?.[measure],
    prev = reference?.data?.[measure]
  const change = measureChange(measure, n, prev)
  function choose(season: string) {
    if (season === reference?.season) setVersus(current?.season)
    setWhich(season)
  }
  function compare(season: string) {
    if (season === current?.season) setWhich(reference?.season)
    setVersus(season)
  }
  const complete = periods.every((p) => p.data?.[measure] != null)
  return (
    <Panel aria-label="Season comparison" className="tabular-nums">
      <div className="grid min-w-0 gap-3 lg:grid-cols-[minmax(0,1.45fr)_minmax(20rem,1fr)] lg:gap-5">
        <div className="min-w-0">
          <div className="flex min-w-0 flex-wrap items-start justify-between gap-x-4 gap-y-2">
            <div className="min-w-0 grow">
              <h2
                ref={heading}
                className="flex items-center gap-1.5 text-sm font-semibold"
              >
                <TrendingUp className="size-4 text-accent-wh40k" aria-hidden />
                {measures[measure]} · S{current.season}
              </h2>
              <p className="mt-1 flex flex-wrap items-baseline gap-x-2">
                <strong className="text-3xl leading-tight tracking-tight">
                  {measureValue(measure, n)}
                </strong>
                {reference && change !== '—' && (
                  <span className="text-base font-bold text-accent-wh40k">
                    {change}
                  </span>
                )}
              </p>
              {reference && (
                <p className="min-h-5 text-sm text-secondary-wh40k">
                  {n == null
                    ? 'No data for S' + current.season
                    : prev == null
                      ? 'No data for S' + reference.season
                      : measureValue(measure, prev) +
                        ' in S' +
                        reference.season}
                </p>
              )}
            </div>
            {reference && (
              <div className="flex w-full min-w-0 items-end gap-1 sm:w-60 lg:w-56">
                <SeasonChoice
                  label="Season"
                  periods={periods}
                  value={current.season}
                  choose={choose}
                />
                <button
                  type="button"
                  aria-label="Swap seasons"
                  onClick={() => choose(reference.season)}
                  className="grid size-11 shrink-0 place-items-center rounded-lg hover:bg-(--hover-bg)"
                >
                  <ArrowLeftRight aria-hidden className="size-4" />
                </button>
                <SeasonChoice
                  label="Compare with"
                  periods={periods}
                  value={reference.season}
                  choose={compare}
                />
              </div>
            )}
          </div>
          {reference ? (
            <SeasonPlot
              periods={periods}
              measure={measure}
              selected={selected}
              reference={periods.indexOf(reference)}
              change={choose}
            />
          ) : (
            <p className="my-3 text-sm text-secondary-wh40k">
              A second season will unlock comparisons.
            </p>
          )}
          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-xs text-secondary-wh40k">
            <TrendDirection
              data={periods.flatMap((p) => (p.data ? [p.data] : []))}
              measure={measure}
            />
            {reference &&
              (complete ? (
                <span className="inline-flex items-center gap-1">
                  <span aria-hidden className="w-5 border-t border-dashed" />
                  Linear trend
                </span>
              ) : (
                <span>Gaps mark missing values</span>
              ))}
          </div>
        </div>
        <div className="flex min-w-0 flex-col justify-center gap-2 border-t border-(--card-border) pt-2 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-4">
          <p className="text-sm font-semibold">
            {reference
              ? 'S' + current.season + ' vs S' + reference.season
              : 'Season ' + current.season}
            {current.data && (
              <span className="font-normal text-secondary-wh40k">
                {' '}
                · {current.data.active_players} attackers
              </span>
            )}
          </p>
          <MeasurePicker
            periods={periods}
            current={current}
            reference={reference}
            measure={measure}
            select={selectMeasure}
            hasCluster={hasCluster}
          />
          <p className="text-xs leading-relaxed text-secondary-wh40k">
            {explanations[measure]}
            {reference && percentMeasure(measure)
              ? ' Changes are in percentage points (pp).'
              : ''}
          </p>
        </div>
      </div>
    </Panel>
  )
}
