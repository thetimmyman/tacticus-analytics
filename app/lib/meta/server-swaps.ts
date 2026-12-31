import { initNodeSolver } from '@/app/lib/boss-assignments/init-node-solver'
import { plannerBatch } from '@/packages/solver-core/src/wasmLoader'
import type { SwapBatch } from './team-progression'

export async function getSwapBatch(): Promise<SwapBatch> {
  await initNodeSolver()
  const run = plannerBatch('team_swaps')
  const batch: SwapBatch = (current, candidates) => {
    if (!run) return null
    if (current.size !== 6 || !candidates.length || candidates.length > 10000)
      return null
    // IDs 1..6 are the current team. Zero is reserved for no swap.
    const names = ['', ...current]
    const ids = new Map(names.map((name, id) => [name, id]))
    const offsets = new Uint32Array(candidates.length + 1)
    const units: number[] = []
    const outsiders = new Uint8Array(candidates.length)
    for (const [i, row] of candidates.entries()) {
      if (row.size > 6) return null
      let count = 0
      for (const name of row) {
        let id = ids.get(name)
        if (id === undefined) {
          id = names.length
          ids.set(name, id)
          names.push(name)
        }
        units.push(id)
        if (id > 6) count++
      }
      outsiders[i] = count
      offsets[i + 1] = units.length
    }

    try {
      const pairs = run(offsets, Uint32Array.from(units))
      if (
        !(pairs instanceof Uint32Array) ||
        pairs.length !== candidates.length * 2
      )
        return null
      const swaps = []
      for (const [i, row] of candidates.entries()) {
        const out = pairs[2 * i]
        const incoming = pairs[2 * i + 1]
        if (row.size !== 6 || outsiders[i] !== 1) {
          if (out !== 0 || incoming !== 0) return null
          swaps.push(null)
          continue
        }
        const swappedOut = names[out ?? 0]
        const swappedIn = names[incoming ?? 0]
        if (
          !swappedOut ||
          !swappedIn ||
          !current.has(swappedOut) ||
          row.has(swappedOut) ||
          current.has(swappedIn) ||
          !row.has(swappedIn)
        )
          return null
        swaps.push({ swappedOut, swappedIn })
      }
      return swaps
    } catch {
      return null
    }
  }
  const rank = plannerBatch('upgrade_candidates')
  if (rank) batch.rank = rank
  return batch
}
