import {
  compareLineups,
  type PlayerLineup,
  type AtlasBenchmark
} from '@/app/lib/meta/performance-comparison'
import type { BossRecommendation } from '@/app/(dashboard)/meta-atlas/types'

export async function benchmarkExample(
  scene: string,
  url: URL,
  attempt: number,
  bosses: {
    boss_type: string
    boss_name: string
    recommendations: BossRecommendation[]
  }[]
) {
  const player_name = url.searchParams.get('player_name') ?? ''
  const season = url.searchParams.get('season') ?? '112'
  const guild_code = url.searchParams.get('guild_code')
  if (scene === 'retry-benchmarks' && attempt === 1)
    return Response.json({ error: 'Unavailable' }, { status: 503 })
  if (scene === 'restricted-benchmarks' && attempt === 1)
    return Response.json({ error: 'No access' }, { status: 403 })
  if (scene === 'slow-benchmarks' && attempt === 1)
    await new Promise((resolve) => setTimeout(resolve, 2050))
  const teams: PlayerLineup[] = []
  const references: AtlasBenchmark[] = []
  const records = bosses.flatMap((b) =>
    b.recommendations
      .filter((r) => r.evidence.runs > 20)
      .map((r) => ({
        ...r,
        attack_count: r.evidence.runs,
        damage_avg: r.evidence.recorded.mean ?? 0,
        damage_p75: (r.evidence.recorded.mean ?? 0) * 1.2,
        damage_p90: r.evidence.recorded.p90,
        boss_name: r.sub_boss_name || b.boss_name,
        boss_type: b.boss_type
      }))
  )
  const ratios =
    player_name === 'Even'
      ? [1, 1.042]
      : player_name === 'Zero'
        ? [0]
        : [0.762, 0.931, 1.278, 1.004, 0.865, 0.9]
  if (player_name !== 'Missing')
    for (const [index, ratio] of ratios.entries()) {
      const [row] = records.splice(
        ([0, 18, 41, 74, 16, 20][index] ?? 0) % records.length,
        1
      )
      if (!row) continue
      const fight = {
        team_hash: row.team_hash,
        boss_type: row.boss_type,
        rarity: row.rarity_set?.startsWith('M') ? 'Mythic' : 'Legendary',
        set_num: Number(row.rarity_set?.slice(1)),
        encounter_index: row.encounter_index
      }
      teams.push({
        ...fight,
        boss_name: row.boss_name,
        meta_team: row.meta_team,
        team_composition: row.team_composition,
        rarity_set: row.rarity_set,
        avg_damage: row.damage_avg * ratio,
        attack_count: player_name === 'Small' ? 2 : index + 4
      })
      references.push({
        ...fight,
        season,
        damage_avg: row.damage_avg,
        damage_p75: index === 1 ? null : row.damage_p75,
        damage_p90: index === 1 ? null : row.damage_p90,
        attack_count: row.attack_count
      })
    }
  if (teams[0] && player_name === 'Example Vanguard')
    teams.push(
      { ...teams[0], team_hash: 'limited', attack_count: 1 },
      { ...teams[0], team_hash: 'unmatched' }
    )
  return Response.json({
    player_name,
    season,
    guild_code,
    ...compareLineups(teams, player_name === 'Unmatched' ? [] : references, {
      season,
      minAttacks: 3,
      minGapPct: 10,
      limit: 10
    })
  })
}
