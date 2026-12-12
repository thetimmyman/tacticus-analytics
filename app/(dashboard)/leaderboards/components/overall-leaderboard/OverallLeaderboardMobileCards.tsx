'use client'
import { ArrowDownWideNarrow, ArrowUpNarrowWide } from 'lucide-react'
import {
  formatNumber,
  formatPercentageDiff
} from '@tacticus/app-core/formatters'
import {
  MobileCardList,
  type MobileCardListItem
} from '@/app/components/ui/MobileCardList'
import { PlayerLink } from '@/app/components/ui/PlayerLink'
import { formatGuildDisplayLabel } from '@/app/lib/format/guild'
import { getLeaderboardRowKey } from './model'
import { RankBadge, RankHistoryButton, RankChange } from './RankHistory'
import type { EnhancedPlayerStats, SortField, SortDirection } from './types'

const choices: Record<SortField, string> = {
  percentVsCluster: 'Score',
  rank: 'Rank',
  rankChange: 'Rank change',
  fiveSeasonAvg: '5-season average',
  name: 'Player',
  guild: 'Guild',
  totalDamage: 'Total damage',
  avgDamage: 'Avg damage',
  battles: 'Battles',
  bombs: 'Bombs',
  kills: 'Kills'
}

interface OverallLeaderboardMobileCardsProps {
  season?: string
  players: EnhancedPlayerStats[]
  userGuild: string
  guildLabels: Record<string, string>
  scoringBasisLabel: string
  sortField?: SortField
  sortDirection?: SortDirection
  onSortChange?: (next: { key: SortField; direction: SortDirection }) => void
  onHistory?: (player: EnhancedPlayerStats) => void
}
export function OverallLeaderboardMobileCards({
  season,
  players,
  userGuild,
  guildLabels,
  scoringBasisLabel,
  sortField = 'percentVsCluster',
  sortDirection = 'desc',
  onSortChange,
  onHistory
}: OverallLeaderboardMobileCardsProps) {
  const ascending = sortDirection === 'asc'
  const Direction = ascending ? ArrowUpNarrowWide : ArrowDownWideNarrow
  const items: MobileCardListItem[] = players.map((player) => ({
    id: getLeaderboardRowKey(player),
    title: (
      <span className="flex min-w-0 items-center gap-2">
        <RankBadge rank={player.scoreRank} />
        <PlayerLink
          guild={player.Guild}
          season={season}
          playerName={player.displayName}
          className="inline-flex min-h-11 min-w-0 items-center text-sm font-bold text-primary-wh40k wrap-anywhere"
        >
          {player.displayName}
        </PlayerLink>
      </span>
    ),
    state: (
      <span className="inline-flex min-h-11 items-center text-base font-bold text-primary-wh40k">
        <span className="sr-only">Score ({scoringBasisLabel})</span>
        {player.performanceValue == null
          ? '—'
          : formatPercentageDiff(player.performanceValue, 1)}
      </span>
    ),
    detail: (
      <>
        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-xs text-secondary-wh40k">
          <span className="wrap-anywhere">
            {player.Guild === userGuild && (
              <span
                aria-hidden
                className="mr-1.5 inline-block size-2 rounded-full bg-(--accent)"
              />
            )}
            {guildLabels[player.Guild] ??
              formatGuildDisplayLabel(null, player.Guild)}
          </span>
          <RankChange change={player.rankChange} />
        </div>
        <dl className="mt-2 grid grid-cols-3 gap-x-1.5 border-t border-(--card-border) pt-2 text-xs tabular-nums text-secondary-wh40k">
          <div>
            <dt>Total damage</dt>
            <dd className="text-sm font-semibold text-primary-wh40k">
              {formatNumber(player.totalDamage)}
            </dd>
          </div>
          <div>
            <dt>Avg damage</dt>
            <dd className="text-sm font-semibold text-primary-wh40k">
              {formatNumber(player.avgDamage)}
            </dd>
          </div>
          <div>
            <dt>Battles / Bombs</dt>
            <dd className="text-sm font-semibold text-primary-wh40k">
              {player.allBattleCount} / {player.bombsUsed}
            </dd>
          </div>
        </dl>
        <div className="mt-1 flex flex-wrap items-center justify-between gap-x-1.5 text-xs text-secondary-wh40k">
          <span>Kills: {player.allBossesKilled}</span>
          {player.fiveSeasonAvgRank != null && (
            <span title="Average battle rank in the prior five seasons">
              5-Season: #{player.fiveSeasonAvgRank.toFixed(1)}
            </span>
          )}
          {onHistory && (
            <RankHistoryButton player={player} onHistory={onHistory} compact />
          )}
        </div>
      </>
    )
  }))
  return (
    <div className="space-y-2 lg:hidden">
      {onSortChange && (
        <div className="flex min-w-0 items-center gap-2">
          <label className="flex min-w-0 flex-1 items-center gap-2 text-sm text-secondary-wh40k">
            Sort<span className="sr-only"> standings</span>
            <select
              value={sortField}
              className="h-11 min-w-0 flex-1 rounded-lg border border-(--card-border) bg-(--input-bg) px-2 text-base text-(--input-text)"
              onChange={(e) => {
                const key = e.target.value as SortField
                onSortChange({
                  key,
                  direction: [
                    'rank',
                    'name',
                    'guild',
                    'fiveSeasonAvg'
                  ].includes(key)
                    ? 'asc'
                    : 'desc'
                })
              }}
            >
              {Object.entries(choices).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            aria-label={
              ascending
                ? 'Ascending, change to descending'
                : 'Descending, change to ascending'
            }
            onClick={() =>
              onSortChange({
                key: sortField,
                direction: ascending ? 'desc' : 'asc'
              })
            }
            className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg border border-(--card-border) bg-(--card-bg) px-2 text-sm text-primary-wh40k hover:bg-(--hover-bg)"
          >
            <Direction aria-hidden className="size-4" />
            <span>{ascending ? 'Ascending' : 'Descending'}</span>
          </button>
        </div>
      )}
      <MobileCardList items={items} />
    </div>
  )
}
