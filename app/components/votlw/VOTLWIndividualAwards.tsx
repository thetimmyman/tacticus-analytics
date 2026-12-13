'use client'
import { useState } from 'react'
import { DataTable, type DataTableColumn } from '@tacticus/ui-kit'
import type { SetWinner } from '@tacticus/app-core/votlw.types'
import { PlayerLink } from '@/app/components/ui/PlayerLink'
import { BossPortrait } from '@/app/components/ui/BossPortrait'
import { formatNumber } from '@/app/lib/utils/number-format'
import { getBossDisplayName } from '@/app/lib/resolvers/boss-identity'
import {
  stageAwards,
  visibleStages,
  type SeasonContext,
  type StageAward
} from './season-report'

function Stage({ row }: { row: SetWinner }) {
  const boss = getBossDisplayName(row.bossName)
  return (
    <div className="flex min-w-0 items-center gap-2">
      <span aria-hidden>
        <BossPortrait bossName={boss} lookupName={row.bossName} size="small" />
      </span>
      <div className="min-w-0">
        <span className="font-bold text-sky-200">{row.levelString}</span>
        <p className="text-sm font-semibold whitespace-normal wrap-anywhere text-slate-50">
          {boss}
        </p>
      </div>
    </div>
  )
}

export default function VOTLWIndividualAwards({
  setWinners,
  ...context
}: SeasonContext & { setWinners: SetWinner[] }) {
  const [search, setSearch] = useState('')
  const rows = visibleStages(setWinners, search)
  const renderAward = (row: SetWinner, { key }: StageAward) => {
    const name = row[key]
    const value = row[`${key}Value`]
    if (!name)
      return (
        <span aria-label="No award" className="text-sm text-slate-400">
          —
        </span>
      )
    return (
      <PlayerLink
        {...context}
        playerName={name}
        className="inline-flex min-h-11 min-w-11 flex-col justify-center whitespace-normal"
      >
        <span className="text-sm font-semibold wrap-anywhere text-slate-50">
          {name}
        </span>
        <span className="text-xs text-slate-300 tabular-nums">
          {value == null ? 'Unavailable' : formatNumber(value)}
        </span>
      </PlayerLink>
    )
  }
  const columns: DataTableColumn<SetWinner>[] = [
    {
      key: 'stage',
      header: 'Stage',
      rowHeader: true,
      sortable: false,
      render: (row) => <Stage row={row} />,
      className: 'min-w-36 max-w-52'
    },
    ...stageAwards.map((award) => ({
      key: award.key,
      header: award.label,
      headerTitle: award.metric,
      sortable: false,
      render: (row: SetWinner) => renderAward(row, award),
      className: 'min-w-28 max-w-48'
    }))
  ]
  return (
    <section className="scheme-dark min-w-0 overflow-hidden rounded-xl border border-slate-700 bg-black bg-linear-to-br from-[#171e30] to-[#0d111b] text-slate-50">
      <div className="space-y-2 p-(--kit-pad)">
        <header className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold">Champion Stats</h2>
            <p className="text-sm text-slate-300">
              Battle Records &amp; Achievements
            </p>
          </div>
          {setWinners.length > 0 && (
            <input
              aria-label="Search stage awards"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Stage, boss or player"
              className="min-h-11 w-full min-w-0 rounded-lg border border-slate-600 bg-(--input-bg) px-3 text-base text-(--input-text) sm:w-64 sm:text-sm"
            />
          )}
        </header>
        {setWinners.length > 0 && (
          <p className="text-xs text-slate-300">
            Showing: Level, boss and winners. Medals and primes use adjusted
            average damage. Most damage shows the stage total.
          </p>
        )}
      </div>
      {rows.length ? (
        <DataTable
          aria-label="Stage winners and damage"
          density="compact"
          rows={rows}
          rowKey={(row) => row.levelString}
          columns={columns}
          tableFrom="xl"
          stickyFirstColumn
          mobileCard={(row) => (
            <article className="min-w-0 space-y-2">
              <Stage row={row} />
              <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 sm:grid-cols-4">
                {stageAwards.map((award) => (
                  <div
                    key={award.key}
                    className="min-w-0 border-t border-slate-600/80 pt-1.5"
                  >
                    <dt className="text-xs font-semibold text-slate-300">
                      {award.label}
                    </dt>
                    <dd className="min-w-0">{renderAward(row, award)}</dd>
                  </div>
                ))}
              </dl>
            </article>
          )}
        />
      ) : (
        <p
          role="status"
          className="px-(--kit-pad) pb-(--kit-pad) text-sm text-slate-300"
        >
          {search
            ? 'No awarded stage matches this search.'
            : 'No stage has a qualifying award yet. Check the scoring rules for eligibility.'}
        </p>
      )}
    </section>
  )
}
