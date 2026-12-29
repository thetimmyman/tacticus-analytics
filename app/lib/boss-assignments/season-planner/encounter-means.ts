import { plannerBatch } from '../../../../packages/solver-core/src/wasmLoader.ts'
import type { DamageModel } from './damage-model'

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
    const players = roster.map((id) => model.byPlayerTarget.get(id))
    const overall = Float64Array.from(
      roster,
      (id) => model.byPlayerOverall.get(id)?.expectedDamage ?? 0
    )
    const guild = new Float64Array(rows.length)
    const specific = new Float64Array(cells)
    let offset = 0
    for (const [key, index] of unique) {
      guild[index] = model.byGuildTarget.get(key)?.expectedDamage ?? 0
      for (const player of players)
        specific[offset++] = player?.get(key)?.expectedDamage ?? 0
    }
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
