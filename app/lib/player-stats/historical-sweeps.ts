import { plannerBatch } from '@tacticus/solver-core/wasmLoader'
import { initNodeSolver } from '../boss-assignments/init-node-solver'
import type { Attempts } from './history-index'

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
      for (const j of [0, 2]) {
        const damage = out[i * 4 + j]!
        const added = out[i * 4 + j + 1]! - g.battleCount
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
          return
      }
    }
    // Commit only after validating every group in the request.
    groups.forEach((g, i) => {
      g.adjusted = out.subarray(i * 4, i * 4 + 4)
    })
  } catch {
    // A missing or trapped solver leaves the scalar comparison intact.
  }
}
