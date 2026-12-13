'use client'

import { useMemo, useState } from 'react'
import { DataTable, type DataTableColumn } from '@tacticus/ui-kit'
import { ChevronRight } from 'lucide-react'
import { BarMeter } from '@/app/components/ui/BarMeter'
import type { UnitPerformance } from '../_types'
import { LineupPortrait } from './LineupPortrait'
import { terms, rate, type Side } from './combinations'
import { average, heroKey, sortHeroes, type HeroSort } from './hero-results'
const numbers = new Intl.NumberFormat('en-US')
type Open = (hero: UnitPerformance) => void

function Identity({ hero, open }: { hero: UnitPerformance; open?: Open }) {
  const { unit } = hero
  const content = (
    <>
      <span className="w-10 shrink-0">
        <LineupPortrait unit={unit} details />
      </span>
      <span className="min-w-0 flex-1 font-semibold wrap-anywhere text-primary-wh40k">
        {unit.name}
        {unit.faction && (
          <span className="block text-xs font-normal text-secondary-wh40k">
            {unit.faction}
          </span>
        )}
      </span>
    </>
  )
  return open ? (
    <button
      type="button"
      aria-label={'View ' + unit.name}
      onClick={() => open(hero)}
      className="flex min-h-11 w-full min-w-0 items-center gap-2 rounded-md text-left text-sm hover:bg-(--hover-bg)"
    >
      {content}
      <ChevronRight
        aria-hidden
        className="size-4 shrink-0 text-secondary-wh40k"
      />
    </button>
  ) : (
    <div className="flex min-w-0 items-center gap-2">{content}</div>
  )
}
function Ratio({ hero, side }: { hero: UnitPerformance; side: Side }) {
  return (
    <div className="ml-auto flex max-w-44 items-center justify-end gap-2 tabular-nums">
      <BarMeter
        ariaLabel={terms(side).rate + ' for ' + hero.unit.name}
        value={hero.winRate}
        className="min-w-8 flex-1"
        size="xs"
        animate={false}
      />
      <span className="min-w-12 font-semibold">{rate(hero.winRate)}</span>
    </div>
  )
}

function RecordLine({ hero, side }: { hero: UnitPerformance; side: Side }) {
  const text = terms(side)
  return (
    <span className="block text-xs whitespace-nowrap text-secondary-wh40k tabular-nums">
      <span className="sr-only">{text.won} </span>
      {numbers.format(hero.wins)}
      <span aria-hidden> – </span>
      <span className="sr-only"> {text.lost} </span>
      {numbers.format(hero.losses)}
    </span>
  )
}

function ResultCard({
  hero,
  side,
  open
}: {
  hero: UnitPerformance
  side: Side
  open?: Open
}) {
  const text = terms(side)
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <Identity hero={hero} open={open} />
        </div>
        <div className="text-right text-xs text-secondary-wh40k">
          {text.rate}
          <strong className="block text-lg text-primary-wh40k tabular-nums">
            {rate(hero.winRate)}
          </strong>
        </div>
      </div>
      <BarMeter
        ariaLabel={text.rate + ' for ' + hero.unit.name}
        value={hero.winRate}
        size="xs"
        animate={false}
      />
      <dl className="grid grid-cols-3 gap-2 text-xs text-secondary-wh40k">
        <div>
          <dt>Uses</dt>
          <dd className="text-sm font-semibold text-primary-wh40k tabular-nums">
            {numbers.format(hero.uses)}
          </dd>
        </div>
        <div>
          <dt>{side === 'offense' ? 'Avg score' : 'Avg conceded'}</dt>
          <dd className="text-sm font-semibold text-primary-wh40k tabular-nums">
            {average(hero.avgScore)}
          </dd>
        </div>
        <div>
          <dt>Avg kills</dt>
          <dd className="text-sm font-semibold text-primary-wh40k tabular-nums">
            {average(hero.avgKills)}
          </dd>
        </div>
      </dl>
      <p className="text-xs text-secondary-wh40k tabular-nums">
        {text.won}{' '}
        <strong className="text-primary-wh40k">
          {numbers.format(hero.wins)}
        </strong>{' '}
        · {text.lost}{' '}
        <strong className="text-primary-wh40k">
          {numbers.format(hero.losses)}
        </strong>
      </p>
    </div>
  )
}

export default function PerformanceTable({
  rows,
  side = 'offense',
  open
}: {
  rows: UnitPerformance[]
  side?: Side
  open?: Open
}) {
  const [sort, setSort] = useState<HeroSort>({
    key: 'winRate',
    direction: 'desc'
  })
  const sorted = useMemo(() => sortHeroes(rows, sort), [rows, sort])
  const text = terms(side)
  const columns: DataTableColumn<UnitPerformance, HeroSort['key']>[] = [
    {
      key: 'unit',
      header: 'Unit',
      rowHeader: true,
      render: (hero) => <Identity hero={hero} open={open} />
    },
    {
      key: 'uses',
      header: 'Uses',
      align: 'right',
      render: (hero) => (
        <div className="tabular-nums">
          {numbers.format(hero.uses)}
          <RecordLine hero={hero} side={side} />
        </div>
      )
    },
    {
      key: 'winRate',
      header: text.rate,
      align: 'right',
      render: (hero) => <Ratio hero={hero} side={side} />
    },
    {
      key: 'avgScore',
      header: side === 'offense' ? 'Avg score' : 'Avg conceded',
      align: 'right',
      render: (hero) => average(hero.avgScore)
    },
    {
      key: 'avgKills',
      header: 'Avg kills',
      align: 'right',
      render: (hero) => average(hero.avgKills)
    }
  ]
  return (
    <DataTable
      rows={sorted}
      aria-label={text.side + ' Heroes'}
      columns={columns}
      rowKey={heroKey}
      sort={sort}
      externallySorted
      onSortChange={setSort}
      mobileCard={
        rows.length
          ? (hero) => <ResultCard hero={hero} side={side} open={open} />
          : undefined
      }
      stickyHeader
      className="lg:[--hero-height:min(68dvh,50rem)]"
      maxHeight="var(--hero-height,none)"
      density="compact"
      tableClassName="text-sm [&_tbody_th]:min-w-44 [&_tbody_th]:max-w-64 [&_tbody_td]:tabular-nums [&_thead_th:nth-child(3)]:min-w-36"
      empty={
        <div className="p-8 text-center text-sm text-secondary-wh40k">
          No data available for the selected period.
        </div>
      }
    />
  )
}
