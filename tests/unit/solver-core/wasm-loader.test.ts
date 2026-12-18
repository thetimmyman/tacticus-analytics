import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  initWasmSolver,
  isWasmSolverLoaded,
  registerWasmSolver,
  solveAssignments,
  type SolverInputs
} from '@tacticus/solver-core'
import { solveAssignments as solveAssignmentsTs } from '@/packages/solver-core/src/solver'

const sampleInputs: SolverInputs = {
  players: [
    { id: 'p1', name: 'Alice', maxTokens: 3 },
    { id: 'p2', name: 'Bob', maxTokens: 3 }
  ],
  bosses: [
    {
      id: 'b1',
      name: 'Boss One',
      level: 'L1',
      isPrime: true,
      requiredTokens: 4,
      minTokens: 2,
      maxTokens: 6,
      priorityRank: 1,
      maxTokensPerPlayer: 3
    }
  ],
  scores: {
    p1: { b1: 120 },
    p2: { b1: 80 }
  }
}

describe('solver-core WASM loader', () => {
  afterEach(() => {
    registerWasmSolver(null)
  })

  it('falls back transparently to the pure-TS solver when WASM is not loaded', () => {
    expect(isWasmSolverLoaded()).toBe(false)
    expect(solveAssignments(sampleInputs)).toEqual(
      solveAssignmentsTs(sampleInputs)
    )
  })

  it('delegates to a registered WASM solver module when present', () => {
    const expected = solveAssignmentsTs(sampleInputs)
    const mockFn = vi.fn((inputJson: string) => {
      expect(JSON.parse(inputJson)).toEqual(sampleInputs)
      return JSON.stringify(expected)
    })

    registerWasmSolver({ solve_raid_assignments_json: mockFn })
    expect(isWasmSolverLoaded()).toBe(true)

    const result = solveAssignments(sampleInputs)
    expect(mockFn).toHaveBeenCalledTimes(1)
    expect(result).toEqual(expected)
  })

  it('falls back to pure-TS if the WASM solver throws or returns invalid JSON', () => {
    registerWasmSolver({
      solve_raid_assignments_json: () => {
        throw new Error('simulated wasm trap')
      }
    })
    expect(solveAssignments(sampleInputs)).toEqual(
      solveAssignmentsTs(sampleInputs)
    )

    registerWasmSolver({
      solve_raid_assignments_json: () => '{"unexpected":true}'
    })
    expect(solveAssignments(sampleInputs)).toEqual(
      solveAssignmentsTs(sampleInputs)
    )
  })

  it('returns false without throwing when initWasmSolver cannot find an artifact', async () => {
    const loaded = await initWasmSolver(
      '/nonexistent/path/to/solver_core_missing.js'
    )
    expect(loaded).toBe(false)
    expect(isWasmSolverLoaded()).toBe(false)
    expect(solveAssignments(sampleInputs)).toEqual(
      solveAssignmentsTs(sampleInputs)
    )
  })
})
