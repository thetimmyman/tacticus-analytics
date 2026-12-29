import assert from 'node:assert/strict'

const packed = (...rows) => Float64Array.from(rows.flat())

export function checkGuildPerformance(run) {
  assert.ok(run, 'Missing guild_token_performance')
  const baseline = packed(
    [0, 150, 10, 1],
    [1, 500, 100, 0],
    [0, 100, 25, 0],
    [2, 0, 5, 0],
    [3, 500, 10, 0],
    [3, 500, 40, 0]
  )
  const slots = packed(
    [1, 0, 0, 0],
    [0, 500, 90, 100],
    [2, 0, 0, 0],
    [0, 500, 200, 45]
  )
  const players = packed(
    [0, 0, 25, 1],
    [0, 0, 24, 1],
    [1, -1, 20, 0],
    [1, -1, 24, 1],
    [2, -1, 10, 1]
  )
  const groups = Uint32Array.of(0, 3, 0xffffffff)
  assert.deepEqual(
    run(baseline, slots, players, groups, 1),
    packed(
      [150, 1, 6, 6, 1],
      [500, 1, 5, 12.5, 3],
      [45, 1, 9, 9, 1],
      [500, 2, 20, 12.5, 3],
      [25, 1, 20, 1, 0, 0],
      [25, 1]
    )
  )
  assert.deepEqual(
    run(baseline.subarray(1), slots, players, groups, 1),
    new Float64Array()
  )
}
