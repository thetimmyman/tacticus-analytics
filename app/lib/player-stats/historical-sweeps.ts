import { plannerBatch } from '@tacticus/solver-core/wasmLoader'
import { initNodeSolver } from '../boss-assignments/init-node-solver'
import type { Attempts, Sample, indexHistory } from './history-index'

// Small histories can use the scalar helper without loading the server bundle.
export async function adjustHistoricalSweeps(groups: Attempts[]) {
  const size = groups.reduce((sum, g) => sum + g.finishes.length, 0)
  if (size < 32 || size > 1_000_000) return
  try {
    if (!(await initNodeSolver())) return
    const batch = plannerBatch('historical_sweeps')
    if (!batch) return
    const headers = new Float64Array(groups.length * 5)
    const hits = new Float64Array(size)
    let offset = 0
    for (const [i, g] of groups.entries()) {
      headers.set(
        [g.totalDamage, g.battleCount, g.cluster, g.guild, g.finishes.length],
        i * 5
      )
      hits.set(g.finishes, offset)
      offset += g.finishes.length
    }
    const out = batch(headers, hits)
    if (!(out instanceof Float64Array) || out.length !== groups.length * 4)
      return
    for (const [i, g] of groups.entries()) {
      if (!validAdjustment(g, out, i * 4)) return
    }
    // Commit only after validating every group in the request.
    groups.forEach((g, i) => {
      g.adjusted = out.subarray(i * 4, i * 4 + 4)
    })
  } catch {
    // A missing or trapped solver leaves the scalar comparison intact.
  }
}

// Pooled targets supply the detail rows for transfers. Candidate maps retain
// their own battle order for the weighted sum and tie breaking.
export async function prepareSeasonScores(
  index: ReturnType<typeof indexHistory>
) {
  const samples: Sample[] = []
  let size = 0
  for (const { all, candidates } of index.samples.values()) {
    if (candidates.size > 1) {
      samples.push({ targets: all, count: 0 })
      size += all.size
    }
    for (const candidate of candidates.values()) {
      samples.push(candidate)
      size += candidate.targets.size
    }
  }
  if (size < 64) return adjustHistoricalSweeps(index.sweeps)
  if (size > 1_000_000) return
  try {
    if (!(await initNodeSolver())) return
    const batch = plannerBatch('season_scores')
    if (!batch) return adjustHistoricalSweeps(index.sweeps)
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
    if (
      !(out instanceof Float64Array) ||
      out.length !== 2 * samples.length + 4 * size ||
      !out.every(Number.isFinite)
    )
      return
    cursor = 0
    for (const { targets } of samples) {
      const count = out[cursor]!
      const score = out[cursor + 1]!
      cursor += 2
      let expected = 0
      for (const g of targets.values()) {
        if (!validAdjustment(g, out, cursor)) return
        if (g.cluster > 0) expected += out[cursor + 1]!
        cursor += 4
      }
      if (count !== expected || (count === 0 && score !== 0)) return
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
  } catch {
    // No cached comparisons are published until the whole batch validates.
  }
}
function validAdjustment(g: Attempts, out: Float64Array, offset: number) {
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
