'use client'

import { useState, useMemo } from 'react'
import { ChevronRight } from 'lucide-react'
import {
  DataTable,
  Panel,
  SegmentedToggle,
  type SortDirection,
  type DataTableColumn
} from '@tacticus/ui-kit'
import type { PerformanceMode } from '@tacticus/app-core/performance-calculations.types'
import { usePlayerSeasonRankings } from '@/app/lib/hooks/usePlayerSeasonRankings'
import { useMemberLabels } from '@/app/hooks/useMemberLabels'
import type {
  PlayerSeasonRankingRow as Player,
  RosterScope
} from '@/app/lib/calculations/experimental/player-season-rankings'
import {
  completedSeasons,
  playerLabel,
  seasonScores,
  scoreText,
  scoreTint
} from './season-scores'
import { ReportStatus } from './ReportStatus'
import { PlayerSeasons } from './PlayerSeasons'

const modes: { value: PerformanceMode; label: string }[] = [
  { value: 'battle-weighted', label: 'Battle' },
  { value: 'token-weighted', label: 'Token' },
  { value: 'target-weighted', label: 'Target' }
]
const guides: Record<PerformanceMode, string> = {
  'battle-weighted': 'Damage vs the guild average, weighted by battles.',
  'token-weighted':
    'Battle performance adjusted for the share of available tokens used.',
  'target-weighted':
    'Damage vs assigned or estimated targets. Up to five completed seasons.'
}
type Row = ReturnType<typeof seasonScores>[number]
type Sort = { key: string; direction: SortDirection }

function Score({
  value,
  season,
  chosen
}: {
  value: number | null | undefined
  season?: string
  chosen?: boolean
}) {
  return (
    <span
      className={
        'flex min-h-9 min-w-0 flex-col items-center justify-center rounded-md py-1 text-center text-xs font-semibold tracking-tight wrap-anywhere tabular-nums xl:text-sm ' +
        (chosen ? 'inset-ring-1 inset-ring-(--text-accent)' : '')
      }
      style={{ backgroundColor: scoreTint(value) }}
    >
      {season && (
        <span className="text-micro font-medium text-secondary-wh40k">
          S{season}
        </span>
      )}
      {scoreText(value)}
    </span>
  )
}
const field =
  'h-11 min-w-0 rounded-lg border border-(--card-border) bg-(--dropdown-bg-solid) pl-2 text-base sm:text-sm [--select-arrow-space:1.5rem] [background-size:16px_16px] [background-position:right_4px_center]'

export function PlayerSeasonRankingHeatmap({
  guildCode,
  latestSeason
}: {
  guildCode: string
  latestSeason: string
}) {
  const [mode, setMode] = useState<PerformanceMode>('battle-weighted')
  const [length, setLength] = useState<5 | 10>(5)
  const [scope, setScope] = useState<RosterScope>('current')
  const [search, setSearch] = useState('')
  const [sort, setSort] = useState<Sort>({ key: 'average', direction: 'desc' })
  const [inspect, setInspect] = useState<Player>()
  const { labelFor } = useMemberLabels()
  const seasons = useMemo(
    () => completedSeasons(latestSeason, length, mode),
    [latestSeason, length, mode]
  )
  const query = usePlayerSeasonRankings(guildCode, seasons, { mode })
  const active: Sort =
    sort.key === 'name' || sort.key === 'average' || seasons.includes(sort.key)
      ? sort
      : { key: 'average', direction: 'desc' }
  const name = (player: Player) => labelFor(playerLabel(player))
  const scoped = (query.data?.rows ?? []).filter(
    (p) => scope === 'all' || p.isCurrent
  )
  const ranked = seasonScores(scoped, active.key, active.direction)
  const term = search.trim().toLowerCase()
  const visible = ranked.filter(({ player }) =>
    name(player).toLowerCase().includes(term)
  )
  const showPlayer = ({ player, rank }: Row, phone = false) => (
    <button
      type="button"
      onClick={() => setInspect(player)}
      aria-haspopup="dialog"
      className="no-transition flex min-h-11 w-full min-w-0 flex-col justify-center gap-2 rounded-lg text-left text-sm hover:bg-(--hover-bg) focus-visible:-outline-offset-2"
    >
      <span className="sr-only">Season scores for </span>
      <span className="flex w-full min-w-0 items-center gap-1.5">
        <span className="shrink-0 text-xs font-semibold text-secondary-wh40k tabular-nums">
          {rank == null ? '—' : '#' + rank}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold whitespace-normal wrap-anywhere">
            {name(player)}
          </span>
          <span className="block text-xs font-normal whitespace-normal text-secondary-wh40k">
            {player.seasonsPlayed} of {seasons.length}
            <span className="sr-only"> seasons</span>
            {!player.isCurrent ? ' · Past roster' : ''}
          </span>
        </span>
        {phone && (
          <span className="shrink-0 text-right text-sm font-bold tabular-nums">
            <span className="block text-xs font-normal text-secondary-wh40k">
              Average
            </span>
            {scoreText(player.avg)}
          </span>
        )}
        <ChevronRight
          aria-hidden
          className="size-4 shrink-0 text-secondary-wh40k"
        />
      </span>
      {phone && (
        <span
          className={
            'grid w-full min-w-0 grid-cols-5 gap-1 ' +
            (seasons.length > 5 ? 'sm:grid-cols-10' : '')
          }
        >
          {seasons.map((season) => (
            <Score
              key={season}
              season={season}
              value={player.cellsBySeason[season]}
              chosen={active.key === season}
            />
          ))}
        </span>
      )}
    </button>
  )
  const columns: DataTableColumn<Row>[] = [
    {
      key: 'name',
      header: 'Player',
      render: (r) => showPlayer(r),
      headerClassName: 'w-[21%]'
    },
    {
      key: 'average',
      header: 'Average',
      render: (r) => (
        <Score value={r.player.avg} chosen={active.key === 'average'} />
      ),
      align: 'center',
      headerClassName: 'w-[4.5rem] xl:w-24 [&_button]:px-0! [&_button]:gap-0.5',
      className: 'px-1!'
    },
    ...seasons.map((season): DataTableColumn<Row> => ({
      key: season,
      header: 'S' + season,
      align: 'center',
      className: 'px-0.5! xl:px-1!',
      headerClassName: '[&_button]:px-0! [&_button]:gap-0.5',
      render: (r) => (
        <Score
          value={r.player.cellsBySeason[season]}
          chosen={active.key === season}
        />
      )
    }))
  ]
  const target = mode === 'target-weighted'
  return (
    <Panel
      headingLevel={2}
      title="Player rankings"
      meta={guides[mode]}
      className="min-w-0"
    >
      <div className="mb-2 flex min-w-0 flex-wrap items-center gap-2">
        <SegmentedToggle<PerformanceMode>
          label="Weighting"
          className="no-transition w-full shrink-0 [&_button]:min-h-11 [&_button]:whitespace-nowrap [&_button]:text-sm sm:w-auto"
          options={modes}
          value={mode}
          onChange={setMode}
        />
        <select
          aria-label="Roster"
          className={field + ' flex-1 sm:w-40 sm:flex-none'}
          value={scope}
          onChange={(e) =>
            setScope(e.target.value === 'all' ? 'all' : 'current')
          }
        >
          <option value="current">Current roster</option>
          <option value="all">All attackers</option>
        </select>
        <select
          aria-label="Completed seasons"
          disabled={target}
          className={field + ' w-30'}
          value={target ? 5 : length}
          onChange={(e) => setLength(e.target.value === '10' ? 10 : 5)}
        >
          <option value={5}>5 seasons</option>
          <option value={10} disabled={target}>
            10 seasons
          </option>
        </select>
        <input
          type="search"
          placeholder="Find a player"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label="Find a player"
          className="h-11 min-w-0 flex-1 basis-48 rounded-lg border border-(--card-border) bg-(--input-bg) px-3 text-base text-(--input-text) sm:text-sm"
        />
      </div>
      <ReportStatus
        query={query}
        name={target ? 'Target scores' : 'Player rankings'}
      />
      {query.data && (
        <>
          <p className="my-2 flex flex-wrap items-start justify-between gap-x-2 gap-y-1 text-xs text-secondary-wh40k">
            <span role="status">
              {visible.length} of {ranked.length} players
            </span>
            <span>Each season counts equally. Dashes are excluded.</span>
          </p>
          <DataTable
            stickyFirstColumn
            tableClassName="table-fixed min-w-[43rem]"
            rows={visible}
            columns={columns}
            sort={active}
            externallySorted
            onSortChange={(next) =>
              setSort(
                next.key === 'name' && active.key !== next.key
                  ? { ...next, direction: 'asc' }
                  : next
              )
            }
            rowKey={(row) => row.player.playerId}
            density="compact"
            mobileCard={(row) => showPlayer(row, true)}
            empty={
              <div className="p-3 text-center text-sm">
                <p>
                  {term
                    ? 'No matching players.'
                    : scope === 'current' && query.data.rows.length
                      ? 'No current members have scores.'
                      : 'No scores in these seasons.'}
                </p>
                {term ? (
                  <button
                    type="button"
                    className="min-h-11 px-3 font-semibold underline"
                    onClick={() => setSearch('')}
                  >
                    Clear search
                  </button>
                ) : scope === 'current' && query.data.rows.length > 0 ? (
                  <button
                    type="button"
                    className="min-h-11 px-3 font-semibold underline"
                    onClick={() => setScope('all')}
                  >
                    Show all attackers
                  </button>
                ) : null}
              </div>
            }
          />
        </>
      )}
      {inspect && (
        <PlayerSeasons
          player={inspect}
          label={name(inspect)}
          guild={guildCode}
          seasons={seasons}
          basis={modes.find((m) => m.value === mode)!.label}
          close={() => setInspect(undefined)}
        />
      )}
    </Panel>
  )
}
