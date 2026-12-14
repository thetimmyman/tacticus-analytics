import { useState, useMemo } from 'react'
import type {
  PlayerStats,
  BossStatDetail
} from '@/app/components/playerstats/types'
import { applyQualifyingSweepException } from '@/app/lib/calculations/utils/sweep-helpers'
import type { BossDetail, GuildAvgRpcRow } from '@/app/lib/player-stats/types'
import { useGuildBossAverages } from './useGuildBossAverages'
import { formatGuildDisplayLabel } from '@/app/lib/format/guild'

import { VS_GUILD_NA } from '@/app/lib/player-stats/display-scores'
export { VS_GUILD_NA }

export interface GuildComparisonOverlay {
  isCompareToUserGuild: boolean
  setCompareToUserGuild: (value: boolean) => void
  canCompare: boolean
  isLoadingUserGuildAverages: boolean
  comparisonFailed: boolean
  retryComparison: () => void
  showingUserGuild: boolean
  effectiveStats: PlayerStats
  comparisonGuildLabel: string
}

function positiveHitCount(target: BossStatDetail): number {
  return Math.max(target.tokens - (target.crashes ?? 0), 0)
}

function overlayBossStats(
  original: Record<string, BossStatDetail>,
  guildAverages: ReadonlyMap<string, GuildAvgRpcRow>,
  history: BossDetail[] = []
): Record<string, BossStatDetail> {
  const result: Record<string, BossStatDetail> = {}
  for (const [key, stats] of Object.entries(original)) {
    result[key] = { ...stats, vsGuildAvg: VS_GUILD_NA }
    // Both reports use the full name, rarity and set as the key.
    const reference = guildAverages.get(key)?.avg_damage
    if (!reference) continue

    // The home average may include a different set of finishing hits.
    // A single finish is recoverable from the totals, even before history loads.
    const finishDamage = stats.totalDamageWithSweeps - stats.damage
    const finishes =
      stats.sweeps === 1
        ? [finishDamage]
        : stats.sweeps > 1
          ? history.find((row) => row.bossName === key)?.sweepDamages
          : []
    if (
      finishes?.length !== stats.sweeps ||
      finishes.reduce((sum, value) => sum + value, 0) !== finishDamage
    )
      continue

    const hits = positiveHitCount(stats)
    const { adjustedCount, adjustedDamage } = applyQualifyingSweepException(
      stats.damage,
      hits,
      finishes,
      reference,
      hits > 0 ? stats.damage / hits : 0
    )
    if (!adjustedCount) continue

    const avgDamage = adjustedDamage / adjustedCount
    result[key] = {
      ...stats,
      avgDamage,
      qualifyingSweepsGuild: adjustedCount - hits,
      vsGuildAvg: (avgDamage / reference - 1) * 100
    }
  }
  return result
}

export function weightedGuildDelta({
  bossStats,
  primeStats
}: Pick<PlayerStats, 'bossStats' | 'primeStats'>): number {
  let weightedSum = 0
  let totalTokens = 0
  for (const target of [
    ...Object.values(bossStats ?? {}),
    ...Object.values(primeStats ?? {})
  ]) {
    const count = positiveHitCount(target) + (target.qualifyingSweepsGuild ?? 0)
    if (
      target.vsGuildAvg === VS_GUILD_NA ||
      !Number.isFinite(target.vsGuildAvg) ||
      !count
    )
      continue
    weightedSum += target.vsGuildAvg * count
    totalTokens += count
  }
  return totalTokens ? weightedSum / totalTokens : VS_GUILD_NA
}

export function useGuildComparisonOverlay(options: {
  playerStats: PlayerStats
  playerGuildCode: string
  userGuildCode: string
  userGuildName: string
  playerGuildName: string
  season: string
}): GuildComparisonOverlay {
  const {
    playerStats,
    playerGuildCode,
    userGuildCode,
    userGuildName,
    playerGuildName,
    season
  } = options

  const [isCompareToUserGuild, setCompareToUserGuild] = useState(false)

  const canCompare =
    !!userGuildCode &&
    !!playerGuildCode &&
    userGuildCode.toLowerCase() !== playerGuildCode.toLowerCase()

  const comparing = canCompare && isCompareToUserGuild
  const query = useGuildBossAverages(userGuildCode, season, {
    enabled: comparing
  })
  const userGuildAverages = comparing && !query.isError ? query.data : undefined
  const effectiveStats = useMemo(() => {
    if (!userGuildAverages) return playerStats
    const history = playerStats.historicalPerformance?.[season]?.bossDetails
    // The batch benchmark is per name, rarity and set. A key shared by
    // distinct boss and prime encounters cannot distinguish them.
    const shared = Object.keys(playerStats.primeStats ?? {}).filter(
      (key) =>
        (playerStats.bossStats?.[key]?.encounterId ?? 0) === 0 &&
        playerStats.bossStats?.[key]
    )
    const benchmarks = new Map(userGuildAverages)
    for (const key of shared) benchmarks.delete(key)
    const bossStats = overlayBossStats(
      playerStats.bossStats ?? {},
      benchmarks,
      history
    )
    const primeStats = overlayBossStats(
      playerStats.primeStats ?? {},
      benchmarks,
      history
    )
    return {
      ...playerStats,
      bossStats,
      primeStats,
      vsGuildAvg: weightedGuildDelta({ bossStats, primeStats })
    }
  }, [playerStats, season, userGuildAverages])

  const comparisonGuildLabel = userGuildAverages
    ? userGuildName ||
      formatGuildDisplayLabel(null, userGuildCode || 'Your Guild')
    : playerGuildName ||
      formatGuildDisplayLabel(null, playerGuildCode || 'Guild')

  return {
    isCompareToUserGuild: comparing,
    setCompareToUserGuild,
    canCompare,
    showingUserGuild: Boolean(userGuildAverages),
    isLoadingUserGuildAverages:
      comparing && !userGuildAverages && query.isFetching,
    comparisonFailed: comparing && query.isError && !query.isFetching,
    retryComparison: () => {
      void query.refetch()
    },
    effectiveStats,
    comparisonGuildLabel
  }
}
