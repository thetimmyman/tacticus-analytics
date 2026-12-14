'use client'

import { useState } from 'react'
import Link from 'next/link'
import { ChevronRight, Search } from 'lucide-react'
import { DataTable, Input, Chip, type DataTableColumn } from '@tacticus/ui-kit'
import { FilterBar } from '@/app/components/ui/FilterBar'
import { MarginMeter } from './MarginMeter'
import { getHrefWithSeason } from '@/app/lib/utils/navigation'
import { formatUtcDateShort } from '@/app/lib/season-date/date-format'
import { extractWarNumbers } from '@/app/lib/war/timing/phase-calculator'
import {
  resultOf,
  scoreMargin,
  reportTime,
  type WarMatch
} from './war-reports-model'

const number = new Intl.NumberFormat('en-US')
const signed = new Intl.NumberFormat('en-US', { signDisplay: 'exceptZero' })
const score = (n: number | null) => (n === null ? '—' : number.format(n))
const labels = { win: 'Win', loss: 'Loss', draw: 'Draw', unknown: 'No result' }
const tones = {
  win: 'good',
  loss: 'bad',
  draw: 'neutral',
  unknown: 'neutral'
} as const
const selectStyle =
  'h-11 w-full min-w-0 rounded-lg border border-(--card-border) bg-(--card-bg) px-2 text-sm font-medium text-primary-wh40k [--select-arrow-space:1.5rem] [background-size:16px_16px] [background-position:right_4px_center]'

function stamp(row: WarMatch) {
  const { seasonNumber, warNumber } = extractWarNumbers(row)
  return [
    seasonNumber ? 'S' + seasonNumber : '',
    warNumber ? 'War ' + warNumber : '',
    row.battlefield_level != null ? 'Level ' + row.battlefield_level : ''
  ]
    .filter(Boolean)
    .join(' · ')
}

function Result({ row }: { row: WarMatch }) {
  const outcome = resultOf(row)
  return <Chip tone={tones[outcome]}>{labels[outcome]}</Chip>
}

function Margin({ row, maximum }: { row: WarMatch; maximum: number }) {
  const margin = scoreMargin(row)
  return (
    <span className="inline-flex items-center justify-end gap-2 font-semibold tabular-nums">
      {margin === null ? '—' : signed.format(margin)}
      <MarginMeter margin={margin} maximum={maximum} />
    </span>
  )
}

export default function WarsListClient({
  rows,
  season
}: {
  rows: WarMatch[]
  season: string | null
}) {
  const [search, find] = useState('')
  const [selected, choose] = useState('')
  const [outcome, narrow] = useState('')
  const query = search.trim().toLowerCase()
  const options = Array.from(
    new Set(rows.map((row) => extractWarNumbers(row).seasonNumber))
  ).sort((a, b) => b - a)
  const filtered = rows.filter(
    (row) =>
      (!query ||
        row.opponent_guild_name.toLowerCase().includes(query) ||
        row.opponent_guild_code?.toLowerCase().includes(query)) &&
      (!outcome || resultOf(row) === outcome) &&
      (!selected || String(extractWarNumbers(row).seasonNumber) === selected)
  )
  const maximum = rows.reduce(
    (n, row) => Math.max(n, Math.abs(scoreMargin(row) ?? 0)),
    1
  )
  const href = (row: WarMatch) =>
    getHrefWithSeason('/wars/' + encodeURIComponent(row.war_id), season)
  const columns: DataTableColumn<WarMatch>[] = [
    {
      key: 'opponent',
      header: 'Opponent',
      rowHeader: true,
      sortValue: (row) => row.opponent_guild_name,
      render: (row) => (
        <Link
          href={href(row)}
          prefetch={false}
          className="group flex min-h-11 min-w-32 items-center gap-2 text-sm text-primary-wh40k hover:underline"
        >
          <span className="min-w-0 max-w-80 font-semibold whitespace-normal wrap-anywhere">
            {row.opponent_guild_name}
          </span>
          <ChevronRight
            className="size-4 shrink-0 text-secondary-wh40k"
            aria-hidden="true"
          />
        </Link>
      )
    },
    {
      key: 'date',
      header: 'Ended',
      sortValue: reportTime,
      render: (row) => formatUtcDateShort(row.war_end_date)
    },
    {
      key: 'season',
      header: 'War',
      sortValue: (row) => {
        const n = extractWarNumbers(row)
        return n.seasonNumber * 100 + n.warNumber
      },
      render: (row) => stamp(row) || '—'
    },
    {
      key: 'result',
      header: 'Result',
      sortValue: (row) => labels[resultOf(row)],
      render: (row) => <Result row={row} />
    },
    {
      key: 'us',
      header: 'Guild',
      align: 'right',
      sortValue: (row) => row.guild_score ?? -1,
      render: (row) => score(row.guild_score)
    },
    {
      key: 'them',
      header: 'Rival',
      align: 'right',
      sortValue: (row) => row.opponent_score ?? -1,
      render: (row) => score(row.opponent_score)
    },
    {
      key: 'margin',
      header: 'Margin',
      align: 'right',
      sortValue: (row) => scoreMargin(row) ?? -Infinity,
      render: (row) => <Margin row={row} maximum={maximum} />
    }
  ]
  return (
    <section className="min-w-0 space-y-2 pt-1">
      <h2 className="text-base font-semibold">War history</h2>
      <FilterBar
        inlineSearch
        search={
          <div className="relative min-w-0 basis-full sm:min-w-48 sm:flex-1">
            <Search
              className="pointer-events-none absolute top-3.5 left-3 size-4 text-secondary-wh40k"
              aria-hidden="true"
            />
            <Input
              className="h-11 w-full pl-9 text-sm"
              type="search"
              aria-label="Find an opponent"
              placeholder="Find an opponent"
              value={search}
              onChange={(e) => find(e.target.value)}
            />
          </div>
        }
        primaryFilters={
          <div className="grid min-w-[min(100%,15rem)] flex-1 grid-cols-2 gap-2 sm:max-w-80">
            <select
              aria-label="War season"
              value={selected}
              onChange={(e) => choose(e.target.value)}
              className={selectStyle}
            >
              <option value="">All seasons</option>
              {options.map((n) => (
                <option key={n} value={n}>
                  {n ? 'Season ' + n : 'Unknown'}
                </option>
              ))}
            </select>
            <select
              aria-label="Result"
              className={selectStyle}
              value={outcome}
              onChange={(e) => narrow(e.target.value)}
            >
              <option value="">All results</option>
              <option value="win">Wins</option>
              <option value="loss">Losses</option>
              <option value="draw">Draws</option>
              <option value="unknown">No result</option>
            </select>
          </div>
        }
        activeCount={[search, selected, outcome].filter(Boolean).length}
        onReset={() => {
          find('')
          choose('')
          narrow('')
        }}
        resultCount={
          filtered.length +
          ' of ' +
          rows.length +
          (rows.length === 1 ? ' report' : ' reports')
        }
      />
      <DataTable
        aria-label="War history"
        rows={filtered}
        rowKey={(r) => r.war_id}
        columns={columns}
        defaultSort={{ key: 'date', direction: 'desc' }}
        density="compact"
        empty={
          <p className="p-3 text-sm text-secondary-wh40k">
            No matches found. Change the filters or reset them to see all
            reports.
          </p>
        }
        mobileCard={(row) => (
          <Link
            className="-m-1 flex min-h-11 items-center justify-between gap-2 p-1 text-primary-wh40k hover:underline"
            href={href(row)}
            prefetch={false}
          >
            <span className="min-w-0 space-y-1">
              <span className="block font-semibold wrap-anywhere">
                {row.opponent_guild_name}
              </span>
              <span className="block text-xs text-secondary-wh40k">
                {stamp(row)}
                {stamp(row) && ' · '}
                <span className="whitespace-nowrap">
                  {formatUtcDateShort(row.war_end_date)}
                </span>
              </span>
              <span className="block text-sm font-semibold tabular-nums">
                <span className="sr-only">Your guild </span>
                {score(row.guild_score)} –{' '}
                <span className="sr-only">opponent </span>
                {score(row.opponent_score)}
              </span>
            </span>
            <span className="flex shrink-0 flex-col items-end gap-2 text-sm">
              <Result row={row} />
              <span className="sr-only">Margin </span>
              <Margin row={row} maximum={maximum} />
            </span>
            <ChevronRight
              aria-hidden="true"
              className="size-4 shrink-0 text-secondary-wh40k"
            />
          </Link>
        )}
      />
    </section>
  )
}
