import { plannerBatch } from '../../../../packages/solver-core/src/wasmLoader.ts'
import type { DamageModel } from './damage-model'

/** Collapse repeated loops by normalized target, retaining roster order and multiplicity. */
export function batchEncounterMeans<T>(
  model: DamageModel,
  roster: readonly string[],
  targets: readonly T[],
  keyOf: (target: T) => string,
  estimate: (target: T) => number | null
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
      ? plannerBatch('encounter_means')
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
        means.length === rows.length &&
        means.every((n) => Number.isFinite(n) && n >= 0)
      )
        return indices.map((i) => means[i] || null)
    } catch {
      // A stale or unavailable solver must not interrupt planning.
    }
  }
  const fallback = rows.map(estimate)
  return indices.map((i) => fallback[i]!)
}
