import { scoreTargets, validAdjustment } from './history-scores'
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
    scoreTargets(samples, size, batch)
  } catch {
    // No cached comparisons are published until the whole batch validates.
  }
}
