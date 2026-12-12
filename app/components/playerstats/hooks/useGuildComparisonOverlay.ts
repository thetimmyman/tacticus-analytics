import { useState, useMemo } from 'react'
import type {
  PlayerStats,
  BossStatDetail
} from '@/app/components/playerstats/types'
import {
  useGuildBossAverages,
  guildEncounterKey,
  type GuildBossAveragesMap
} from './useGuildBossAverages'
import { formatGuildDisplayLabel } from '@/app/lib/format/guild'

/** The guild has not fought this boss. */
export const VS_GUILD_NA = -9999

export interface GuildComparisonOverlay {
  isCompareToUserGuild: boolean
  setCompareToUserGuild: (value: boolean) => void
  canCompare: boolean
  isLoadingUserGuildAverages: boolean
  comparisonFailed: boolean
  retryComparison: () => void
  effectiveStats: PlayerStats
  comparisonGuildLabel: string
}

function overlayBossStats(
  original: Record<string, BossStatDetail>,
  guildAverages?: GuildBossAveragesMap
): Record<string, BossStatDetail> {
  const result: Record<string, BossStatDetail> = {}
  for (const [key, stats] of Object.entries(original)) {
    const avg = guildAverages?.get(
      guildEncounterKey(key, stats.encounterId ?? 0)
    )?.avg_damage
    // Rank describes membership. There is no rank in another guild.
    result[key] = {
      ...stats,
      guildRank: undefined,
      totalPlayersOnBossGuild: undefined,
      vsGuildAvg:
        avg && avg > 0 && stats.avgDamage > 0
          ? (stats.avgDamage / avg - 1) * 100
          : VS_GUILD_NA
    }
  }
  return result
}

function computeWeightedOverall(
  bossStats: Record<string, BossStatDetail>,
  primeStats: Record<string, BossStatDetail>
): number {
  let weightedSum = 0
  let totalTokens = 0

  for (const stats of [
    ...Object.values(bossStats),
    ...Object.values(primeStats)
  ]) {
    if (stats.vsGuildAvg === VS_GUILD_NA || !stats.tokens) continue
    weightedSum += stats.vsGuildAvg * stats.tokens
    totalTokens += stats.tokens
  }

  return totalTokens > 0 ? weightedSum / totalTokens : VS_GUILD_NA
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

  const {
    data: userGuildAverages,
    isLoading: isLoadingUserGuildAverages,
    isError,
    refetch
  } = useGuildBossAverages(userGuildCode, season, {
    enabled: canCompare && isCompareToUserGuild
  })

  const effectiveStats = useMemo(() => {
    if (!canCompare || !isCompareToUserGuild) {
      return playerStats
    }

    const overlaidBoss = overlayBossStats(
      playerStats.bossStats ?? {},
      userGuildAverages
    )
    const overlaidPrime = overlayBossStats(
      playerStats.primeStats ?? {},
      userGuildAverages
    )
    const overallVsGuild = computeWeightedOverall(overlaidBoss, overlaidPrime)

    return {
      ...playerStats,
      guildRanking: undefined,
      totalPlayersInGuild: undefined,
      vsGuildAvg: overallVsGuild,
      bossStats: overlaidBoss,
      primeStats: overlaidPrime
    }
  }, [canCompare, isCompareToUserGuild, playerStats, userGuildAverages])

  const comparisonGuildLabel = useMemo(() => {
    if (canCompare && isCompareToUserGuild) {
      return (
        userGuildName ||
        formatGuildDisplayLabel(null, userGuildCode || 'Your Guild')
      )
    }
    return (
      playerGuildName ||
      formatGuildDisplayLabel(null, playerGuildCode || 'Guild')
    )
  }, [
    canCompare,
    isCompareToUserGuild,
    userGuildName,
    userGuildCode,
    playerGuildName,
    playerGuildCode
  ])

  return {
    isCompareToUserGuild: canCompare && isCompareToUserGuild,
    comparisonFailed: canCompare && isCompareToUserGuild && isError,
    retryComparison: () => {
      void refetch()
    },
    setCompareToUserGuild,
    canCompare,
    isLoadingUserGuildAverages:
      canCompare && isCompareToUserGuild && isLoadingUserGuildAverages,
    effectiveStats,
    comparisonGuildLabel
  }
}
