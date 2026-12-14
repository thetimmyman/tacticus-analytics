'use client'

import { useState } from 'react'
import { Search } from 'lucide-react'
import {
  DataTable,
  EmptyState,
  Panel,
  type DataTableColumn,
  type SortDirection
} from '@tacticus/ui-kit'
import { PlayerLink } from '@/app/components/ui/PlayerLink'
import { useMemberLabels } from '@/app/hooks/useMemberLabels'
import { useBossPerformanceOverview } from './hooks/useBossPerformanceData'
import { rankPlayers, type ReportRow, type Measure } from './report-ranking'

type Result = ReturnType<typeof rankPlayers>[number]
type Column = Measure | 'displayName'
const number = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 })

function Place({ row }: { row: Result }) {
  const place = row.tied ? 'Tied for ' + row.rank : 'Rank ' + row.rank
  return (
    <span
      className={
        'inline-flex min-h-7 min-w-9 shrink-0 justify-center items-center rounded-lg px-1.5 text-xs font-bold tabular-nums ' +
        (row.rank === 1
          ? 'bg-[color-mix(in_srgb,var(--accent)_14%,transparent)] text-(--accent)'
          : 'text-secondary-wh40k bg-(--hover-bg)')
      }
    >
      <span className="sr-only">{place}</span>
      <span aria-hidden>
        {row.tied ? '=' : '#'}
        {row.rank}
      </span>
    </span>
  )
}

function Value({
  row,
  metric,
  emphasize
}: {
  row: Result
  metric: Measure
  emphasize: boolean
}) {
  const value = row[metric]
  return (
    <span
      className={
        'block min-w-0 wrap-anywhere tabular-nums ' +
        (emphasize ? 'font-bold text-primary-wh40k' : 'text-secondary-wh40k')
      }
    >
      {value == null ? '—' : number.format(value)}
      {emphasize && (
        <span
          className="mt-1 block h-1 rounded-full bg-[color-mix(in_srgb,var(--text-secondary)_15%,transparent)]"
          aria-hidden
        >
          <span
            className="block h-full rounded-full bg-(--accent)"
            style={{
              width: (row.peak > 0 ? (row.value / row.peak) * 100 : 0) + '%'
            }}
          />
        </span>
      )}
    </span>
  )
}

interface ReportRankingsProps {
  kind: 'main' | 'combined' | 'prime' | 'lap'
  players: ReportRow[]
  title: string
}

export function ReportRankings({ kind, players, title }: ReportRankingsProps) {
  const { selectedGuild, selectedSeason } = useBossPerformanceOverview()
  const { labelFor } = useMemberLabels()
  const [query, setQuery] = useState('')
  const [measure, setMeasure] = useState<Measure>(
    kind === 'lap'
      ? 'totalDamage'
      : kind === 'combined'
        ? 'tokenCount'
        : 'avgDamage'
  )
  const [sort, setSort] = useState<{ key: Column; direction: SortDirection }>({
    key: measure,
    direction: 'desc'
  })
  const rows = rankPlayers(players, measure, query, labelFor)
  const labels = {
    avgDamage: 'Average',
    totalDamage: 'Total',
    maxHit: 'Best hit',
    hitCount: 'Scored hits',
    tokenCount: kind === 'prime' ? 'Hits' : 'Tokens'
  }
  const measures: Measure[] =
    kind === 'lap'
      ? ['totalDamage', 'avgDamage', 'maxHit', 'hitCount', 'tokenCount']
      : kind === 'main'
        ? ['avgDamage', 'totalDamage', 'maxHit', 'tokenCount']
        : ['avgDamage', 'maxHit', 'tokenCount']
  const player = (row: Result) => (
    <div className="flex min-w-0 items-center gap-2 text-sm font-semibold text-primary-wh40k">
      <Place row={row} />
      {row.displayName ? (
        <PlayerLink
          playerName={row.displayName}
          season={selectedSeason}
          guild={selectedGuild}
          className="inline-flex min-w-0 items-center wrap-anywhere [&:is(a)]:min-h-11 [&:is(a)]:min-w-11 [&:is(a)]:underline [&:is(a)]:underline-offset-2"
        />
      ) : (
        <span>Unnamed player</span>
      )}
    </div>
  )
  const columns: DataTableColumn<Result, Column>[] = [
    {
      key: 'displayName',
      header: 'Player',
      rowHeader: true,
      render: player,
      sortValue: (row) => row.displayName,
      className: 'max-w-[18rem] whitespace-normal [&:has(a)]:py-0!'
    },
    ...measures.map((metric): DataTableColumn<Result, Column> => ({
      key: metric,
      header: labels[metric],
      sortValue: (row) => row[metric] ?? 0,
      align: 'right',
      render: (row) => (
        <Value row={row} metric={metric} emphasize={measure === metric} />
      ),
      className: 'text-sm min-w-24'
    }))
  ]
  const details =
    kind === 'lap'
      ? 'Players with scored main hits. Tokens include their other attempts on this lap.'
      : kind === 'prime'
        ? 'Up to 20 players by average damage. Hits count positive attacks on this prime.'
        : kind === 'combined'
          ? 'Up to 30 players by prime tokens spent. Only positive hits count toward damage.'
          : 'Scored main damage and all main tokens per player.'
  return (
    <Panel as="div" flush>
      <div className="flex flex-wrap items-center gap-2 px-(--kit-pad) py-2">
        <div className="min-w-0 grow basis-64">
          <h3 className="text-base font-semibold wrap-anywhere text-primary-wh40k">
            {title}
          </h3>
          <p className="mt-0.5 max-w-prose text-xs leading-relaxed text-secondary-wh40k">
            {details}
          </p>
        </div>
        <label className="relative min-w-0 grow basis-48 sm:max-w-64">
          <Search
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-secondary-wh40k"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search rankings"
            placeholder="Find a player"
            className="min-h-11 w-full min-w-0 rounded-lg border border-(--card-border) bg-(--input-bg) pr-2 pl-9! text-base text-(--input-text) sm:text-sm"
          />
        </label>
      </div>
      <div className="flex flex-wrap justify-between gap-x-2 gap-y-1 border-y border-(--card-border) bg-(--hover-bg) px-(--kit-pad) py-1.5 text-xs text-secondary-wh40k">
        <span role="status">
          {rows.length} of {players.length}{' '}
          {players.length === 1 ? 'player' : 'players'} · Ranked by{' '}
          {labels[measure].toLowerCase()}
        </span>
        <span className="max-sm:sr-only">Equal results share a rank</span>
      </div>
      <DataTable
        rows={rows}
        aria-label={title}
        columns={columns}
        rowKey={(row) => row.id}
        density="compact"
        sort={sort}
        onSortChange={(next) => {
          setSort(next)
          if (next.key !== 'displayName') setMeasure(next.key)
        }}
        className="max-lg:p-2"
        empty={
          <EmptyState size="sm" title="No matching players">
            <button
              type="button"
              className="min-h-11 rounded-lg px-3 font-semibold text-primary-wh40k hover:bg-(--hover-bg)"
              onClick={() => setQuery('')}
            >
              Clear search
            </button>
          </EmptyState>
        }
        mobileCard={(row) => (
          <>
            {player(row)}
            <dl
              className={
                'mt-2 grid gap-x-2 gap-y-2 text-sm ' +
                (kind === 'lap'
                  ? 'grid-cols-2 sm:grid-cols-5'
                  : kind === 'main'
                    ? 'grid-cols-2 sm:grid-cols-4'
                    : 'grid-cols-3')
              }
            >
              {measures.map((metric) => (
                <div className="min-w-0" key={metric}>
                  <dt className="text-xs text-secondary-wh40k">
                    {labels[metric]}
                  </dt>
                  <dd>
                    <Value
                      row={row}
                      metric={metric}
                      emphasize={metric === measure}
                    />
                  </dd>
                </div>
              ))}
            </dl>
          </>
        )}
      />
    </Panel>
  )
}

export function BossRankingsPanel() {
  const { playerBossStats, topStats } = useBossPerformanceOverview()
  if (!playerBossStats.length)
    return (
      <Panel as="div" flush>
        <EmptyState title="No scored main hits" size="sm">
          {topStats.totalBossTokens
            ? 'Only zero damage or finishing hits were recorded. Check Battles for the full log.'
            : 'Only prime battles are recorded for this stage. Open Primes for damage by player.'}
        </EmptyState>
      </Panel>
    )
  return (
    <ReportRankings
      title="Main boss rankings"
      kind="main"
      players={playerBossStats}
    />
  )
}
