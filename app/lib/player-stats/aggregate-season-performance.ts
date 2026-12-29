import type { HistoricalPerformanceEntry } from './types'
import {
  indexHistory,
  type Attempts,
  type Sample,
  type AggregationInput
} from './history-index.ts'
import { applyQualifyingSweepException } from '../calculations/utils/sweep-helpers.ts'

export type { AggregationInput } from './history-index.ts'

export interface AggregationResult {
  performanceData: Record<string, HistoricalPerformanceEntry>
  historicalTokens: Record<string, number>
  historicalTotalDamage: Record<string, number>
  seasonsWithPlayerData: Set<string>
}

function compareAttempts(scope: 'guild' | 'cluster', attempts?: Attempts) {
  if (!attempts) return { adjustedCount: 0, adjustedDamage: 0 }
  const { totalDamage, battleCount, finishes, adjusted } = attempts
  const reference = attempts[scope]
  if (adjusted) {
    const i = scope === 'cluster' ? 0 : 2
    return { adjustedDamage: adjusted[i]!, adjustedCount: adjusted[i + 1]! }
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

// Season standings use the largest qualifying guild sample. Per-target
// standings pool attempts across guilds, and token totals include every attempt.
function rankedSample(attempts: Map<string, Attempts>, guild: string) {
  let hits = 0
  let weighted = 0
  for (const values of attempts.values()) {
    const average = values.cluster
    if (!average || average <= 0) continue
    const { adjustedCount, adjustedDamage } = compareAttempts('cluster', values)
    if (adjustedCount) {
      hits += adjustedCount
      weighted += (adjustedDamage / adjustedCount / average - 1) * adjustedCount
    }
  }
  return { guild, attempts, hits, score: hits ? (weighted * 100) / hits : 0 }
}

function seasonSample(candidates: Map<string, Sample>) {
  return [...candidates]
    .map(([guild, { targets, count, ranking }]) => ({
      ...(ranking
        ? { ...ranking, guild, attempts: targets }
        : rankedSample(targets, guild)),
      count
    }))
    .sort((a, b) => {
      if (a.hits !== b.hits) return b.hits - a.hits
      // With no cluster scores, retain the most played guild.
      if (!a.hits) return b.count - a.count
      if (a.score !== b.score) return b.score - a.score
      return a.guild < b.guild ? -1 : a.guild > b.guild ? 1 : 0
    })[0]!
}

export function aggregateSeasonPerformance(
  input: AggregationInput,
  index = indexHistory(input)
): AggregationResult {
  const { seasons, guildCode, resolvedPlayerId } = input
  const { samples, tokens, guilds, seasonsWithPlayerData } = index
  const performanceData: Record<string, HistoricalPerformanceEntry> = {}
  const historicalTokens: Record<string, number> = {}
  const historicalTotalDamage: Record<string, number> = {}

  seasons.forEach((seasonKey) => {
    const total = tokens.get(seasonKey)
    historicalTokens[seasonKey] = total?.count ?? 0
    historicalTotalDamage[seasonKey] = total ? total.damage / total.count : 0
    const sample = samples.get(seasonKey)
    if (!sample) {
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

    const allAttempts = sample.all
    const primary = seasonSample(sample.candidates)
    const seasonGuild = primary.guild
    const reference = guilds.get(seasonGuild)
    let totalGuildWeight = 0
    let weightedGuildSum = 0
    const bossDetails: HistoricalPerformanceEntry['bossDetails'] = []

    allAttempts.forEach((playerTotals, bossKey) => {
      const sweepDamages = playerTotals.finishes
      const own = primary.attempts.get(bossKey)
      const guildAvg = own?.guild ?? 0
      const clusterAvg = playerTotals.cluster
      const guildAdj = compareAttempts('guild', own)
      const clusterAdj = compareAttempts('cluster', playerTotals)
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

      if (guildAvg > 0 && guildEffectiveCount > 0) {
        vsGuild = (playerAvgForGuild / guildAvg - 1) * 100
        weightedGuildSum += vsGuild * guildEffectiveCount
        totalGuildWeight += guildEffectiveCount
      }
      if (clusterAvg > 0 && clusterEffectiveCount > 0) {
        vsCluster = (playerAvgForCluster / clusterAvg - 1) * 100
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

    performanceData[seasonKey] = {
      vsGuild: seasonVsGuildAvg,
      vsCluster: primary.score,
      hasGuildComparison: totalGuildWeight > 0,
      hasClusterComparison: primary.hits > 0,
      bossDetails,
      spansGuilds: primary.attempts !== allAttempts,
      guild: seasonGuild
    }

    if (resolvedPlayerId && reference) {
      const seasonScores = reference.scores.get(seasonKey) ?? []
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
