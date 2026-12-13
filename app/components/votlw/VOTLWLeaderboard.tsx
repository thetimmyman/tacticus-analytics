'use client'
import { useState } from 'react'
import { ArrowUpRight, ChevronDown, Search } from 'lucide-react'
import type { PlayerPoints } from '@tacticus/app-core/votlw.types'
import { DataTable, type DataTableColumn } from '@tacticus/ui-kit'
import { PlayerLink } from '@/app/components/ui/PlayerLink'
import { formatNumber } from '@/app/lib/utils/number-format'
import {
  pointValue,
  rankedPlayers,
  type RankedPlayer,
  type SeasonContext
} from './season-report'

type Props = SeasonContext & {
  playerPoints: PlayerPoints[]
  onScore?: (name: string) => void
}
const average = (row: PlayerPoints) =>
  row.tokenCount > row.sweeps + row.crashes
    ? formatNumber(row.avgDamagePerHit)
    : '—'

const count = (n: number, noun: string) => n + ' ' + noun + (n === 1 ? '' : 's')
export default function VOTLWLeaderboard({
  playerPoints,
  onScore,
  ...context
}: Props) {
  const [all, showAll] = useState(false)
  const [search, setSearch] = useState('')
  const matches = rankedPlayers(playerPoints, all ? search : '')
  const rows = all ? matches : matches.slice(0, 5)
  const name = ({ player }: RankedPlayer) => (
    <PlayerLink
      {...context}
      playerName={player.displayName}
      className="inline-flex min-h-11 min-w-11 items-center font-semibold wrap-anywhere text-slate-50"
    />
  )
  const score = ({ player }: RankedPlayer) =>
    onScore ? (
      <button
        type="button"
        onClick={() => onScore(player.displayName)}
        aria-haspopup="dialog"
        aria-label={
          pointValue(player.totalPoints) + ' points for ' + player.displayName
        }
        className="inline-flex min-h-11 min-w-11 items-center justify-end gap-1 rounded-md px-1 font-bold text-sky-200 underline decoration-sky-300/50 underline-offset-4 tabular-nums hover:text-white"
      >
        {pointValue(player.totalPoints)}
        <ArrowUpRight aria-hidden className="size-4" />
      </button>
    ) : (
      <strong>{pointValue(player.totalPoints)}</strong>
    )
  const columns: DataTableColumn<RankedPlayer>[] = [
    {
      key: 'rank',
      header: 'Rank',
      sortable: false,
      render: (row) => (
        <span className="font-semibold tabular-nums">#{row.rank}</span>
      )
    },
    {
      key: 'player',
      header: 'Player',
      rowHeader: true,
      sortable: false,
      render: name,
      className: 'whitespace-normal!'
    },
    {
      key: 'points',
      header: 'Points',
      align: 'right',
      sortable: false,
      render: score
    },
    {
      key: 'average',
      header: 'Avg. hit',
      align: 'right',
      sortable: false,
      render: (row) => average(row.player)
    },
    {
      key: 'tokens',
      header: 'Tokens',
      align: 'right',
      sortable: false,
      render: (row) => row.player.tokenCount
    },
    {
      key: 'sweeps',
      header: 'Sweeps',
      align: 'right',
      sortable: false,
      render: (row) => row.player.sweeps
    },
    {
      key: 'oneShots',
      header: 'One-shots',
      align: 'right',
      sortable: false,
      render: (row) => row.player.oneShots
    },
    {
      key: 'bombs',
      header: 'Bombs',
      align: 'right',
      sortable: false,
      render: (row) => row.player.bombsUsed
    },
    {
      key: 'crashes',
      header: 'Zero hits',
      align: 'right',
      sortable: false,
      render: (row) => row.player.crashes
    }
  ]
  return (
    <section className="scheme-dark min-w-0 overflow-hidden rounded-xl border border-slate-700 bg-black bg-linear-to-br from-[#171e30] to-[#0d111b] text-slate-50">
      <header className="flex flex-wrap items-center justify-between gap-2 p-(--kit-pad)">
        <div>
          <h2 className="text-base font-bold">Battle Leaderboard</h2>
          <p className="text-sm text-slate-300">
            <span>Full Season Rankings</span> · {playerPoints.length} with
            points
          </p>
        </div>
        {playerPoints.length > 0 && (
          <button
            type="button"
            aria-expanded={all}
            onClick={() => showAll((old) => !old)}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-slate-600 px-3 text-sm font-semibold hover:bg-white/10"
          >
            {all ? 'Show top five' : 'Show Full Rankings'}
            <ChevronDown
              aria-hidden
              className={'size-4 ' + (all ? 'rotate-180' : '')}
            />
          </button>
        )}
      </header>
      {all && (
        <div className="flex flex-wrap items-center gap-2 px-(--kit-pad) pb-2">
          <label className="relative min-w-0 flex-1 basis-56">
            <Search
              aria-hidden
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-secondary-wh40k"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Search player"
              placeholder="Search player…"
              className="min-h-11 w-full min-w-0 rounded-lg border border-slate-600 bg-(--input-bg) pr-2 pl-10! text-base text-(--input-text) sm:text-sm"
            />
          </label>
          <span role="status" className="text-sm text-slate-300">
            {matches.length} of {playerPoints.length}
          </span>
        </div>
      )}
      {rows.length ? (
        <DataTable
          aria-label="Season rankings"
          columns={columns}
          rows={rows}
          rowKey={(row) => row.player.displayName}
          density="compact"
          stickyFirstColumn={false}
          tableFrom="xl"
          mobileCard={(row) => (
            <div className="space-y-0.5">
              <div className="flex min-w-0 items-center gap-2">
                <span className="w-8 shrink-0 text-sm font-semibold text-slate-300 tabular-nums">
                  #{row.rank}
                </span>
                <div className="min-w-0 flex-1 text-sm">{name(row)}</div>
                <div className="shrink-0">
                  {score(row)}
                  <span className="text-xs text-slate-300"> pts</span>
                </div>
              </div>
              <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-300 tabular-nums">
                <span>Avg. hit {average(row.player)}</span>
                <span>{count(row.player.tokenCount, 'token')}</span>
                <span>{count(row.player.sweeps, 'sweep')}</span>
                {all && (
                  <>
                    <span>{count(row.player.oneShots, 'one-shot')}</span>
                    <span>{count(row.player.bombsUsed, 'bomb')}</span>
                    <span>{count(row.player.crashes, 'zero hit')}</span>
                  </>
                )}
              </div>
            </div>
          )}
        />
      ) : (
        <p className="p-(--kit-pad) text-sm text-slate-300">
          {search
            ? 'No player matches that name.'
            : 'Players appear here when they earn points.'}
        </p>
      )}
      <p className="border-t border-slate-700 px-(--kit-pad) py-2.5 text-xs text-slate-300">
        {onScore ? 'Open a score to see the awards behind it. ' : ''}Equal
        scores go to more battle tokens, then the earlier first battle.
      </p>
    </section>
  )
}
