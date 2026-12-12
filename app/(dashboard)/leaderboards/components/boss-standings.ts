import type { ClusterBossMatrices } from '@/app/lib/data/cluster-boss-matrix'

export type BossMetric = 'damage' | 'tokens'
export interface BossStanding {
  guild: string
  value: number | null
  rank: number | null
  live: boolean
}

export function bossStandings(
  matrices: ClusterBossMatrices,
  key: string,
  metric: BossMetric
): BossStanding[] {
  const rows = matrices.guilds.map((guild) => {
    const value = matrices[metric][guild]?.[key]?.value ?? null
    const live =
      value !== null &&
      metric === 'tokens' &&
      !!matrices.tokens[guild]?.[key]?.live
    return { guild, value, live }
  })
  const ordered = rows.sort((a, b) => {
    if (a.value === null || b.value === null)
      return Number(a.value === null) - Number(b.value === null)
    if (a.live !== b.live) return Number(a.live) - Number(b.live)
    if (a.live) return a.guild.localeCompare(b.guild)
    return metric === 'tokens' ? a.value - b.value : b.value - a.value
  })
  let place = 0
  return ordered.map((row, index) => {
    if (row.value == null || row.live) return { ...row, rank: null }
    if (row.value !== ordered[index - 1]?.value) place = index + 1
    return { ...row, rank: place }
  })
}
