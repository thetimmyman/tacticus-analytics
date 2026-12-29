import assert from 'node:assert/strict'
import { groupCandidates } from '../../../app/lib/meta/optimizer-groups.ts'

export function compareGroups(run) {
  assert.equal(typeof run, 'function')
  const keys = Array.from({ length: 50 }, (_, i) => 'unit' + i)
  for (const [size, kinds] of [
    [128, 12],
    [640, 12],
    [5000, 47],
    [5000, 1]
  ]) {
    const types = Object.fromEntries(
      keys.slice(0, 49).map((key, i) => [key, 'type' + (i % kinds)])
    )
    const rows = Array.from({ length: size }, (_, i) => ({
      boss_unit_id: i % 7 ? keys[i % 50] : null,
      boss_type: 'type' + (i % kinds),
      rank: i
    }))
    const expected = groupCandidates(rows, keys, types, 250)
    let calls = 0
    const measure = (batch) => {
      const times = []
      for (let i = 0; i < 9; i++) {
        const start = performance.now()
        const groups = groupCandidates(rows, keys, types, 250, batch)
        times.push(performance.now() - start)
        assert.deepEqual(Object.keys(groups), Object.keys(expected))
        for (const key of Object.keys(expected)) {
          assert.equal(groups[key].length, expected[key].length)
          expected[key].forEach((row, j) => assert.equal(groups[key][j], row))
        }
      }
      return times.sort((a, b) => a - b)[4]
    }
    const scalar = measure()
    let result
    const wasm = measure((...args) => {
      calls++
      result = run(...args)
      return result
    })
    assert.equal(calls, size < 640 ? 0 : 9)
    if (calls) {
      const indices = Object.entries(expected).flatMap(([key, group]) =>
        group.map((row) => row.rank * 50 + keys.indexOf(key))
      )
      assert.deepEqual(
        result,
        Uint32Array.from([size, ...indices.sort((a, b) => a - b)])
      )
    }
    console.log('optimizer groups including packing and lookup (ms)', {
      size,
      kinds,
      scalar,
      wasm
    })
  }
}
