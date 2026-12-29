import { isSweepRow } from '@/app/lib/calculations/utils/sweep-helpers'
import type { SolverWasmModule } from '@tacticus/solver-core/wasmLoader'

export interface SeedDamageRow {
  Name: string | null
  set: number | null
  damageDealt: number | null
  remainingHp: number | null
  maxHp: number | null
  Season: string | null
  rarity: string | null
  encounterId: number | null
}

type Rarity = 'Legendary' | 'Mythic'
type ResolvePrime = (
  season: number,
  rarity: Rarity,
  set: number,
  encounter: number
) => string | null
type LookupHp = (name: string, level: string, encounter: number) => number
type Slot = [rarity: Rarity, set: number, encounter: number]
interface History {
  averageDamage: (name: string, ...slot: Slot) => number | null
  cohortMean: (...slot: Slot) => number | null
}

type Batch = NonNullable<SolverWasmModule['target_token_history']>

// Three encounters per set, five sets per rarity. Unsupported input goes
// through the original string keys, never an adjacent rarity or encounter.
const COHORTS = 30
export function cohortIndex(rarity: Rarity, set: number, eid: number): number {
  if (
    !Number.isInteger(set) ||
    set < 1 ||
    set > 5 ||
    !Number.isInteger(eid) ||
    eid < 0 ||
    eid > 2
  )
    return -1
  return (rarity === 'Mythic' ? 15 : 0) + (set - 1) * 3 + eid
}

function batchHistory(
  rows: readonly SeedDamageRow[],
  resolvePrime: ResolvePrime,
  lookupHp: LookupHp,
  run: Batch
): History | null {
  const hits = new Float64Array(rows.length * 2)
  let offset = 0
  const slots: number[] = []
  const byName = new Map<string, number[]>()
  const bySeason = new Map<number, number[]>()
  const hasHp = new Uint8Array(COHORTS)

  function slotFor(
    name: string,
    rarity: Rarity,
    set: number,
    eid: number,
    cohort: number
  ) {
    let indices = byName.get(name)
    if (!indices) {
      // The reference rejects ambiguous composite keys from cohort math.
      if (name.includes('__')) return null
      indices = []
      byName.set(name, indices)
    }
    const known = indices[cohort]
    if (known !== undefined) return known
    const hp = lookupHp(name, `${rarity === 'Mythic' ? 'M' : 'L'}${set}`, eid)
    if (!Number.isFinite(hp) || hp < 0) return null
    const index = slots.length / 2
    slots.push(cohort, hp)
    indices[cohort] = index
    if (hp > 0) hasHp[cohort] = 1
    return index
  }

  for (const row of rows) {
    if (!row.Name || isSweepRow(row)) continue
    const rarity = row.rarity === 'Mythic' ? 'Mythic' : 'Legendary'
    const set = (row.set ?? 0) + 1
    const eid = typeof row.encounterId === 'number' ? row.encounterId : 0
    if (eid < 0 || eid > 2) continue
    const cohort = cohortIndex(rarity, set, eid)
    const damage = row.damageDealt ?? 0
    if (cohort < 0 || !Number.isFinite(damage) || damage <= 0) return null

    // Prime names vary. Resolve each season slot once, then pool seasons
    // that name the same main boss, preserving first non-sweep hit order.
    let index: number | null | undefined
    if (eid === 0) {
      index = slotFor(row.Name, rarity, set, eid, cohort)
    } else {
      const season = parseInt(row.Season ?? '', 10)
      if (!Number.isFinite(season)) continue
      let rotation = bySeason.get(season)
      if (!rotation) {
        rotation = []
        bySeason.set(season, rotation)
      }
      index = rotation[cohort]
      if (index === undefined) {
        const main = resolvePrime(season, rarity, set, eid)
        index = main ? slotFor(main, rarity, set, eid, cohort) : -1
        if (index === null) return null
        rotation[cohort] = index
      }
      if (index === -1) continue
    }
    if (index === null) return null
    hits[offset++] = index
    hits[offset++] = damage
  }
  if (!offset) return { averageDamage: () => null, cohortMean: () => null }

  let output: Float64Array
  try {
    output = run(hits.subarray(0, offset), Float64Array.from(slots))
  } catch {
    return null
  }
  const start = 1 + slots.length / 2
  if (
    !(output instanceof Float64Array) ||
    output.length !== start + COHORTS ||
    output[0] !== offset / 2
  )
    return null
  for (let i = 1; i < output.length; i++) {
    const value = output[i]!
    const present = i < start || hasHp[i - start]
    if (!Number.isFinite(value) || (present ? value <= 0 : value !== 0))
      return null
  }
  return {
    averageDamage(name, rarity, set, eid) {
      const index = byName.get(name)?.[cohortIndex(rarity, set, eid)]
      return index === undefined ? null : output[1 + index]!
    },
    cohortMean(rarity, set, eid) {
      const cohort = cohortIndex(rarity, set, eid)
      return cohort < 0 ? null : output[start + cohort] || null
    }
  }
}

// A boss without known HP can supply damage for a higher set, but cannot
// contribute a tokens-to-kill estimate to its own cohort.
function referenceHistory(
  rows: readonly SeedDamageRow[],
  resolvePrime: ResolvePrime,
  lookupHp: LookupHp
): History {
  const perBoss = new Map<
    string,
    { totalDamage: number; totalAttacks: number }
  >()
  for (const row of rows) {
    if (!row.Name) continue
    const rarity = row.rarity === 'Mythic' ? 'Mythic' : 'Legendary'
    const set = (row.set ?? 0) + 1
    const eid = typeof row.encounterId === 'number' ? row.encounterId : 0
    if (eid < 0 || eid > 2 || isSweepRow(row)) continue
    let name: string | null = row.Name
    if (eid !== 0) {
      const season = parseInt(row.Season ?? '', 10)
      if (!Number.isFinite(season)) continue
      name = resolvePrime(season, rarity, set, eid)
    }
    if (!name) continue
    const key = `${name}__${rarity}__${set}__${eid}`
    const boss = perBoss.get(key) ?? { totalDamage: 0, totalAttacks: 0 }
    boss.totalDamage += row.damageDealt ?? 0
    boss.totalAttacks++
    perBoss.set(key, boss)
  }

  const cohorts = new Map<string, { tokenSum: number; bossCount: number }>()
  for (const [key, boss] of perBoss) {
    if (boss.totalDamage <= 0) continue
    const parts = key.split('__')
    const [name, rarity, setStr, eidStr] = parts
    if (
      parts.length !== 4 ||
      !name ||
      (rarity !== 'Legendary' && rarity !== 'Mythic') ||
      !setStr ||
      !eidStr
    )
      continue
    const set = parseInt(setStr, 10)
    const eid = parseInt(eidStr, 10)
    if (!Number.isFinite(set) || (eid !== 0 && eid !== 1 && eid !== 2)) continue
    const hp = lookupHp(name, `${rarity === 'Mythic' ? 'M' : 'L'}${set}`, eid)
    if (!(hp > 0)) continue
    const tokens = hp / (boss.totalDamage / boss.totalAttacks)
    if (!Number.isFinite(tokens) || tokens <= 0) continue
    const cohortKey = `${rarity}__${set}__${eid}`
    const cohort = cohorts.get(cohortKey) ?? { tokenSum: 0, bossCount: 0 }
    cohort.tokenSum += tokens
    cohort.bossCount++
    cohorts.set(cohortKey, cohort)
  }
  return {
    averageDamage(name, rarity, set, eid) {
      const boss = perBoss.get(`${name}__${rarity}__${set}__${eid}`)
      return boss && boss.totalDamage > 0
        ? boss.totalDamage / boss.totalAttacks
        : null
    },
    cohortMean(rarity, set, eid) {
      const cohort = cohorts.get(`${rarity}__${set}__${eid}`)
      return cohort ? cohort.tokenSum / cohort.bossCount : null
    }
  }
}

export function targetTokenHistory(
  rows: readonly SeedDamageRow[],
  resolvePrime: ResolvePrime,
  lookupHp: LookupHp,
  run?: Batch | null
) {
  const history =
    (run && batchHistory(rows, resolvePrime, lookupHp, run)) ??
    referenceHistory(rows, resolvePrime, lookupHp)
  // Prefer this boss, even at a lower set, to the exact slot's cohort.
  return (
    name: string,
    rarity: Rarity,
    set: number,
    eid: number,
    hp: number
  ) => {
    for (let from = set; from >= 1; from--) {
      const average = history.averageDamage(name, rarity, from, eid)
      if (average !== null) {
        return { tokens: Math.ceil(hp / average), fromSet: from }
      }
    }
    const mean = history.cohortMean(rarity, set, eid)
    return mean === null ? null : { tokens: Math.ceil(mean), fromSet: null }
  }
}
