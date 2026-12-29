import { plannerBatch } from '../../../packages/solver-core/src/wasmLoader.ts'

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

export function eligibleLineups(size: number) {
  return size >= 256 && size <= 100_000
}

function packedGroups(rows: PlayerLineup[]) {
  const group = plannerBatch('lineup_groups')
  if (!group) return null
  const ids = new Map<string, number>()
  const input = new Float64Array(rows.length * 3)
  for (const [i, row] of rows.entries()) {
    if (
      !Number.isSafeInteger(row.attack_count) ||
      row.attack_count <= 0 ||
      !Number.isFinite(row.avg_damage) ||
      row.avg_damage < 0
    )
      return null
    const key = playerLineupKey(row)
    let id = ids.get(key)
    if (id === undefined) {
      id = ids.size
      ids.set(key, id)
    }
    input[i * 3] = id
    input[i * 3 + 1] = row.attack_count
    input[i * 3 + 2] = row.avg_damage
  }
  const result = group(input)
  if (result.length !== ids.size * 3) return null
  const teams: PlayerLineup[] = []
  for (let i = 0; i < result.length; i += 3) {
    const first = result[i]!
    const row = rows[first]
    const attack_count = result[i + 1]!
    const avg_damage = result[i + 2]!
    if (
      !row ||
      input[first * 3] !== teams.length ||
      !Number.isSafeInteger(attack_count) ||
      attack_count <= 0 ||
      !Number.isFinite(avg_damage) ||
      avg_damage < 0
    )
      return null
    teams.push({
      ...row,
      encounter_index: row.encounter_index ?? 0,
      attack_count,
      avg_damage
    })
  }
  return { teams, ids }
}

function packedScores(
  teams: PlayerLineup[],
  ids: Map<string, number>,
  benchmarks: AtlasBenchmark[],
  { season, minGapPct }: Options
) {
  const score = plannerBatch('lineup_scores')
  const rankBatch = teams.length >= 1024 && plannerBatch('lineup_rankings')
  if (!score || benchmarks.length > 100_000) return null
  const refs: AtlasBenchmark[] = []
  const input = new Float64Array(benchmarks.length * 5)
  for (const row of benchmarks) {
    if (row.season !== season) continue
    const id = ids.get(playerLineupKey(row))
    if (id === undefined) continue
    const offset = refs.length * 5
    input[offset] = id
    input[offset + 1] = row.attack_count ?? 0
    input[offset + 2] = row.damage_avg ?? 0
    input[offset + 3] = row.damage_p75 ?? NaN
    input[offset + 4] = row.damage_p90 ?? NaN
    refs.push(row)
  }
  const damage = Float64Array.from(teams, (row) => row.avg_damage)
  const references = input.subarray(0, refs.length * 5)
  const result = rankBatch
    ? rankBatch(damage, references, MIN_BENCHMARK_ATTACKS, minGapPct)
    : score(damage, references, MIN_BENCHMARK_ATTACKS)
  const n = teams.length
  if (
    rankBatch
      ? result.length < 4 * n || result.length > 5 * n
      : result.length !== 3 * n
  )
    return null
  for (let i = 0; i < teams.length; i++) {
    const index = result[3 * i]!
    const rank = result[3 * i + 1]!
    if (
      (index !== -1 && (!refs[index] || input[index * 5] !== i)) ||
      !Number.isInteger(rank) ||
      rank < 0 ||
      rank > 99 ||
      !Number.isFinite(result[3 * i + 2])
    )
      return null
  }
  const keys = [...ids.keys()]
  if (!rankBatch) return { refs, result, keys, order: null, gaps: null }
  const order = result.subarray(3 * n, 4 * n)
  const gaps = result.subarray(4 * n)
  const seen = new Uint8Array(n)
  let count = 0
  for (const i of order) {
    if (seen[i] !== 0) return null
    seen[i] = 1
    if (-result[3 * i + 2]! + 100 * Number.EPSILON >= minGapPct) count++
  }
  if (count !== gaps.length) return null
  for (const pos of gaps) {
    if (
      seen[pos] !== 1 ||
      -result[3 * order[pos]! + 2]! + 100 * Number.EPSILON < minGapPct
    )
      return null
    seen[pos] = 2
  }
  // Locale comparison stays in JS, confined to exact numeric ties. Gap
  // positions remain valid because tied teams share the same delta.
  for (let start = 0; start < n;) {
    let end = start + 1
    const offset = 3 * order[start]!
    while (
      end < n &&
      result[3 * order[end]! + 1] === result[offset + 1] &&
      result[3 * order[end]! + 2] === result[offset + 2]
    )
      end++
    if (end > start + 1)
      order
        .subarray(start, end)
        .sort((a, b) => keys[a]!.localeCompare(keys[b]!))
    start = end
  }
  return { refs, result, keys, order, gaps }
}

// Keep the fight IDs request-local across the route's paginated benchmark fetch.
export function prepareLineups(rows: PlayerLineup[]) {
  let packed = null
  if (eligibleLineups(rows.length)) {
    try {
      packed = packedGroups(rows)
    } catch {
      // Older or unavailable bundles use the scalar implementation.
    }
  }
  const teams = packed?.teams ?? groupPlayerLineups(rows)
  const ids = packed?.ids
  return {
    teams,
    compare(benchmarks: AtlasBenchmark[], options: Options) {
      let scores = null
      if (ids) {
        try {
          scores = packedScores(teams, ids, benchmarks, options)
        } catch {
          // The grouped rows are also valid input to the scalar comparison.
        }
      }
      return buildReport(teams, benchmarks, options, scores)
    }
  }
}

export function compareLineups(
  teams: PlayerLineup[],
  benchmarks: AtlasBenchmark[],
  options: Options
) {
  return buildReport(teams, benchmarks, options, null)
}

function buildReport(
  teams: PlayerLineup[],
  benchmarks: AtlasBenchmark[],
  options: Options,
  scores: ReturnType<typeof packedScores>
) {
  const byFight = scores
    ? null
    : new Map(
        benchmarks
          .filter((row) => row.season === options.season)
          .map((row) => [playerLineupKey(row), row])
      )
  const all_teams: TeamPerformance[] = []
  // Reuse the original key for locale-sensitive ties without adding report fields.
  const sortKeys =
    scores && !scores.order ? new Map<TeamPerformance, string>() : null
  const ranked = scores?.order
    ? new Array<TeamPerformance | undefined>(teams.length)
    : null
  const sortKey = (row: TeamPerformance) =>
    sortKeys?.get(row) ?? playerLineupKey(row)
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
  for (let pos = 0; pos < teams.length; pos++) {
    const i = scores?.order?.[pos] ?? pos
    const row = teams[i]!
    if (row.attack_count < options.minAttacks) {
      teams_skipped_low_attacks++
      continue
    }
    const reference = scores
      ? scores.refs[scores.result[3 * i]!]
      : byFight?.get(playerLineupKey(row))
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
    const percentile = scores
      ? scores.result[3 * i + 1] || null
      : estimatedRank(row.avg_damage, damage_avg, damage_p75, damage_p90)
    const tier = percentile == null ? null : getTier(percentile)
    if (tier && percentile != null) {
      tier_distribution[tier]++
      teams_estimated++
      totalRanks += percentile
    }
    const difference = row.avg_damage - damage_avg
    const delta = scores
      ? scores.result[3 * i + 2]!
      : (difference / damage_avg) * 100
    // A boundary hit can land a few ulps below the threshold when averaged.
    const is_gap = -delta + 100 * Number.EPSILON >= options.minGapPct
    const entry: TeamPerformance = {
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
    }
    if (scores) sortKeys?.set(entry, scores.keys[i]!)
    if (ranked) ranked[pos] = entry
    all_teams.push(entry)
  }
  if (!ranked)
    all_teams.sort(
      (a, b) =>
        (b.percentile ?? 0) - (a.percentile ?? 0) ||
        b.vs_average_pct - a.vs_average_pct ||
        sortKey(a).localeCompare(sortKey(b))
    )
  const shortfalls =
    ranked && scores?.gaps
      ? Array.from(scores.gaps, (pos) => ranked[pos]).filter(
          (row): row is TeamPerformance => !!row
        )
      : all_teams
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
