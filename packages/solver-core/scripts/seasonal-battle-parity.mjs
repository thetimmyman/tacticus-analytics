import assert from 'node:assert/strict'

export function checkSeasonalBattles(run) {
  assert.ok(run, 'Missing seasonal_battle_metrics')
  const hits = Float64Array.from(
    [
      [7, 1, 4, 2, 0, 5],
      [6, 1, 4, 2, 4, 0],
      [7, 1, 4, 2, 3.5, -1],
      [7, 0, 4, 2, 8, 0],
      [7, 1, 4, 2, 1.5, 5]
    ].flat()
  )
  assert.deepEqual(
    run(hits),
    Float64Array.from([
      ...[0, 5, 3, 2, -1, 1, 5, 2],
      ...[1, 4, 1, 1, 0, 1],
      ...[3, 8, 1, 1, 0, 1]
    ])
  )
  assert.deepEqual(run(hits.subarray(1)), new Float64Array())
  hits[4] = NaN
  assert.deepEqual(run(hits), new Float64Array())
}
