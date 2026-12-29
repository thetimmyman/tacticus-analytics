import type { Attempts, Sample } from './history-index'
export function attachScores(
  samples: Sample[],
  size: number,
  out: Float64Array
) {
  if (
    !(out instanceof Float64Array) ||
    out.length !== 2 * samples.length + 4 * size ||
    !out.every(Number.isFinite)
  )
    return false
  let cursor = 0
  for (const { targets } of samples) {
    const count = out[cursor]!
    const score = out[cursor + 1]!
    cursor += 2
    let expected = 0
    for (const g of targets.values()) {
      if (!validAdjustment(g, out, cursor)) return false
      if (g.cluster > 0) expected += out[cursor + 1]!
      cursor += 4
    }
    if (count !== expected || (count === 0 && score !== 0)) return false
  }
  cursor = 0
  for (const sample of samples) {
    sample.ranking = { hits: out[cursor]!, score: out[cursor + 1]! }
    cursor += 2
    for (const g of sample.targets.values()) {
      g.adjusted = out.subarray(cursor, cursor + 4)
      cursor += 4
    }
  }
  return true
}
export function validAdjustment(
  g: Attempts,
  out: Float64Array,
  offset: number
) {
  for (const j of [0, 2]) {
    const damage = out[offset + j]!
    const added = out[offset + j + 1]! - g.battleCount
    const reference = j === 0 ? g.cluster : g.guild
    if (
      !Number.isFinite(damage) ||
      !Number.isInteger(added) ||
      added < 0 ||
      added > g.finishes.length ||
      (added === 0
        ? damage !== g.totalDamage
        : reference <= 0 || damage < g.totalDamage)
    )
      return false
  }
  return true
}
export function scoreTargets(
  samples: Sample[],
  size: number,
  batch: (
    lengths: Uint32Array,
    rows: Float64Array,
    hits: Float64Array
  ) => Float64Array
) {
  let hitCount = 0
  for (const { targets } of samples)
    for (const g of targets.values()) hitCount += g.finishes.length
  if (hitCount > 1_000_000) return
  const rows = new Float64Array(size * 5)
  const hits = new Float64Array(hitCount)
  const lengths = Uint32Array.from(samples, (s) => s.targets.size)
  let offset = 0
  let cursor = 0
  for (const { targets } of samples) {
    for (const g of targets.values()) {
      rows.set(
        [g.totalDamage, g.battleCount, g.cluster, g.guild, g.finishes.length],
        cursor
      )
      cursor += 5
      hits.set(g.finishes, offset)
      offset += g.finishes.length
    }
  }
  const out = batch(lengths, rows, hits)
  return attachScores(samples, size, out)
}
