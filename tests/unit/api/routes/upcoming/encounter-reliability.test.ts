import { afterEach, expect, it, vi } from 'vitest'
import { encounterReliability } from '@/app/lib/calculations/encounter-reliability'
import { registerWasmSolver } from '@/packages/solver-core/src/wasmLoader'

const rows = [
  { userId: null, displayName: 'Current', encounterId: 1, damageDealt: 0 },
  { userId: 'a', displayName: null, encounterId: 1, damageDealt: null },
  { userId: 'a', displayName: 'Old', encounterId: 1, damageDealt: '2' },
  { userId: 'a', displayName: 'Old', encounterId: '1', damageDealt: 'bad' },
  {
    userId: null,
    displayName: 'Legacy',
    encounterId: null,
    damageDealt: Infinity
  },
  { userId: null, displayName: 'Legacy', encounterId: null, damageDealt: 1 },
  { userId: null, displayName: null, encounterId: null, damageDealt: 2 }
]
const members = [{ player_id: 'a', display_name: 'Current' }]
const solve_raid_assignments_json = vi.fn()
afterEach(() => registerWasmSolver(null))

it('packs mixed encounters once, prioritizing current names over legacy names', () => {
  const run = vi.fn(() => Uint32Array.of(0, 1, 1, 2, 1, 2))
  registerWasmSolver({
    solve_raid_assignments_json,
    encounter_reliability: run
  })
  expect(encounterReliability([], members)).toEqual({})
  expect(encounterReliability(rows, members)).toEqual({
    Current: 50,
    Legacy: 50
  })
  expect(run).toHaveBeenCalledTimes(1)
  expect(run).toHaveBeenCalledWith(
    Uint32Array.of(0, 65536, 65537, 65538, 131076, 131079),
    3
  )
})

it('discards the entire batch on traps, impossible counts, wrong shape or an older module', () => {
  registerWasmSolver({ solve_raid_assignments_json })
  const expected = encounterReliability(rows, members)
  expect(expected).toEqual({ Current: 50, Legacy: 50 })
  for (const invalid of [
    new Float64Array([0, 1, 0, 2, 1, 2]),
    Uint32Array.of(0, 1),
    Uint32Array.of(0, 1, 0, 2, 1, 3),
    Uint32Array.of(0, 1, 0, 2, 2, 1),
    Uint32Array.of(0, 1, 0, 2, 0, 0),
    null
  ]) {
    const run = vi.fn(() => {
      if (!invalid) throw new Error('trap')
      return invalid as Uint32Array
    })
    registerWasmSolver({
      solve_raid_assignments_json,
      encounter_reliability: run
    })
    expect(encounterReliability(rows, members)).toEqual(expected)
    expect(run).toHaveBeenCalledTimes(1)
  }
})
