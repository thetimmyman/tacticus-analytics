import assert from 'node:assert/strict'
import { registerWasmSolver } from '../src/wasmLoader.ts'
import {
  buildLoopSummaries,
  buildLoopSummariesWithSolver
} from '../../../app/lib/dashboard/boss-loops.ts'

export function compareBossLoops(batch) {
  assert.equal(typeof batch, 'function')
  const history = Array.from({ length: 2048 }, (_, i) => {
    const set = i % 3
    const loop = Math.floor(i / 3) % 7
    const time = new Date(Date.UTC(2025, 0, 1, 0, (i * 31) % 60)).toISOString()
    return {
      set: String(set) + 'x',
      loopIndex:
        String(set === 0 ? loop * 2 : set === 1 ? loop : loop + 1) + 'x',
      startedOn: i % 4 ? time : null,
      timestamp: i % 5 ? time : 'invalid',
      completedOn: i % 6 ? time : null,
      remainingHp: i % 3 ? i % 2 : null,
      maxHp: i % 9 ? 0 : 10000,
      damageDealt: i % 37
    }
  })
  const tied = Array(128).fill({ damageDealt: 1, remainingHp: 0, maxHp: 0 })
  const run = (rows) => {
    registerWasmSolver(null)
    const expected = buildLoopSummaries(rows)
    const packed = Float64Array.from(
      expected.flatMap((loop) => [
        loop.set,
        loop.loopIndex,
        loop.displayLoop,
        loop.tokens,
        loop.firstStart ?? NaN,
        loop.lastEnd ?? NaN,
        Number(loop.defeated),
        loop.totalDamage
      ])
    )
    function measure(summarize) {
      const times = []
      for (let i = 0; i < 11; i++) {
        const start = performance.now()
        const actual = summarize(rows)
        times.push(performance.now() - start)
        assert.deepEqual(actual, expected)
      }
      return times.sort((a, b) => a - b)[5].toFixed(3)
    }
    const scalar = measure(buildLoopSummaries)
    let calls = 0
    let result
    registerWasmSolver({
      solve_raid_assignments_json: () => '',
      boss_loops(input) {
        calls++
        result = batch(input)
        return result
      }
    })
    const small = rows.length < 512
    if (small) {
      assert.deepEqual(buildLoopSummaries(rows), expected)
      assert.equal(calls, 0)
    }
    const wasm = measure(
      small ? buildLoopSummariesWithSolver : buildLoopSummaries
    )
    assert.equal(calls, 11)
    // Check the raw return too, so fallback cannot hide a broken export.
    assert.deepEqual(result, packed)
    console.log(
      `Encounter summaries, ${rows.length} hits, ${expected.length} groups, median ms including date parsing, packing, index lookup and decoding: scalar ${scalar}, ${small ? 'forced batch' : 'batch'} ${wasm}`
    )
  }
  run([...tied, { damageDealt: 1, remainingHp: 1 }])
  for (const size of [256, 512, 1024, 2048]) run(history.slice(0, size))
}
