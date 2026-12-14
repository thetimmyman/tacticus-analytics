import {
  generateTrendlineData,
  seasonNumberX
} from '@/app/lib/utils/trend-analysis'
import type { PlayerStats } from './types'

export interface SeasonResult {
  season: string
  vsGuild: number | null
  vsCluster: number | null
  clusterRank?: number
  clusterTotal?: number
  guildRank?: number
  guildTotal?: number
  /** Historical response uses totalDamage for the average per token. */
  totalDamage: number | null
  tokens: number
  reliability: number | null
}

type PlayerHistory = Pick<
  PlayerStats,
  | 'historicalPerformance'
  | 'historicalTokens'
  | 'historicalTotalDamage'
  | 'historicalReliability'
>

export function recordedSeasons(stats: PlayerHistory): SeasonResult[] {
  // Aggregation fills all ten slots, even before a player joined.
  return Object.entries(stats.historicalPerformance ?? {})
    .filter(
      ([key]) =>
        Number(key) > 0 &&
        Number.isInteger(Number(key)) &&
        (stats.historicalTokens?.[key] ?? 0) > 0
    )
    .sort(([a], [b]) => Number(b) - Number(a))
    .map(([key, entry]) => ({
      season: 'S' + key,
      vsGuild: entry.hasGuildComparison === false ? null : entry.vsGuild,
      vsCluster: entry.hasClusterComparison === false ? null : entry.vsCluster,
      clusterRank: entry.clusterRank,
      clusterTotal: entry.totalPlayersInCluster,
      guildRank: entry.guildRank,
      guildTotal: entry.totalPlayersInGuild,
      tokens: stats.historicalTokens[key] ?? 0,
      totalDamage: stats.historicalTotalDamage?.[key] ?? null,
      reliability: stats.historicalReliability?.[key] ?? null
    }))
}

export function averagePerToken(row: SeasonResult) {
  return row.tokens > 0 && Number.isFinite(row.totalDamage)
    ? row.totalDamage
    : null
}

// Chart x is a numeric season. A single empty point breaks all observed
// lines across a gap without allocating rows for each skipped season.
export function seasonTimeline<T extends { season: string }>(
  chronological: T[]
) {
  const entries: Array<{ season: string; period: number; row: T | undefined }> =
    []
  for (const [index, row] of chronological.entries()) {
    const period = seasonNumberX(row) ?? index
    const prev = entries.at(-1)
    if (prev && period > prev.period + 1)
      entries.push({
        season: 'S' + (prev.period + 1),
        period: prev.period + 1,
        row: undefined
      })
    entries.push({ season: 'S' + period, period, row })
  }
  return entries
}

export function seasonChartData(seasons: SeasonResult[]) {
  const history = [...seasons].reverse()
  const guild = generateTrendlineData(history, (r) => r.vsGuild, seasonNumberX)
  const cluster = generateTrendlineData(
    history,
    (r) => r.vsCluster,
    seasonNumberX
  )
  const reliability = generateTrendlineData(
    history,
    (r) => r.reliability,
    seasonNumberX
  )
  const damage = generateTrendlineData(history, averagePerToken, seasonNumberX)
  const timeline = seasonTimeline(history)
  const start = timeline[0]?.period ?? 0
  const points = timeline.map(({ season, period, row }) => {
    const fitted = (trend: typeof guild) =>
      trend ? trend.startY + trend.slope * (period - start) : null
    return {
      season,
      period,
      tokens: row?.tokens ?? null,
      vsGuild: row?.vsGuild ?? null,
      vsCluster: row?.vsCluster ?? null,
      reliability: row?.reliability ?? null,
      avgDamagePerToken: row ? averagePerToken(row) : null,
      vsGuildTrend: fitted(guild),
      vsClusterTrend: fitted(cluster),
      reliabilityTrend: fitted(reliability),
      damageTrend: fitted(damage)
    }
  })
  return { points, guild, cluster, damage, reliability }
}
