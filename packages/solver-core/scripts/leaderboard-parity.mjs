import assert from 'node:assert/strict'

export function checkSavedLeaderboard(run) {
  assert.ok(run, 'Missing saved_leaderboard')
  const lengths = new Uint32Array(30).fill(20)
  const pattern = [
    [1, 4, NaN, 0],
    [3, 2, 1.5, 4],
    [1, 3, NaN, 4],
    [0, 1, NaN, 4],
    [1, 1, 0.5, 4]
  ]
  const bosses = Float64Array.from(Array(120).fill(pattern).flat(2))
  assert.deepEqual(
    run(lengths, bosses),
    Float64Array.from(
      Array(30).fill([16, 8, 24, 32, 1.25, 4, 4, 2, 4, 3, 4, 1, 4]).flat()
    )
  )
  assert.deepEqual(run(lengths, bosses.subarray(1)), new Float64Array())
  assert.deepEqual(
    run(Uint32Array.of(1, 1), Float64Array.of(2, 4, NaN, 9, 1, 2, 0, 5)),
    Float64Array.from(
      [
        [1, 0, 2, 0, 0, 4, 1, 0, 0, 0, 0, 0, 0],
        [1, 1, 1, 5, 0, 2, 1, 0, 0, 0, 0, 0, 0]
      ].flat()
    )
  )
}
