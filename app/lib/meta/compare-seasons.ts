import type { MetaTrend } from './season-trends'

export interface AggregatedData {
  meta_team: string | null
  damage_p90: number | null
  attack_count: number | null
}

function aggregateBySeason(data: AggregatedData[]) {
  const grouped: Record<
    string,
    { totalP90: number; count: number; usage: number }
  > = {}
  for (const row of data) {
    if (!row.meta_team || row.damage_p90 == null || !row.attack_count) continue
    const key = row.meta_team
    const bucket =
      grouped[key] ?? (grouped[key] = { totalP90: 0, count: 0, usage: 0 })
    bucket.totalP90 += row.damage_p90
    bucket.count += 1
    bucket.usage += row.attack_count
  }
  return Object.fromEntries(
    Object.entries(grouped).map(([team, stats]) => [
      team,
      {
        avgP90: stats.totalP90 / stats.count,
        usage: stats.usage,
        lineups: stats.count
      }
    ])
  )
}

type Batch = (
  rows: Float64Array,
  current: number,
  teams: number
) => Float64Array

export function canBatchTrends(size: number) {
  return size >= 512 && size <= 100000
}

function rankedTeams(
  current: AggregatedData[],
  previous: AggregatedData[],
  currentSeason: string,
  previousSeason: string,
  run: Batch
): MetaTrend[] | null {
  const packed = new Float64Array((current.length + previous.length) * 3)
  const ids = new Map<string, number>()
  const names: string[] = []
  let offset = 0
  let split = 0
  for (const [index, season] of [current, previous].entries()) {
    for (const {
      meta_team: name,
      damage_p90: damage,
      attack_count: usage
    } of season) {
      if (!name || damage == null || !usage) continue
      if (!Number.isFinite(damage) || !Number.isFinite(usage)) return null
      let id = ids.get(name)
      if (id === undefined) {
        // Object.keys puts integer keys first. Preserve that ordering on the scalar path.
        if (
          ids.size >= 4096 ||
          typeof name !== 'string' ||
          String(Number(name) >>> 0) === name ||
          Object.hasOwn(Object.prototype, name)
        )
          return null
        id = names.length
        ids.set(name, id)
        names.push(name)
      }
      packed[offset++] = id
      packed[offset++] = damage
      packed[offset++] = usage
    }
    if (index === 0) split = offset / 3
  }
  if (!canBatchTrends(offset / 3)) return null
  const out = run(packed.subarray(0, offset), split, names.length)
  if (
    !(out instanceof Float64Array) ||
    out.length !== names.length * 12 ||
    !out.every(Number.isFinite)
  )
    return null
  const trends: MetaTrend[] = []
  const seen = new Set<number>()
  for (let i = 0; i < out.length; i += 12) {
    const id = out[i]!
    const name = names[id]
    const direction = out[i + 11]!
    if (!name || seen.has(id) || ![-1, 0, 1].includes(direction)) return null
    seen.add(id)
    trends.push({
      meta_team: name,
      current_season: currentSeason,
      previous_season: previousSeason,
      current_avg_p90: out[i + 1]!,
      previous_avg_p90: out[i + 2]!,
      current_usage: out[i + 3]!,
      previous_usage: out[i + 4]!,
      current_lineups: out[i + 5]!,
      previous_lineups: out[i + 6]!,
      damage_delta: out[i + 7]!,
      damage_delta_pct: out[i + 8]!,
      usage_delta: out[i + 9]!,
      usage_delta_pct: out[i + 10]!,
      trend:
        direction === 1 ? 'rising' : direction === -1 ? 'falling' : 'stable'
    })
  }
  return trends
}

export function compareSeasons(
  currentData: AggregatedData[],
  previousData: AggregatedData[],
  currentSeason: string,
  previousSeason: string,
  run: Batch | null
): MetaTrend[] {
  if (run && canBatchTrends(currentData.length + previousData.length)) {
    try {
      const ranked = rankedTeams(
        currentData,
        previousData,
        currentSeason,
        previousSeason,
        run
      )
      if (ranked) return ranked
    } catch {
      // Keep the original calculation available during rollout.
    }
  }
  const currentAgg = aggregateBySeason(currentData)
  const previousAgg = aggregateBySeason(previousData)

  const allTeams = new Set([
    ...Object.keys(currentAgg),
    ...Object.keys(previousAgg)
  ])
  const trends: MetaTrend[] = []

  for (const team of allTeams) {
    const current = currentAgg[team]
    const previous = previousAgg[team]

    if (!current && !previous) continue

    const currentAvgP90 = current?.avgP90 || 0
    const previousAvgP90 = previous?.avgP90 || 0
    const currentUsage = current?.usage || 0
    const previousUsage = previous?.usage || 0

    const damageDelta = currentAvgP90 - previousAvgP90
    const damageDeltaPct =
      previousAvgP90 > 0
        ? ((currentAvgP90 - previousAvgP90) / previousAvgP90) * 100
        : currentAvgP90 > 0
          ? 100
          : 0
    const usageDelta = currentUsage - previousUsage
    const usageDeltaPct =
      previousUsage > 0
        ? ((currentUsage - previousUsage) / previousUsage) * 100
        : currentUsage > 0
          ? 100
          : 0

    let trend: 'rising' | 'falling' | 'stable' = 'stable'
    if (damageDeltaPct > 5 || usageDeltaPct > 10) trend = 'rising'
    else if (damageDeltaPct < -5 || usageDeltaPct < -10) trend = 'falling'

    trends.push({
      meta_team: team,
      current_season: currentSeason,
      previous_season: previousSeason,
      current_avg_p90: Math.round(currentAvgP90),
      previous_avg_p90: Math.round(previousAvgP90),
      current_usage: currentUsage,
      previous_usage: previousUsage,
      current_lineups: current?.lineups ?? 0,
      previous_lineups: previous?.lineups ?? 0,
      damage_delta: Math.round(damageDelta),
      damage_delta_pct: Math.round(damageDeltaPct),
      usage_delta: usageDelta,
      usage_delta_pct: Math.round(usageDeltaPct),
      trend
    })
  }

  trends.sort((a, b) => b.damage_delta_pct - a.damage_delta_pct)
  return trends
}
