'use client'

import {
  formatNumber,
  formatPercentageDiff
} from '@tacticus/app-core/formatters'
import { PlayerLink } from '@/app/components/ui/PlayerLink'
import { DataTable, type DataTableColumn } from '@tacticus/ui-kit'
import { formatGuildDisplayLabel } from '@/app/lib/format/guild'
import { getLeaderboardRowKey } from './model'
import { RankHistoryButton, RankBadge, RankChange } from './RankHistory'
import type { EnhancedPlayerStats, SortDirection, SortField } from './types'

interface OverallLeaderboardDesktopTableProps {
  season?: string
  rows: EnhancedPlayerStats[]
  scoreRange?: number
  onHistory?: (player: EnhancedPlayerStats) => void
  userGuild: string
  guildLabels: Record<string, string>
  scoringBasisLabel: string
  scoringBasisTableLabel: string
  sortField: SortField
  sortDirection: SortDirection
  onSortChange: (sort: { key: SortField; direction: SortDirection }) => void
}

export function OverallLeaderboardDesktopTable({
  season,
  rows,
  onHistory,
  scoreRange,
  userGuild,
  guildLabels,
  scoringBasisLabel,
  scoringBasisTableLabel,
  sortField,
  sortDirection,
  onSortChange
}: OverallLeaderboardDesktopTableProps) {
  const columns: DataTableColumn<EnhancedPlayerStats, SortField>[] = [
    {
      key: 'name',
      header: 'Player',
      className: 'w-44',
      render: (player) => (
        <PlayerLink
          guild={player.Guild}
          season={season}
          playerName={player.displayName}
          className="inline-flex min-h-11 items-center font-semibold text-primary-wh40k wrap-anywhere"
        >
          {player.displayName}
        </PlayerLink>
      )
    },
    {
      key: 'rank',
      header: 'Rank',
      className: 'w-20',
      render: (player) => <RankBadge rank={player.scoreRank} />
    },
    {
      key: 'percentVsCluster',
      header: scoringBasisTableLabel,
      headerTitle: scoringBasisLabel,
      className: 'w-36',
      render: (player) => (
        <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 font-bold text-primary-wh40k">
          {player.performanceValue == null ? (
            '—'
          ) : (
            <>
              <span className="inline-block min-w-14 text-right">
                {formatPercentageDiff(player.performanceValue, 1)}
              </span>
              <span
                aria-hidden
                className="relative block h-1.5 w-14 rounded-full bg-(--card-border)"
              >
                <span className="absolute left-1/2 -top-0.5 h-2.5 border-l border-(--text-secondary)" />
                <span
                  className="absolute h-full rounded-full"
                  style={{
                    width:
                      (Math.abs(player.performanceValue) /
                        (scoreRange ?? 100)) *
                        50 +
                      '%',
                    ...(player.performanceValue >= 0
                      ? { left: '50%', backgroundColor: 'var(--accent)' }
                      : { right: '50%', backgroundColor: 'var(--warning)' })
                  }}
                />
              </span>
            </>
          )}
        </div>
      )
    },
    {
      key: 'rankChange',
      header: 'Rank change',
      headerTitle: 'Battle rank change from the previous season',
      className: 'w-40',
      render: (player) =>
        onHistory ? (
          <RankHistoryButton player={player} onHistory={onHistory} />
        ) : (
          <RankChange change={player.rankChange} />
        )
    },
    {
      key: 'fiveSeasonAvg',
      header: '5-season avg',
      headerTitle: 'Average battle rank in the previous five seasons',
      className: 'w-32',
      render: (player) =>
        player.fiveSeasonAvgRank == null
          ? '—'
          : '#' + player.fiveSeasonAvgRank.toFixed(1)
    },
    {
      key: 'totalDamage',
      header: 'Total damage',
      className: 'w-32',
      render: (player) => <strong>{formatNumber(player.totalDamage)}</strong>
    },
    {
      key: 'avgDamage',
      header: 'Avg damage',
      className: 'w-32',
      render: (player) => formatNumber(player.avgDamage)
    },
    {
      key: 'guild',
      header: 'Guild',
      className: 'w-40',
      render: (player) => (
        <span className="wrap-anywhere">
          {player.Guild === userGuild && (
            <span
              title="Your guild"
              className="mr-1.5 inline-block size-2 rounded-full bg-(--accent)"
            >
              <span className="sr-only">Your guild</span>
            </span>
          )}
          {guildLabels[player.Guild] ??
            formatGuildDisplayLabel(null, player.Guild)}
        </span>
      )
    },
    {
      key: 'battles',
      header: 'Battles',
      className: 'w-24',
      render: (player) => player.allBattleCount
    },
    {
      key: 'bombs',
      header: 'Bombs',
      className: 'w-24',
      render: (player) => player.bombsUsed
    },
    {
      key: 'kills',
      header: 'Kills',
      className: 'w-20',
      render: (player) => player.allBossesKilled
    }
  ]
  return (
    <div className="hidden min-w-0 lg:block">
      <DataTable
        rows={rows}
        columns={columns}
        sort={{ key: sortField, direction: sortDirection }}
        onSortChange={onSortChange}
        externallySorted
        rowKey={getLeaderboardRowKey}
        density="compact"
        stickyHeader
        tableClassName="min-w-[1312px] table-fixed"
        empty={<></>}
      />
    </div>
  )
}
