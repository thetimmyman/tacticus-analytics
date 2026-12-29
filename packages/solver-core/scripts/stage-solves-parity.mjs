import assert from 'node:assert/strict'

export function checkStageSolves(solve, replay) {
  assert.ok(solve, 'Missing solve_stages')
  assert.ok(replay, 'Missing replay_allocations')
  // A prime takes the held token before the main. The next loop lands one
  // millisecond before regeneration, followed by another exactly on the tick.
  const banks = Float64Array.of(1, 1, 1, 1, 0, 1)
  const stages = Float64Array.of(2, 1, 0, 1, 0, 9.999, 1, 0, 10)
  const targets = Float64Array.from([
    ...[2, 4, 90, 70], // main
    ...[1, 1, 100, 0], // prime
    ...[1, 2, 60, 90], // next main
    ...[1, 2, 60, 90]
  ])
  assert.deepEqual(
    solve(banks, stages, targets, 3, 10, 3),
    Uint32Array.of(3, 0, 1, 1, 1, 0, 1, 0, 2, 0, 0, 1)
  )
  assert.deepEqual(
    solve(banks, stages, targets.subarray(1), 3, 10, 3),
    new Uint32Array()
  )
  const initial = Float64Array.of(2, 1, 25, 3, 0, 0)
  const events = Float64Array.of(0, 1, 0, 0, 2, 1, 1, 3, 50000, 1, 1, 60000)
  assert.deepEqual(replay(initial, events, 3, 10000, 28), Uint32Array.of(28, 4))
  events[11]--
  assert.deepEqual(replay(initial, events, 3, 10000, 28), new Uint32Array())
}
