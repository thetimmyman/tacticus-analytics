import assert from 'node:assert/strict'
import {
  packedHistory,
  summarizeHistory
} from '../../../app/lib/player-stats/history-batch.ts'

export function comparePlayerHistory(run) {
  assert.equal(typeof run, 'function')
  assert.deepEqual(run(Float64Array.of(0, 0), 1, 1), new Float64Array())
  const mixed = [
    { Season: '09', Name: 'B', damageDealt: 1.5 },
    { Season: '9', Name: null, damageDealt: -3 },
    { Season: '09', Name: 'A', damageDealt: 3 },
    { Season: '10', Name: '', damageDealt: null },
    { Season: '09', Name: 'B', damageDealt: 1.5 }
  ]
  assert.deepEqual(
    packedHistory(mixed, 3, run),
    summarizeHistory(mixed, 3, null)
  )
  for (const size of [512, 1024, 4096]) {
    const rows = Array.from({ length: size }, (_, i) => ({
      Season: String(10 + Math.floor(i / 64)),
      Name: i % 7 ? 'Boss' + (i % 5) : null,
      damageDealt: [null, -3, 0, 1.5, 7.25, 1e4][i % 6]
    }))
    const reference = (limit) => summarizeHistory(rows, limit, null)
    const compiled = (limit) => packedHistory(rows, limit, run)
    for (const limit of [10, -1, NaN, size]) {
      assert.deepEqual(compiled(limit), reference(limit))
    }
    // Include label indexing, input packing, WASM copies and response assembly.
    function median(fn) {
      const samples = []
      for (let i = 0; i < 15; i++) {
        const start = performance.now()
        for (let j = 0; j < 10; j++) fn(10)
        samples.push((performance.now() - start) / 10)
      }
      return samples.sort((a, b) => a - b)[7].toFixed(3)
    }
    console.log('Player history', size, 'rows, median ms', {
      js: median(reference),
      wasm: median(compiled)
    })
  }
}
