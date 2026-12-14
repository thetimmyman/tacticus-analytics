import type {
  PlayerStats,
  HistoricalPerformanceEntry,
  BossStatDetail
} from './types'

type Placements = {
  guild_rank?: number | null
  cluster_rank?: number | null
  total_players_in_guild?: number | null
  total_players_in_cluster?: number | null
}

export function matchingGuild(
  entry: HistoricalPerformanceEntry | undefined,
  code?: string
) {
  return !entry?.guild || entry.guild === code ? entry : undefined
}

/** A historical season and a selected guild can refer to different rosters. */
export function playerPlacements(
  entry: HistoricalPerformanceEntry | undefined,
  guildCode: string,
  result: Placements | null
) {
  const local = matchingGuild(entry, guildCode)
  const group =
    result?.guild_rank && result.guild_rank > 0
      ? {
          guildRank: result.guild_rank,
          totalPlayersInGuild: result.total_players_in_guild ?? 0
        }
      : local
  const cluster =
    result?.cluster_rank && result.cluster_rank > 0
      ? {
          clusterRank: result.cluster_rank,
          totalPlayersInCluster: result.total_players_in_cluster ?? 0
        }
      : local
  const summary = {
    guildRanking: group?.guildRank ?? 0,
    totalPlayersInGuild: group?.totalPlayersInGuild ?? 0,
    clusterRanking: cluster?.clusterRank ?? 0,
    totalPlayersInCluster: cluster?.totalPlayersInCluster ?? 0
  }

  return {
    summary,
    season: entry && {
      ...entry,
      ...(local && summary.guildRanking
        ? {
            guildRank: summary.guildRanking,
            totalPlayersInGuild: summary.totalPlayersInGuild
          }
        : {}),
      ...(local && summary.clusterRanking
        ? {
            clusterRank: summary.clusterRanking,
            totalPlayersInCluster: summary.totalPlayersInCluster
          }
        : {})
    }
  }
}

export function clusterSeasonReport(
  report: PlayerStats,
  season: string
): PlayerStats {
  const record = report.historicalPerformance?.[season]
  if (!record?.spansGuilds) return report
  // Only target ranks pool the player’s hits across guilds. The season
  // percentage and placement belong to the guild selected in this report.
  const update = (source: Record<string, BossStatDetail>) => {
    const targets = { ...source }
    for (const row of record.bossDetails ?? []) {
      const target = targets[row.bossName]
      if (target && row.hasClusterComparison) {
        targets[row.bossName] = { ...target, vsClusterAvg: row.vsCluster }
      }
    }
    return targets
  }
  return {
    ...report,
    bossStats: update(report.bossStats),
    primeStats: update(report.primeStats)
  }
}
