import type {
  HistoricalDataRow,
  HistoricalPerformanceEntry,
  GuildHistoryRows
} from './types'
import { isSweepBattle, type PartialBattleRow } from './utils'
import { applyQualifyingSweepException } from '@/app/lib/calculations/utils/sweep-helpers'

export interface AggregationInput extends GuildHistoryRows {
  seasons: string[]
  playerData: HistoricalDataRow[]
  playerTokenData: HistoricalDataRow[]
  transferHistory: GuildHistoryRows[]
  clusterAvgData: Array<{
    Season: string
    boss_name: string
    rarity: string
    set: number
    cluster_avg: number
  }>
  resolvedPlayerId: string | null
}

export interface AggregationResult {
  performanceData: Record<string, HistoricalPerformanceEntry>
  historicalTokens: Record<string, number>
  historicalTotalDamage: Record<string, number>
  seasonsWithPlayerData: Set<string>
}

const bossKeyForAverages = (row: HistoricalDataRow) =>
  `${row.Name}_${row.rarity || ''}_${row.set ?? 0}`

type Attempts = { totalDamage: number; battleCount: number; finishes: number[] }

function attemptsByBoss(rows: HistoricalDataRow[], guild?: string) {
  const targets = new Map<string, Attempts>()
  for (const row of rows) {
    if (guild && String(row.Guild ?? '').trim() !== guild) continue
    const boss = bossKeyForAverages(row)
    const attempts: Attempts = targets.get(boss) ?? {
      totalDamage: 0,
      battleCount: 0,
      finishes: []
    }
    if (isSweepBattle(row as PartialBattleRow)) {
      attempts.finishes.push(row.damageDealt ?? 0)
    } else {
      attempts.totalDamage += row.damageDealt ?? 0
      attempts.battleCount += 1
    }
    targets.set(boss, attempts)
  }
  return targets
}

function compareAttempts(reference: number, attempts?: Attempts) {
  const { totalDamage, battleCount, finishes } = attempts ?? {
    totalDamage: 0,
    battleCount: 0,
    finishes: []
  }
  const threshold = battleCount ? totalDamage / battleCount : 0
  return applyQualifyingSweepException(
    totalDamage,
    battleCount,
    finishes,
    reference,
    threshold
  )
}

export function aggregateSeasonPerformance(
  input: AggregationInput
): AggregationResult {
  const {
    seasons,
    playerData,
    playerTokenData,
    transferHistory,
    clusterAvgData,
    guildCode,
    resolvedPlayerId
  } = input

  const performanceData: Record<string, HistoricalPerformanceEntry> = {}
  const historicalTokens: Record<string, number> = {}
  const historicalTotalDamage: Record<string, number> = {}

  const seasonsWithPlayerData = new Set<string>()
  playerData.forEach((row) => {
    if (row.Season) seasonsWithPlayerData.add(row.Season)
  })
  playerTokenData.forEach((row) => {
    if (row.Season) seasonsWithPlayerData.add(row.Season)
  })

  seasons.forEach((seasonKey) => {
    // A failed attack still contributes to the cost per season.
    const seasonPlayerTokens = playerTokenData.filter(
      (row) => row.Season === seasonKey
    )
    const totalTokensAll = seasonPlayerTokens.length
    historicalTokens[seasonKey] = totalTokensAll
    const totalSeasonDamageAll = seasonPlayerTokens.reduce(
      (sum: number, row) => sum + (row.damageDealt || 0),
      0
    )
    historicalTotalDamage[seasonKey] =
      totalTokensAll > 0 ? totalSeasonDamageAll / totalTokensAll : 0

    const seasonPlayerAll = playerData.filter((row) => row.Season === seasonKey)
    if (seasonPlayerAll.length === 0) {
      if (!performanceData[seasonKey]) {
        performanceData[seasonKey] = {
          vsGuild: 0,
          vsCluster: 0,
          hasGuildComparison: false,
          hasClusterComparison: false,
          bossDetails: [],
          guild: guildCode
        }
      }
      return
    }

    // A player may have transferred: use the season's majority guild.
    const seasonGuildCounts = new Map<string, number>()
    seasonPlayerAll.forEach((row) => {
      const guildValue = row.Guild ? String(row.Guild).trim() : ''
      if (!guildValue) return
      seasonGuildCounts.set(
        guildValue,
        (seasonGuildCounts.get(guildValue) ?? 0) + 1
      )
    })
    const seasonGuild =
      [...seasonGuildCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ||
      guildCode

    const reference =
      seasonGuild === guildCode
        ? input
        : transferHistory.find((entry) => entry.guildCode === seasonGuild)
    const guildBossAverages = new Map<
      string,
      { totalDamage: number; battleCount: number; avgDamage: number }
    >()
    reference?.guildAvgRpcData
      .filter((row) => row.season === seasonKey)
      .forEach((row) => {
        guildBossAverages.set(row.boss_key, {
          totalDamage: row.total_damage,
          battleCount: row.battle_count,
          avgDamage: row.avg_damage
        })
      })

    const clusterBossAverages = new Map<string, { avgDamage: number }>()
    const seasonClusterAvgs = clusterAvgData.filter(
      (row) => row.Season === seasonKey
    )
    seasonClusterAvgs.forEach((row) => {
      const clusterKey = `${row.boss_name}_${row.rarity}_${row.set ?? 0}`
      clusterBossAverages.set(clusterKey, { avgDamage: row.cluster_avg || 0 })
    })

    // The two leaderboards use different samples when a player moves midseason.
    // Keep the complete attack history for cluster and custom comparisons.
    const spansGuilds = seasonGuildCounts.size > 1
    const allAttempts = attemptsByBoss(seasonPlayerAll)
    const rankedAttempts = spansGuilds
      ? attemptsByBoss(seasonPlayerAll, seasonGuild)
      : allAttempts

    let totalGuildWeight = 0
    let totalClusterWeight = 0
    let weightedGuildSum = 0
    let weightedClusterSum = 0
    const bossDetails: HistoricalPerformanceEntry['bossDetails'] = []

    allAttempts.forEach((playerTotals, bossKey) => {
      const sweepDamages = playerTotals.finishes
      const guildAvg = guildBossAverages.get(bossKey)
      const clusterAvg = clusterBossAverages.get(bossKey)
      const guildAdj = compareAttempts(
        guildAvg?.avgDamage ?? 0,
        rankedAttempts.get(bossKey)
      )
      const clusterAdj = compareAttempts(
        clusterAvg?.avgDamage ?? 0,
        playerTotals
      )
      const guildEffectiveCount = guildAdj.adjustedCount
      const clusterEffectiveCount = clusterAdj.adjustedCount

      const playerAvgForGuild =
        guildEffectiveCount > 0
          ? guildAdj.adjustedDamage / guildEffectiveCount
          : 0
      const playerAvgForCluster =
        clusterEffectiveCount > 0
          ? clusterAdj.adjustedDamage / clusterEffectiveCount
          : 0

      let vsGuild: number | null = null
      let vsCluster: number | null = null

      if (guildAvg && guildAvg.avgDamage > 0 && guildEffectiveCount > 0) {
        vsGuild = (playerAvgForGuild / guildAvg.avgDamage - 1) * 100
        weightedGuildSum += vsGuild * guildEffectiveCount
        totalGuildWeight += guildEffectiveCount
      }
      if (clusterAvg && clusterAvg.avgDamage > 0 && clusterEffectiveCount > 0) {
        vsCluster = (playerAvgForCluster / clusterAvg.avgDamage - 1) * 100
        weightedClusterSum += vsCluster * clusterEffectiveCount
        totalClusterWeight += clusterEffectiveCount
      }

      bossDetails.push({
        bossName: bossKey.replace(/_{2,}/g, '_'),
        vsGuild: vsGuild ?? 0,
        vsCluster: vsCluster ?? 0,
        hasGuildComparison: vsGuild !== null,
        hasClusterComparison: vsCluster !== null,
        battles: guildEffectiveCount || playerTotals.battleCount,
        playerAvgDamage: playerAvgForGuild,
        nonSweepDamage: playerTotals.totalDamage,
        nonSweepBattleCount: playerTotals.battleCount,
        sweepDamages: sweepDamages.length > 0 ? [...sweepDamages] : undefined
      })
    })

    const seasonVsGuildAvg =
      totalGuildWeight > 0 ? weightedGuildSum / totalGuildWeight : 0
    const seasonVsClusterAvg =
      totalClusterWeight > 0 ? weightedClusterSum / totalClusterWeight : 0

    performanceData[seasonKey] = {
      vsGuild: seasonVsGuildAvg,
      vsCluster: seasonVsClusterAvg,
      hasGuildComparison: totalGuildWeight > 0,
      hasClusterComparison: totalClusterWeight > 0,
      bossDetails,
      spansGuilds,
      guild: seasonGuild
    }

    if (resolvedPlayerId && reference) {
      const seasonScores = reference.guildPlayerScoresData.filter(
        (row) => row.season === seasonKey
      )
      if (seasonScores.length > 0) {
        const own = seasonScores.find(
          (entry) => entry.user_id === resolvedPlayerId
        )
        performanceData[seasonKey] = {
          ...performanceData[seasonKey],
          guildRank: own
            ? seasonScores.filter(
                (score) => score.weighted_vs_guild > own.weighted_vs_guild
              ).length + 1
            : undefined,
          totalPlayersInGuild: seasonScores.length
        }
      }
    }
  })

  return {
    performanceData,
    historicalTokens,
    historicalTotalDamage,
    seasonsWithPlayerData
  }
}
