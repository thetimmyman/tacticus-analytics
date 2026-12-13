/** Marker already understood by the player comparison chart and table. */
export const VS_GUILD_NA = -9999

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
