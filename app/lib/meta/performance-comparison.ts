type Fight = {
  team_hash: string
  boss_type: string
  rarity: string
  set_num: number | null
  encounter_index: number | null
}

export type PlayerLineup = Fight & {
  boss_name: string
  team_composition: string
  meta_team: string | null
  rarity_set: string | null
  attack_count: number
  avg_damage: number
}

export type AtlasBenchmark = Fight & {
  season: string
  attack_count: number | null
  damage_avg: number | null
  damage_p75: number | null
  damage_p90: number | null
}
export const MIN_LINEUP_ATTACKS = 3
export const MIN_BENCHMARK_ATTACKS = 20
export const MIN_SHORTFALL = 10

// Match the atlas key within a single season. The aggregate maps a missing
// encounter index to the main boss. Stage numbers remain distinct.
export function playerLineupKey(row: Fight) {
  return JSON.stringify([
    row.team_hash,
    row.boss_type,
    row.rarity,
    row.set_num,
    row.encounter_index ?? 0
  ])
}

// The player history source can return separate batches when unit details
// change. Count all returned attacks with the same composition in this fight.
export function groupPlayerLineups(rows: PlayerLineup[]) {
  const grouped = new Map<string, PlayerLineup>()
  for (const row of rows) {
    if (
      !Number.isFinite(row.avg_damage) ||
      row.avg_damage < 0 ||
      !(row.attack_count > 0)
    )
      continue
    const key = playerLineupKey(row)
    const previous = grouped.get(key)
    if (!previous) {
      grouped.set(key, { ...row, encounter_index: row.encounter_index ?? 0 })
      continue
    }
    const total = previous.attack_count + row.attack_count
    previous.avg_damage =
      (previous.avg_damage * previous.attack_count +
        row.avg_damage * row.attack_count) /
      total
    previous.attack_count = total
  }
  return [...grouped.values()]
}

function getTier(percentile: number) {
  if (percentile >= 95) return 'elite'
  if (percentile >= 90) return 'excellent'
  if (percentile >= 75) return 'above_average'
  if (percentile >= 50) return 'average'
  if (percentile >= 25) return 'below_average'
  return 'needs_improvement'
}
export type PerformanceTier = ReturnType<typeof getTier>

// Retain the existing estimate only where all three anchors can be
// interpolated. The mean is a proxy for the midpoint, not a measured median.
function estimatedRank(
  value: number,
  mean: number,
  p75: number | null,
  p90: number | null
) {
  if (p75 == null || p90 == null || !(mean < p75 && p75 < p90)) return null
  if (value >= p90)
    return Math.round(Math.min(99, 90 + ((value - p90) / (p90 * 0.2)) * 9))
  if (value >= p75) return Math.round(75 + ((value - p75) / (p90 - p75)) * 15)
  if (value >= mean)
    return Math.round(50 + ((value - mean) / (p75 - mean)) * 25)
  return Math.round(Math.max(1, (value / mean) * 50))
}

type Options = {
  season: string
  minAttacks: number
  minGapPct: number
  limit: number
}

function roundDamage(value: number | null) {
  return value == null ? null : Math.round(value)
}

export type TeamPerformance = Omit<PlayerLineup, 'avg_damage'> & {
  player_avg_damage: number
  meta_avg_damage: number
  meta_attack_count: number
  meta_p75_damage: number | null
  meta_p90_damage: number | null
  percentile: number | null
  tier: PerformanceTier | null
  vs_average_pct: number
  is_gap: boolean
  gap_percentage: number
  improvement_potential: number
}

export function compareLineups(
  teams: PlayerLineup[],
  benchmarks: AtlasBenchmark[],
  options: Options
) {
  const byFight = new Map(
    benchmarks
      .filter((row) => row.season === options.season)
      .map((row) => [playerLineupKey(row), row])
  )
  const all_teams: TeamPerformance[] = []
  const tier_distribution: Record<PerformanceTier, number> = {
    elite: 0,
    excellent: 0,
    above_average: 0,
    average: 0,
    below_average: 0,
    needs_improvement: 0
  }
  let teams_skipped_low_attacks = 0
  let teams_no_meta_match = 0
  let teams_estimated = 0
  let totalRanks = 0
  for (const row of teams) {
    if (row.attack_count < options.minAttacks) {
      teams_skipped_low_attacks++
      continue
    }
    const reference = byFight.get(playerLineupKey(row))
    if (
      !reference ||
      reference.attack_count == null ||
      reference.attack_count < MIN_BENCHMARK_ATTACKS ||
      reference.damage_avg == null ||
      !(reference.damage_avg > 0)
    ) {
      teams_no_meta_match++
      continue
    }
    const { damage_avg, damage_p75, damage_p90 } = reference
    const percentile = estimatedRank(
      row.avg_damage,
      damage_avg,
      damage_p75,
      damage_p90
    )
    const tier = percentile == null ? null : getTier(percentile)
    if (tier && percentile != null) {
      tier_distribution[tier]++
      teams_estimated++
      totalRanks += percentile
    }
    const difference = row.avg_damage - damage_avg
    const delta = (difference / damage_avg) * 100
    // A boundary hit can land a few ulps below the threshold when averaged.
    const is_gap = -delta + 100 * Number.EPSILON >= options.minGapPct
    all_teams.push({
      team_hash: row.team_hash,
      boss_name: row.boss_name,
      boss_type: row.boss_type,
      set_num: row.set_num,
      rarity: row.rarity,
      rarity_set: row.rarity_set,
      encounter_index: row.encounter_index,
      team_composition: row.team_composition,
      meta_team: row.meta_team,
      attack_count: row.attack_count,
      meta_attack_count: reference.attack_count,
      player_avg_damage: Math.round(row.avg_damage),
      meta_avg_damage: Math.round(damage_avg),
      meta_p75_damage: roundDamage(damage_p75),
      meta_p90_damage: roundDamage(damage_p90),
      percentile,
      tier,
      is_gap,
      vs_average_pct: delta,
      gap_percentage: Math.round(Math.max(0, -delta) * 10) / 10,
      improvement_potential: Math.max(0, Math.round(-difference))
    })
  }
  all_teams.sort(
    (a, b) =>
      (b.percentile ?? 0) - (a.percentile ?? 0) ||
      b.vs_average_pct - a.vs_average_pct ||
      playerLineupKey(a).localeCompare(playerLineupKey(b))
  )
  const shortfalls = all_teams
    .filter((row) => row.is_gap)
    .sort((a, b) => a.vs_average_pct - b.vs_average_pct)
  const gaps = shortfalls.slice(0, options.limit)
  const overall_percentile = teams_estimated
    ? Math.round(totalRanks / teams_estimated)
    : null
  return {
    all_teams,
    gaps,
    summary: {
      teams_analyzed: teams.length,
      teams_with_meta_data: all_teams.length,
      teams_skipped_low_attacks,
      teams_no_meta_match,
      gaps_found: shortfalls.length,
      total_improvement_potential: gaps.reduce(
        (sum, row) => sum + row.improvement_potential,
        0
      ),
      teams_estimated,
      overall_percentile,
      overall_tier:
        overall_percentile == null ? null : getTier(overall_percentile),
      tier_distribution,
      top_performers: all_teams
        .filter((row) => (row.percentile ?? 0) >= 75)
        .slice(0, 5),
      watch_list: all_teams
        .filter((row) => !row.is_gap && row.vs_average_pct < 0)
        .slice(0, 3)
    }
  }
}

export type PerformanceReport = ReturnType<typeof compareLineups> & {
  player_name: string
  guild_code: string
  season: string
}
