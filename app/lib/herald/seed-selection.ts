import { plannerBatch } from '../../../packages/solver-core/src/wasmLoader.ts'
import type { MultiSeasonRow } from './meta-atlas'

export const eligibleSeedBatch = (count: number, limit: number) =>
  count >= 256 &&
  count <= 100_000 &&
  Number.isInteger(limit) &&
  limit >= 1 &&
  limit <= 10

const slotKey = (row: MultiSeasonRow) =>
  `${row.boss_type}|${row.encounter_index}|${row.rarity}|${row.set_num}`

function intern(ids: Map<string, number>, key: string) {
  const id = ids.get(key) ?? ids.size
  if (id === ids.size) ids.set(key, id)
  return id
}

function packedSelection(
  rows: MultiSeasonRow[],
  seasonIdx: Map<string, number>,
  topN: number
) {
  const batch = plannerBatch('herald_top')
  if (!batch) return null
  const slots = new Map<string, number>()
  const teams = new Map<string, number>()
  const packed = new Float64Array(rows.length * 5)
  let offset = 0
  for (const row of rows) {
    const season = seasonIdx.get(row.season)
    const damage = row.damage_p90 ?? -1
    const attacks = row.attack_count ?? 0
    if (
      !row.season ||
      season === undefined ||
      !Number.isFinite(damage) ||
      !Number.isFinite(attacks)
    )
      return null
    packed[offset++] = intern(slots, slotKey(row))
    packed[offset++] = season
    packed[offset++] = intern(teams, row.meta_team)
    packed[offset++] = damage
    packed[offset++] = attacks
  }
  try {
    const indices = batch(packed, topN)
    if (indices.length < slots.size || indices.length > slots.size * topN)
      return null
    const selected: MultiSeasonRow[] = []
    let last = -1
    let count = 0
    for (const index of indices) {
      const row = rows[index]
      if (!row) return null
      const slot = packed[index * 5]
      if (slot === last + 1) {
        last++
        count = 0
      }
      if (slot !== last || ++count > topN) return null
      selected.push(row)
    }
    return last + 1 === slots.size ? selected : null
  } catch {
    return null
  }
}

export function selectSeedRows(
  rows: MultiSeasonRow[],
  seasonIdx: Map<string, number>,
  topN: number
) {
  if (eligibleSeedBatch(rows.length, topN)) {
    const selected = packedSelection(rows, seasonIdx, topN)
    if (selected) return selected
  }
  const selected: MultiSeasonRow[] = []
  // Each slot is a different fight: never pool a boss's L3 data into L2.
  const groups = new Map<string, MultiSeasonRow[]>()
  for (const row of rows) {
    const key = slotKey(row)
    const list = groups.get(key) ?? []
    list.push(row)
    groups.set(key, list)
  }

  for (const bossRows of groups.values()) {
    bossRows.sort((a, b) => {
      const aIdx = seasonIdx.get(a.season) ?? Number.MAX_SAFE_INTEGER
      const bIdx = seasonIdx.get(b.season) ?? Number.MAX_SAFE_INTEGER
      if (aIdx !== bIdx) return aIdx - bIdx
      const ap = a.damage_p90 ?? -1
      const bp = b.damage_p90 ?? -1
      if (bp !== ap) return bp - ap
      return (b.attack_count ?? 0) - (a.attack_count ?? 0)
    })

    const newestSeason = bossRows[0]?.season
    if (!newestSeason) continue
    const newestRows = bossRows.filter((r) => r.season === newestSeason)

    // Dedupe by meta_team (rows are per team_hash); rows are sorted, so first-seen is best.
    const bestRowPerTeam = new Map<string, MultiSeasonRow>()
    for (const row of newestRows) {
      if (!bestRowPerTeam.has(row.meta_team))
        bestRowPerTeam.set(row.meta_team, row)
    }
    const topRows = Array.from(bestRowPerTeam.values()).slice(0, topN)
    for (const row of topRows) selected.push(row)
  }
  return selected
}
