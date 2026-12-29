import type { SolverWasmModule } from '../../../packages/solver-core/src/wasmLoader'
import type { SeasonPerformance, SeasonSummary } from './damage-history'

type Hit = {
  Season: string | null
  Name: string | null
  damageDealt: number | null
}
type Batch = NonNullable<SolverWasmModule['player_history']>

export function canBatchHistory(size: number) {
  return size >= 512 && size <= 200_000
}

export function packedHistory(rows: Hit[], limit: number, run: Batch) {
  // The query orders by season number. Keep disjoint runs for equal numeric
  // seasons with different spellings, and pack only the requested seasons.
  const runs = new Map<string, number[]>()
  for (let start = 0; start < rows.length;) {
    const value = rows[start]!.Season
    let end = start + 1
    while (end < rows.length && rows[end]!.Season === value) end++
    const season = String(value)
    const ranges = runs.get(season) ?? []
    ranges.push(start, end)
    runs.set(season, ranges)
    start = end
  }
  const sorted = [...runs.keys()]
    .sort((a, b) => parseInt(b) - parseInt(a))
    .slice(0, limit)
  const bosses = new Map<string, number>()
  let size = 0
  for (const season of sorted) {
    const ranges = runs.get(season)!
    for (let i = 0; i < ranges.length; i += 2)
      size += ranges[i + 1]! - ranges[i]!
  }
  if (!size) return { seasonSummaries: [], bossBreakdown: [] }
  const input = new Float64Array(size * 3)
  let pos = 0
  for (const [s, season] of sorted.entries()) {
    const ranges = runs.get(season)!
    for (let i = 0; i < ranges.length; i += 2) {
      for (let j = ranges[i]!; j < ranges[i + 1]!; j++) {
        const row = rows[j]!
        const boss = row.Name || 'Unknown'
        const damage = row.damageDealt || 0
        if (!Number.isFinite(damage)) return null
        let b = bosses.get(boss)
        if (b === undefined) {
          b = bosses.size
          bosses.set(boss, b)
        }
        input[pos++] = s
        input[pos++] = b
        input[pos++] = damage
      }
    }
  }
  const data = run(input, sorted.length, bosses.size)
  if (!(data instanceof Float64Array)) return null
  const names = [...bosses.keys()]
  let p = 0
  const seasonSummaries: SeasonSummary[] = []
  const bossBreakdown: SeasonPerformance[] = []
  for (const season of sorted) {
    const count = data[p++]!
    if (!Number.isInteger(count) || count < 1 || count > names.length)
      return null
    const attacks = data[p++]!
    const total = data[p++]!
    const best = data[p++]!
    const high = data[p++]!
    if (
      !(attacks >= count) ||
      !Number.isFinite(total) ||
      (best !== -1 && names[best] === undefined) ||
      !Number.isFinite(high)
    )
      return null
    seasonSummaries.push({
      season,
      total_damage: Math.round(total),
      total_attacks: attacks,
      avg_damage_per_attack: Math.round(total / attacks),
      bosses_fought: count,
      best_boss: names[best] ?? null,
      best_boss_damage: Math.round(high)
    })
    for (let i = 0; i < count; i++) {
      const boss = names[data[p++]!]
      const hits = data[p++]!
      const sum = data[p++]!
      const peak = data[p++]!
      if (
        boss === undefined ||
        !(hits > 0) ||
        !Number.isFinite(sum) ||
        !Number.isFinite(peak)
      )
        return null
      bossBreakdown.push({
        season,
        boss_type: boss,
        avg_damage: Math.round(sum / hits),
        total_damage: Math.round(sum),
        total_attacks: hits,
        best_damage: Math.round(peak)
      })
    }
  }
  return p === data.length ? { seasonSummaries, bossBreakdown } : null
}

export function summarizeHistory(
  seasonData: Hit[],
  limit: number,
  run: Batch | null
) {
  if (run && canBatchHistory(seasonData.length)) {
    try {
      const result = packedHistory(seasonData, limit, run)
      if (result) return result
    } catch {
      // Fall through to the original aggregation if the bundle fails.
    }
  }
  const seasonBossMap = new Map<
    string,
    Map<string, { damages: number[]; total: number }>
  >()

  for (const row of seasonData) {
    const season = String(row.Season)
    const boss = row.Name || 'Unknown'
    const damage = row.damageDealt || 0

    if (!seasonBossMap.has(season)) {
      seasonBossMap.set(season, new Map())
    }
    const bossMap = seasonBossMap.get(season)!
    if (!bossMap.has(boss)) {
      bossMap.set(boss, { damages: [], total: 0 })
    }
    const bossData = bossMap.get(boss)!
    bossData.damages.push(damage)
    bossData.total += damage
  }

  const bossBreakdown: SeasonPerformance[] = []
  const seasonSummaries: SeasonSummary[] = []

  const sortedSeasons = Array.from(seasonBossMap.keys())
    .sort((a, b) => parseInt(b) - parseInt(a))
    .slice(0, limit)

  for (const season of sortedSeasons) {
    const bossMap = seasonBossMap.get(season)!
    let seasonTotalDamage = 0
    let seasonTotalAttacks = 0
    let bestBoss: string | null = null
    let bestBossDamage = 0

    for (const [boss, data] of bossMap) {
      const avgDamage =
        data.damages.length > 0 ? data.total / data.damages.length : 0
      const maxDamage = Math.max(...data.damages, 0)

      bossBreakdown.push({
        season,
        boss_type: boss,
        avg_damage: Math.round(avgDamage),
        total_damage: Math.round(data.total),
        total_attacks: data.damages.length,
        best_damage: Math.round(maxDamage)
      })

      seasonTotalDamage += data.total
      seasonTotalAttacks += data.damages.length

      if (data.total > bestBossDamage) {
        bestBossDamage = data.total
        bestBoss = boss
      }
    }

    seasonSummaries.push({
      season,
      total_damage: Math.round(seasonTotalDamage),
      total_attacks: seasonTotalAttacks,
      avg_damage_per_attack:
        seasonTotalAttacks > 0
          ? Math.round(seasonTotalDamage / seasonTotalAttacks)
          : 0,
      bosses_fought: bossMap.size,
      best_boss: bestBoss,
      best_boss_damage: Math.round(bestBossDamage)
    })
  }
  return { seasonSummaries, bossBreakdown }
}
