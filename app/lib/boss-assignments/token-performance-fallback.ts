import { applyQualifyingSweepException } from '../calculations/utils/sweep-helpers.ts'

// Temporary reference for older solver bundles. Rows carry player/boss index,
// loop bucket (-1 when absent), damage and sweep flag, in battle order.
export function fallbackPerformance(
  rows: Float64Array,
  references: Float64Array,
  loops: number
) {
  const groups = references.length
  const totals = new Float64Array(2 * (groups + loops))
  const sweeps = new Map<number, number[]>()
  function add(index: number, damage: number) {
    totals[index * 2]! += damage
    totals[index * 2 + 1]! += 1
  }
  for (let i = 0; i < rows.length; i += 4) {
    const group = rows[i]!
    const loop = rows[i + 1]!
    const damage = rows[i + 2]!
    if (rows[i + 3]) {
      const indices = sweeps.get(group)
      if (indices) indices.push(i)
      else sweeps.set(group, [i])
    } else {
      add(group, damage)
      if (loop >= 0) add(groups + loop, damage)
    }
  }
  for (const [group, indices] of sweeps) {
    const reference = references[group]!
    if (reference <= 0) continue
    const total = totals[group * 2]!
    const count = totals[group * 2 + 1]!
    const mean = count ? total / count : 0
    const adjusted = applyQualifyingSweepException(
      total,
      count,
      indices.map((i) => rows[i + 2]!),
      reference,
      mean
    )
    totals[group * 2] = adjusted.adjustedDamage
    totals[group * 2 + 1] = adjusted.adjustedCount
    if (!loops) continue
    const gate = Math.max(reference, mean)
    for (const i of indices) {
      const loop = rows[i + 1]!
      if (loop >= 0 && rows[i + 2]! >= gate) add(groups + loop, rows[i + 2]!)
    }
  }
  return totals
}
