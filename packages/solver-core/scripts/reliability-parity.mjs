import assert from 'node:assert/strict'
import { encounterReliability } from '../../../app/lib/calculations/encounter-reliability.ts'
import { registerWasmSolver } from '../src/wasmLoader.ts'

export function compareReliability(run) {
  const members = [{ player_id: 'unit-0', display_name: 'Current' }]
  const rows = Array.from({ length: 20000 }, (_, i) => ({
    userId: i % 79 ? 'unit-' + (i % 30) : null,
    displayName: i % 47 ? 'Alias-' + (i % 30) : null,
    encounterId: i % 103 ? Math.floor(i / 60) : null,
    damageDealt: [null, '0', 5, 'bad', '42', -1, Infinity][i % 7]
  }))
  const measure = (expected) => {
    const samples = []
    for (let i = 0; i < 15; i++) {
      const start = performance.now()
      const result = encounterReliability(rows, members)
      samples.push(performance.now() - start)
      assert.deepEqual(result, expected)
    }
    return samples.sort((a, b) => a - b)[7].toFixed(3)
  }
  registerWasmSolver(null)
  const expected = encounterReliability(rows, members)
  const scalar = measure(expected)
  let calls = 0
  registerWasmSolver({
    solve_raid_assignments_json: () => '',
    encounter_reliability(input, groups) {
      const counts = run(input, groups)
      if (counts instanceof Uint32Array && counts.length === groups * 2) calls++
      return counts
    }
  })
  try {
    const packed = measure(expected)
    assert.equal(calls, 15)
    console.log('20000 reliability rows including packing, median ms', {
      scalar,
      packed
    })
  } finally {
    registerWasmSolver(null)
  }
}
