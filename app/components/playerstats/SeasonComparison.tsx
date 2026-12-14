import { useState } from 'react'
import { ArrowLeftRight } from 'lucide-react'
import { formatDamage } from '@tacticus/app-core/formatters'
import { averagePerToken, type SeasonResult } from './season-history'
import { precise, relativeChange, signed } from './report-values'

type Metric = {
  label: string
  kind: 'rank' | 'percent' | 'tokens' | 'damage' | 'score'
  value: (row: SeasonResult) => number | null | undefined
  denominator?: (row: SeasonResult) => number | undefined
}

const cohortMetrics: Metric[] = [
  {
    label: 'Guild rank',
    kind: 'rank',
    value: (r) => r.guildRank,
    denominator: (r) => r.guildTotal
  },
  { label: 'vs guild', kind: 'percent', value: (r) => r.vsGuild },
  {
    label: 'Cluster rank',
    kind: 'rank',
    value: (r) => r.clusterRank,
    denominator: (r) => r.clusterTotal
  },
  { label: 'vs cluster', kind: 'percent', value: (r) => r.vsCluster }
]
const measures: Metric[] = [
  { label: 'Tokens', kind: 'tokens', value: (r) => r.tokens },
  { label: 'Per token', kind: 'damage', value: averagePerToken },
  { label: 'Reliability', kind: 'score', value: (r) => r.reliability }
]

function metrics(cluster: boolean) {
  return [...cohortMetrics.slice(0, cluster ? 4 : 2), ...measures]
}

function read(metric: Metric, row: SeasonResult) {
  const value = metric.value(row)
  return value == null ||
    !Number.isFinite(value) ||
    (metric.kind === 'rank' && value < 1)
    ? null
    : value
}

function result(metric: Metric, row: SeasonResult, full = false) {
  const value = read(metric, row)
  if (value === null) return '—'
  switch (metric.kind) {
    case 'rank': {
      const total = metric.denominator?.(row)
      return (
        '#' + value + (full && total && total >= value ? ' / ' + total : '')
      )
    }
    case 'percent':
      return signed(value)
    case 'tokens':
      return precise(value)
    case 'damage':
      return full ? precise(value) : formatDamage(value, 2)
    case 'score':
      return Number(value.toFixed(1)).toString()
  }
}

function Difference({
  metric,
  first,
  last
}: {
  metric: Metric
  first: SeasonResult
  last: SeasonResult
}) {
  const a = read(metric, first)
  const b = read(metric, last)
  if (a == null || b == null) return <>—</>
  const delta =
    metric.kind === 'damage'
      ? relativeChange(b, a)
      : metric.kind === 'rank'
        ? a - b
        : b - a
  if (delta == null) return <>—</>
  const label =
    metric.kind === 'rank'
      ? delta === 0
        ? 'Same'
        : (delta > 0 ? 'Up ' : 'Down ') + Math.abs(delta)
      : metric.kind === 'tokens'
        ? signed(delta, '', 0)
        : signed(delta, metric.kind === 'damage' ? '%' : ' pt')
  const neutral = metric.kind === 'tokens' || Math.abs(delta) < 0.05
  return (
    <span
      className={
        neutral
          ? 'text-secondary-wh40k'
          : delta > 0
            ? 'text-(--success)'
            : 'text-(--danger)'
      }
    >
      {label}
    </span>
  )
}

export function SeasonComparison({
  seasons,
  cluster,
  selected
}: {
  seasons: SeasonResult[]
  cluster: boolean
  selected: string
}) {
  const [choice, setChoice] = useState<[string, string] | null>(null)
  const find = (season?: string) => seasons.find((r) => r.season === season)
  const last = find(choice?.[1]) ?? find('S' + selected) ?? seasons[0]
  if (!last) return null
  const previous = find(choice?.[0])
  const first =
    previous && previous !== last
      ? previous
      : (seasons[seasons.indexOf(last) + 1] ?? seasons.find((r) => r !== last))
  if (!first)
    return (
      <p className="rounded-xl border border-(--card-border) bg-(--card-bg) p-(--kit-pad) text-sm">
        One recorded season · {last.season}. Comparisons appear after a second
        season with battles.
      </p>
    )
  const from = first.season
  const to = last.season
  const swap = () => setChoice([to, from])
  function picker(label: 'From' | 'To', value: string) {
    return (
      <select
        className="min-h-11 w-full min-w-0 rounded-lg border border-(--card-border) bg-(--dropdown-bg-solid) pl-0.5 [--select-arrow-space:1rem] [background-size:14px_14px] [background-position:right_2px_center] text-center text-xs font-semibold text-primary-wh40k sm:pl-1 sm:[--select-arrow-space:1.5rem] sm:text-sm"
        aria-label={label + ' season'}
        value={value}
        onChange={(event) => {
          const next = event.currentTarget.value
          if (next === from || next === to) swap()
          else setChoice(label === 'From' ? [next, to] : [from, next])
        }}
      >
        {seasons.map((r) => (
          <option key={r.season} value={r.season}>
            {r.season}
          </option>
        ))}
      </select>
    )
  }
  return (
    <section className="min-w-0 rounded-xl border border-(--card-border) bg-(--card-bg) p-(--kit-pad)">
      <div className="flex flex-wrap items-center justify-between gap-1">
        <h3 className="text-base font-semibold">Compare seasons</h3>
        <span className="text-xs text-secondary-wh40k" role="status">
          {from} → {to}
        </span>
      </div>
      <table
        aria-label="Season comparison"
        className="mt-1 w-full table-fixed text-right text-xs tabular-nums sm:text-sm"
      >
        <colgroup>
          <col className="w-[28%]" />
          <col className="w-[23%]" />
          <col className="w-[23%]" />
          <col className="w-[26%]" />
        </colgroup>
        <thead className="text-secondary-wh40k">
          <tr className="[&>th]:py-1 [&>th]:font-medium">
            <th scope="col" className="text-left">
              <button
                type="button"
                className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-lg px-1 text-xs font-semibold text-primary-wh40k hover:bg-(--hover-bg)"
                onClick={swap}
                aria-label="Swap seasons"
              >
                <ArrowLeftRight className="size-4" aria-hidden />
                <span className="max-[360px]:sr-only">Swap</span>
              </button>
            </th>
            <th scope="col" className="pr-0.5">
              {picker('From', from)}
            </th>
            <th scope="col" className="pl-0.5">
              {picker('To', to)}
            </th>
            <th scope="col">Change</th>
          </tr>
        </thead>
        <tbody className="[&_td]:px-0.5 [&_td]:text-center [&_td:last-child]:text-right [&_td:last-child]:font-semibold">
          {metrics(cluster).map((metric) => (
            <tr
              key={metric.label}
              className="border-t border-(--card-border) [&>td]:wrap-anywhere"
            >
              <th
                scope="row"
                className="py-2 pr-1 text-left font-medium text-secondary-wh40k"
              >
                {metric.label}
              </th>
              <td>{result(metric, first)}</td>
              <td className="bg-(--hover-bg) font-semibold">
                {result(metric, last)}
              </td>
              <td>
                <Difference metric={metric} first={first} last={last} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-xs leading-relaxed text-secondary-wh40k">
        Rank changes count places. Percentages compare damage. A dash means
        there’s no comparable result.
      </p>
    </section>
  )
}

export function SeasonRecord({
  seasons,
  cluster,
  selected
}: {
  seasons: SeasonResult[]
  cluster: boolean
  selected: string
}) {
  const fields = metrics(cluster)
  return (
    <section className="min-w-0 rounded-xl border border-(--card-border) bg-(--card-bg) p-(--kit-pad)">
      <h3 className="text-base font-semibold">Season record</h3>
      <p className="mt-1 text-xs text-secondary-wh40k">
        Guild{cluster ? ' and cluster' : ''} comparisons use Legendary and
        Mythic battles. Tokens count battles with damage across all rarities.
        Per token shows the average damage in those battles.
      </p>
      <table
        aria-label="Season record"
        className="mt-3 block w-full text-right text-sm tabular-nums xl:table"
      >
        <thead className="hidden text-xs text-secondary-wh40k xl:table-header-group">
          <tr className="[&>th]:py-2 [&>th]:font-medium">
            <th scope="col" className="text-left">
              Season
            </th>
            {fields.map((field) => (
              <th key={field.label} scope="col">
                {field.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="grid gap-x-5 md:grid-cols-2 xl:table-row-group">
          {seasons.map((row) => (
            <tr
              key={row.season}
              className="grid min-w-0 grid-cols-2 items-baseline gap-x-3 gap-y-1 border-t border-(--card-border) py-2 sm:grid-cols-3 xl:table-row xl:[&>td]:pl-2"
            >
              <th
                scope="row"
                className="col-span-full text-left font-semibold xl:py-2.5"
              >
                {row.season}
                {row.season === 'S' + selected && (
                  <span className="ml-1 text-xs font-normal text-secondary-wh40k">
                    Selected
                  </span>
                )}
              </th>
              {fields.map((field) => (
                <td
                  key={field.label}
                  className="flex min-w-0 flex-wrap justify-between gap-1 xl:table-cell"
                >
                  <span className="text-xs text-secondary-wh40k xl:hidden">
                    {field.label}
                  </span>
                  <span className="font-medium">
                    {result(field, row, true)}
                  </span>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}
