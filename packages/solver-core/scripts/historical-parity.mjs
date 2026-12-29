import assert from 'node:assert/strict'
import { registerWasmSolver } from '../src/wasmLoader.ts'
import { historicalPerformance } from '../../../app/lib/data/historical-performance-model.ts'

export function compareHistory(batch) {
  assert.equal(typeof batch, 'function')
  for (const size of [256, 4096, 16384]) {
    const rows = Array.from({ length: size }, (_, i) => ({
      userId: 'member-' + (i % 29),
      displayName: 'Example',
      Name: 'target-' + (i % 11),
      Season: String(98 + ((i * 7) % 5)),
      damageDealt: 10 + (i % 151),
      maxHp: 1000,
      remainingHp: 500
    }))
    rows.push({ ...rows[0], remainingHp: 0 }, { ...rows[1], displayName: '' })
    registerWasmSolver(null)
    const expected = historicalPerformance(rows, {})
    const measure = () => {
      const samples = []
      for (let i = 0; i < 11; i++) {
        const start = performance.now()
        const result = historicalPerformance(rows, {})
        samples.push(performance.now() - start)
        assert.deepEqual(result, expected)
      }
      return samples.sort((a, b) => a - b)[5].toFixed(3)
    }
    const scalar = measure()
    let raw
    let calls = 0
    registerWasmSolver({
      solve_raid_assignments_json: () => '',
      historical_performance(input) {
        calls++
        raw = batch(input)
        return raw
      }
    })
    const wasm = measure()
    assert.equal(calls, 11)
    assert.equal(raw.length, size)
    // Verify the export independently so a fallback cannot mask a mismatch.
    const seen = new Set()
    for (const [i, score] of raw.entries()) {
      const { userId, Name } = rows[i]
      const pair = userId + '/' + Name
      assert.equal(score, seen.has(pair) ? NaN : expected[userId][Name])
      seen.add(pair)
    }
    console.log(
      `Historical performance, ${size} hits, median ms including index lookup, packing and result mapping: scalar ${scalar}, batch ${wasm}`
    )
    registerWasmSolver(null)
  }
}
