import { toNullableNumber } from '@/app/lib/utils/battle-log-performance'

export interface ClusterPlacement {
  cluster_rank?: number | null
  total_players_in_cluster?: number | null
  vs_cluster_pct?: number | string | null
}

// The rank and score come from one calculation. Cached target averages can
// lag new attacks. The RPC also returns a placeholder zero for unranked rows.
export function readClusterPlacement(row?: ClusterPlacement | null) {
  if (!row?.cluster_rank || row.cluster_rank < 1) return undefined
  const score = toNullableNumber(row.vs_cluster_pct)
  return {
    clusterRank: row.cluster_rank,
    totalPlayersInCluster: row.total_players_in_cluster ?? 0,
    ...(score == null ? {} : { vsCluster: score, hasClusterComparison: true })
  }
}

/** Marker already understood by the player comparison chart and table. */
export const VS_GUILD_NA = -9999

export interface GuildObservation {
  vsGuild?: number
  hasGuildComparison?: boolean
}

/** Missing targets can still hold raw hits for a different comparison. */
export function observedGuildScores(targets?: GuildObservation[]): number[] {
  return (targets ?? []).flatMap(({ vsGuild, hasGuildComparison }) =>
    hasGuildComparison !== false &&
    typeof vsGuild === 'number' &&
    Number.isFinite(vsGuild)
      ? [vsGuild]
      : []
  )
}

/** The RPC retains numeric defaults for compatibility, including when no hit qualifies. */
export function displayScores(row: {
  vsGuildAvg: number
  vsClusterAvg: number
  hasGuildComparison?: boolean
  hasClusterComparison?: boolean
}) {
  return {
    vsGuildAvg: row.hasGuildComparison === false ? VS_GUILD_NA : row.vsGuildAvg,
    vsClusterAvg:
      row.hasClusterComparison === false ? VS_GUILD_NA : row.vsClusterAvg
  }
}
