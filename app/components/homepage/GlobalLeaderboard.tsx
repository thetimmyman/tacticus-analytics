'use client'

import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { formatDamage } from '@tacticus/app-core/formatters'
import type { Database } from '@tacticus/app-core/types'
import { DataTable, type DataTableColumn } from '@tacticus/ui-kit/DataTable'
import { EmptyState } from '@tacticus/ui-kit/EmptyState'
import { Panel } from '@tacticus/ui-kit/Panel'
import { SegmentedToggle } from '@tacticus/ui-kit/SegmentedToggle'
import { LoadingSpinner } from '@tacticus/ui-kit/loading'
import { CACHE_CONFIG } from '@/app/lib/config/constants'
import { dbClient } from '@/app/lib/db/client'
import { formatGuildDisplayLabel } from '@/app/lib/format/guild'
import { createComponentLogger } from '@/app/lib/logging/client'

const logger = createComponentLogger('components.homepage.GlobalLeaderboard')
type Player =
  Database['public']['Functions']['get_public_global_leaderboard']['Returns'][number]
const metrics = [
  { value: 'total_damage', label: 'Total' },
  { value: 'avg_damage', label: 'Average' },
  { value: 'performance_score', label: 'Score' }
] as const
type Metric = (typeof metrics)[number]['value']

/** Only compare the returned players. No metric switch widens the public list. */
function rankedPlayers(players: Player[], metric: Metric) {
  const maxTotal = Math.max(...players.map((p) => p.total_damage))
  const maxAverage = Math.max(...players.map((p) => p.avg_damage))
  const maxBattles = Math.max(...players.map((p) => p.battle_count))
  const share = (value: number, maximum: number) =>
    maximum > 0 ? value / maximum : 0

  return players
    .map((player) => ({
      ...player,
      performance_score:
        share(player.total_damage, maxTotal) * 60 +
        share(player.avg_damage, maxAverage) * 30 +
        share(player.battle_count, maxBattles) * 10
    }))
    .sort((a, b) => b[metric] - a[metric])
    .map((player, index) => ({ ...player, rank: index + 1 }))
}

function guild(player: Player) {
  return formatGuildDisplayLabel({ display_name: player.guild_display_name })
}

function damage(player: Player, key: 'total_damage' | 'avg_damage') {
  return `${player.is_obfuscated ? '~' : ''}${formatDamage(player[key])}`
}

function Rank({ rank }: { rank: number }) {
  return (
    <span className="inline-flex min-w-9 justify-center rounded-md border border-(--card-border) bg-(--hover-bg) px-1.5 py-1 font-semibold tabular-nums">
      #{rank}
    </span>
  )
}

export function GlobalLeaderboard() {
  const [metric, setMetric] = useState<Metric>('total_damage')
  const {
    data: players = [],
    isLoading,
    isError,
    isFetching,
    refetch
  } = useQuery({
    queryKey: ['global_leaderboard'],
    queryFn: async () => {
      const { data, error } = await dbClient().rpc(
        'get_public_global_leaderboard',
        { p_limit: 10 }
      )
      if (error) {
        logger.error({ err: error }, 'Error fetching leaderboard:')
        throw error
      }
      return data ?? []
    },
    staleTime: CACHE_CONFIG.STALE_TIME.SHORT,
    gcTime: 10 * 60 * 1000
  })

  if (isLoading)
    return <LoadingSpinner message="Loading rankings…" variant="sacred" />
  if (isError && !players.length) {
    return (
      <Panel role="alert">
        <EmptyState
          title="Rankings unavailable"
          action={
            <button
              type="button"
              disabled={isFetching}
              className="btn-wh40k min-h-11"
              onClick={() => void refetch()}
            >
              Try again
            </button>
          }
        >
          The public player list couldn’t be loaded.
        </EmptyState>
      </Panel>
    )
  }
  if (!players.length) {
    return (
      <Panel role="status">
        <EmptyState title="No published results yet" />
      </Panel>
    )
  }
  const entries = rankedPlayers(players, metric)
  const columns: DataTableColumn<Player>[] = [
    { key: 'rank', header: 'Rank', render: (row) => <Rank rank={row.rank} /> },
    {
      key: 'player',
      header: 'Player',
      render: (row) => (
        <strong className="wrap-anywhere">{row.display_name}</strong>
      )
    },
    { key: 'guild', header: 'Guild', render: guild },
    {
      key: 'cluster',
      header: 'Cluster',
      render: (row) => row.cluster_display_name
    },
    {
      key: 'total_damage',
      header: 'Total damage',
      align: 'right',
      render: (row) => damage(row, 'total_damage')
    },
    {
      key: 'avg_damage',
      header: 'Average',
      align: 'right',
      render: (row) => damage(row, 'avg_damage')
    },
    {
      key: 'battles',
      header: 'Battles',
      align: 'right',
      render: (row) => row.battle_count
    }
  ]
  if (metric === 'performance_score')
    columns.push({
      key: 'performance_score',
      header: 'Score',
      align: 'right',
      render: (row) => row.performance_score.toFixed(1)
    })
  const summary =
    metric === 'performance_score'
      ? 'Score uses 60% total damage, 30% average damage and 10% battle count, relative to the leaders shown.'
      : metric === 'avg_damage'
        ? 'Ordered by damage per battle.'
        : 'Ordered by total damage.'

  return (
    <Panel
      title="Player rankings"
      headingLevel={2}
      meta={isError ? `Showing the previous results. ${summary}` : summary}
      actions={
        <SegmentedToggle
          label="Rank players by"
          options={[...metrics]}
          value={metric}
          onChange={setMetric}
          className="w-full sm:w-auto [&>button]:min-h-11 [&>button]:text-sm"
        />
      }
      className="text-primary-wh40k"
      footer={
        entries.some((row) => row.is_obfuscated)
          ? 'A ~ marks a rounded damage value.'
          : undefined
      }
      flush
    >
      <DataTable
        rows={entries}
        rowKey={(row) => String(row.rank)}
        columns={columns.map((column) => ({
          ...column,
          sortable: false,
          className:
            column.key === metric
              ? 'bg-(--hover-bg) font-bold tabular-nums'
              : 'tabular-nums'
        }))}
        mobileCard={(row) => (
          <>
            <div className="flex items-center gap-3 text-sm">
              <Rank rank={row.rank} />
              <div className="min-w-0 wrap-anywhere">
                <p className="font-semibold">{row.display_name}</p>
                <p className="text-xs text-secondary-wh40k">
                  {[guild(row), row.cluster_display_name]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </div>
              {metric === 'performance_score' && (
                <span className="ml-auto shrink-0 rounded-lg bg-(--hover-bg) px-2 py-1 font-semibold tabular-nums">
                  Score {row.performance_score.toFixed(1)}
                </span>
              )}
            </div>
            <dl className="mt-2 grid grid-cols-3 gap-1 text-center text-xs">
              {columns
                .filter((column) =>
                  ['total_damage', 'avg_damage', 'battles'].includes(column.key)
                )
                .map((column) => (
                  <div
                    key={column.key}
                    className={
                      column.key === metric
                        ? 'rounded-md bg-(--hover-bg) py-1 font-bold'
                        : 'py-1'
                    }
                  >
                    <dt className="text-secondary-wh40k">{column.header}</dt>
                    <dd className="mt-1 text-sm tabular-nums">
                      {column.render(row)}
                    </dd>
                  </div>
                ))}
            </dl>
          </>
        )}
        className="p-2 lg:p-0"
      />
    </Panel>
  )
}
