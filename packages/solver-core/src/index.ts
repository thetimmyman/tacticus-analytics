import {
  solveAssignments as solveAssignmentsTs,
  type SolverInputs,
  type SolverResult
} from './solver.ts'
import { solveAssignmentsWithWasm } from './wasmLoader.ts'

export function solveAssignments(inputs: SolverInputs): SolverResult {
  const wasmResult = solveAssignmentsWithWasm(inputs)
  if (wasmResult !== null) {
    return wasmResult
  }
  return solveAssignmentsTs(inputs)
}

export type {
  SolverPlayer,
  SolverBoss,
  SolverInputs,
  Assignment,
  SolverCoverage,
  SolverResult
} from './solver.ts'

export {
  initWasmSolver,
  isWasmSolverLoaded,
  registerWasmSolver,
  solveAssignmentsWithWasm
} from './wasmLoader.ts'
export type { SolverWasmModule } from './wasmLoader.ts'

// white-box test surface (tests/unit/edge-functions/solver.test.ts)
export { MinCostFlow, runFlow, mergeAssignments } from './solver.ts'
export type { FlowRunResult } from './solver.ts'
