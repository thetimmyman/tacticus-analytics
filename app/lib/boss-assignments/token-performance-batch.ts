import { plannerBatch } from '@tacticus/solver-core/wasmLoader'
import { initNodeSolver } from './init-node-solver'
import { fallbackPerformance } from './token-performance-fallback'

export async function performanceTotals(
  rows: Float64Array,
  references: Float64Array,
  limits: [ordinary: number, all: number][]
) {
  const loops = limits.length - references.length
  try {
    if (rows.length && (await initNodeSolver())) {
      const output = plannerBatch('token_performance')?.(
        rows,
        references,
        loops
      )
      if (
        output instanceof Float64Array &&
        output.length === limits.length * 2
      ) {
        let valid = true
        for (let i = 0; i < limits.length; i++) {
          const total = output[2 * i]!
          const count = output[2 * i + 1]!
          if (
            !Number.isFinite(total) ||
            !Number.isInteger(count) ||
            count < limits[i]![0] ||
            count > limits[i]![1] ||
            (!count && total !== 0)
          ) {
            valid = false
            break
          }
        }
        if (valid) return output
      }
    }
  } catch {
    // Missing or trapped solver must not turn a successful read into an outage.
  }
  return fallbackPerformance(rows, references, loops)
}
