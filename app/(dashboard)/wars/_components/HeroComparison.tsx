import { useId, useState } from 'react'
import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { DataTable, type DataTableColumn } from '@tacticus/ui-kit'
import { ModalShell } from '@/app/components/ui/ModalShell'
import type { UnitPerformance } from '../_types'
import { defaultChoice, rate, teamHref, terms, type Side } from './combinations'
import { average, heroKey, sortHeroes, type HeroPeriod } from './hero-results'
import { LineupPortrait } from './LineupPortrait'

const digits = new Intl.NumberFormat('en-US')
type Measure = { name: string; format: (row: UnitPerformance) => string }

function Portrait({ row }: { row: UnitPerformance }) {
  return (
    <div className="flex flex-col items-center gap-1 text-center">
      <span className="block w-12 sm:w-16">
        <LineupPortrait unit={row.unit} details />
      </span>
      <span className="max-w-full text-xs wrap-anywhere normal-case sm:text-sm">
        {row.unit.name}
      </span>
    </div>
  )
}

export function HeroComparison({
  hero,
  rows,
  side,
  period,
  season,
  close
}: {
  hero: UnitPerformance
  rows: UnitPerformance[]
  side: Side
  period: HeroPeriod
  season: string | null
  close: () => void
}) {
  const [id, select] = useState('')
  const title = useId()
  const options = sortHeroes(
    rows.filter((row) => row.unit.id !== hero.unit.id),
    { key: 'unit', direction: 'asc' }
  )
  const other = options.find((row) => heroKey(row) === id)
  const text = terms(side)
  const measures: Measure[] = [
    { name: text.rate, format: (row) => rate(row.winRate) },
    { name: 'Uses', format: (row) => digits.format(row.uses) },
    { name: text.won, format: (row) => digits.format(row.wins) },
    { name: text.lost, format: (row) => digits.format(row.losses) },
    {
      name: side === 'offense' ? 'Avg score' : 'Avg conceded',
      format: (row) => average(row.avgScore)
    },
    { name: 'Avg kills', format: (row) => average(row.avgKills) }
  ]
  const figures = (
    name: string,
    value: UnitPerformance
  ): DataTableColumn<Measure> => ({
    key: name,
    header: <Portrait row={value} />,
    render: (measure) => (
      <span className="font-semibold tabular-nums">
        {measure.format(value)}
      </span>
    ),
    align: 'center',
    sortable: false
  })
  const columns: DataTableColumn<Measure>[] = [
    {
      key: 'label',
      header: 'Metric',
      sortable: false,
      rowHeader: true,
      render: (row) => row.name
    },
    figures('hero', hero)
  ]
  if (other) columns.push(figures('other', other))
  const heroes = other ? [hero.unit.name, other.unit.name] : [hero.unit.name]
  const url = teamHref('/wars/lineups/' + side, season, {
    ...defaultChoice(5),
    min: 1,
    sort: 'uses',
    search: heroes.join(', ')
  })
  return (
    <ModalShell
      titleId={title}
      onClose={close}
      size="md"
      closeLabel="Close hero details"
      contentClassName="space-y-3! p-3! sm:p-5!"
    >
      <div>
        <h2 id={title} className="text-lg font-bold">
          {other ? 'Compare heroes' : 'Hero details'}
        </h2>
        <p className="text-xs text-secondary-wh40k">
          Guild {text.side.toLowerCase()} ·{' '}
          {period === 1 ? 'Latest season' : 'Last ' + period + ' seasons'}
        </p>
      </div>
      {!!options.length && (
        <label className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-sm font-medium">
          Compare with
          <select
            aria-label="Compare with"
            className="min-h-11 min-w-0 flex-1 basis-36 rounded-md border border-(--card-border) bg-(--input-bg) px-2 text-base sm:text-sm"
            value={id}
            onChange={(e) => select(e.target.value)}
          >
            <option value="">Choose a hero</option>
            {options.map((candidate) => (
              <option value={heroKey(candidate)} key={heroKey(candidate)}>
                {candidate.unit.name}
              </option>
            ))}
          </select>
        </label>
      )}
      <DataTable
        rows={measures}
        columns={columns}
        rowKey={(row) => row.name}
        aria-label="Hero results"
        density="compact"
        tableClassName="table-fixed text-xs sm:text-sm [&_th]:px-1! [&_td]:px-1! [&_th]:whitespace-normal! [&_th]:wrap-anywhere [&_td]:wrap-anywhere"
      />
      <p className="text-xs text-secondary-wh40k">
        These are team outcomes for battles with each hero. A dash means an
        average is unavailable.
      </p>
      <div>
        <Link
          className="no-transition flex min-h-11 items-center justify-center gap-2 rounded-md bg-linear-to-r/srgb from-(--cta-from) to-(--cta-to) text-sm font-semibold text-on-cta-wh40k hover:filter-none"
          href={url}
        >
          Find full lineups <ArrowRight aria-hidden className="size-4" />
        </Link>
        <p className="mt-1.5 text-center text-xs text-secondary-wh40k">
          Search the last four global war seasons for{' '}
          {other ? 'both heroes together' : 'this hero'}.
        </p>
      </div>
    </ModalShell>
  )
}
