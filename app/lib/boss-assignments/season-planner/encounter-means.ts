import {
  plannerBatch,
  readEncounterBudget
} from '../../../../packages/solver-core/src/wasmLoader.ts'
import type { DamageModel } from './damage-model'

function packDamage(
  model: DamageModel,
  roster: readonly string[],
  unique: Map<string, number>
) {
  const players = roster.map((id) => model.byPlayerTarget.get(id))
  const overall = Float64Array.from(
    roster,
    (id) => model.byPlayerOverall.get(id)?.expectedDamage ?? 0
  )
  const guild = new Float64Array(unique.size)
  const specific = new Float64Array(roster.length * unique.size)
  let offset = 0
  for (const [key, index] of unique) {
    guild[index] = model.byGuildTarget.get(key)?.expectedDamage ?? 0
    for (const player of players)
      specific[offset++] = player?.get(key)?.expectedDamage ?? 0
  }
  return { overall, guild, specific }
}

export function unifiedEncounters<
  T extends { remainingHp: number; officerTarget: number | null }
>(
  model: DamageModel,
  roster: readonly string[],
  targets: readonly T[],
  keyOf: (target: T) => string,
  minimum: number,
  pessimism: number,
  multiplier: number
) {
  const work = roster.length * targets.length
  if (work < 256 || work > 100_000) return null
  const batch = plannerBatch('unified_encounters')
  if (!batch) return null
  const unique = new Map<string, number>()
  const limits = new Float64Array(targets.length * 2)
  const indices = Uint32Array.from(targets, (target, i) => {
    const key = keyOf(target)
    if (!unique.has(key)) unique.set(key, unique.size)
    limits[i * 2] = target.remainingHp
    limits[i * 2 + 1] = target.officerTarget ?? 0
    return unique.get(key)!
  })
  const { overall, guild, specific } = packDamage(model, roster, unique)
  try {
    const result = batch(
      overall,
      guild,
      specific,
      indices,
      limits,
      new Float64Array([minimum, pessimism, multiplier])
    )
    const start = targets.length * 5
    if (
      !(result instanceof Float64Array) ||
      result.length !== start + specific.length ||
      !result.subarray(start).every((n) => Number.isFinite(n) && n >= 0)
    )
      return null
    const rows = []
    for (const [i, target] of targets.entries()) {
      const budget = readEncounterBudget(
        result.subarray(i * 5, i * 5 + 5),
        minimum,
        multiplier,
        target.officerTarget
      )
      if (!budget) return null
      const offset = start + indices[i]! * roster.length
      rows.push({
        budget,
        damage: result.subarray(offset, offset + roster.length)
      })
    }
    return rows
  } catch {
    return null
  }
}

/** Collapse repeated loops by normalized target, retaining roster order and multiplicity. */
export function batchEncounterMeans<T extends object>(
  model: DamageModel,
  roster: readonly string[],
  targets: readonly T[],
  keyOf: (target: T) => string,
  estimate: (target: T) => number | null,
  retain?: (lookup: (id: string, target: T) => number | undefined) => void
): (number | null)[] {
  const unique = new Map<string, number>()
  const rows: T[] = []
  const indices = targets.map((target) => {
    const key = keyOf(target)
    const index = unique.get(key)
    if (index !== undefined) return index
    unique.set(key, rows.length)
    return rows.push(target) - 1
  })
  const cells = roster.length * rows.length
  const batch =
    cells >= 256 && cells <= 100_000 && rows.length > 1
      ? plannerBatch(retain ? 'encounter_projections' : 'encounter_means')
      : null
  if (batch) {
    const { overall, guild, specific } = packDamage(model, roster, unique)
    try {
      const means = batch(overall, guild, specific)
      if (
        means instanceof Float64Array &&
        means.length === rows.length + (retain ? cells : 0) &&
        means.every((n) => Number.isFinite(n) && n >= 0)
      ) {
        if (retain) {
          const columns = new Map(roster.map((id, i) => [id, i]))
          const start = rows.length
          // The planner mutates HP only. Each new stage creates fresh encounters.
          const offsets = new WeakMap<T, number>()
          retain((id, target) => {
            const column = columns.get(id)
            if (column === undefined) return undefined
            let offset = offsets.get(target)
            if (offset === undefined) {
              const row = unique.get(keyOf(target))
              if (row === undefined) return undefined
              offset = start + row * roster.length
              offsets.set(target, offset)
            }
            return means[offset + column]
          })
        }
        return indices.map((i) => means[i] || null)
      }
    } catch {
      // A stale or unavailable solver must not interrupt planning.
    }
  }
  const fallback = rows.map(estimate)
  return indices.map((i) => fallback[i]!)
}
