import assert from 'node:assert/strict'

export function checkRecapTargets(run) {
  assert.ok(run, 'Missing recap_targets')
  const rows = Float64Array.from([
    // Two different squads tie. An unrecorded squad still consumes a token.
    ...[3, 2, 0, 50, 0, 1, -1, 0, 0, 70, 1],
    // Only the second squad appears in this lap.
    ...[1, 1, 0, 70, 1]
  ])
  const squads = Uint32Array.of(1, 0, 2, 2)
  assert.deepEqual(
    run(rows, squads),
    Float64Array.from([
      ...[60, 50, 2, 120, 70, 2, 120, 1, 0, -1, 0, 0],
      ...[120, 70, 1, 2, 0, 2],
      ...[70, 0, 1, 70, 70, 0, 0],
      ...[70, 70, 1, 1, 0]
    ])
  )
  assert.deepEqual(run(rows, squads.subarray(1)), new Float64Array())
  squads[3] = 5
  assert.deepEqual(run(rows, squads), new Float64Array())
}
