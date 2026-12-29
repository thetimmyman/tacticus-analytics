import assert from 'node:assert/strict'

export function checkAsOfEncounters(run) {
  assert.ok(run, 'Missing as_of_encounters')
  const times = Float64Array.from(
    [
      [11, 9],
      [10, 2],
      [10, 4],
      [10, 4],
      [-Infinity, 3],
      [-Infinity, 4],
      [12, 4]
    ].flat()
  )
  const ends = Uint32Array.of(4, 7)
  assert.deepEqual(run(times, ends, 10), Uint32Array.of(3, 1))
  assert.deepEqual(run(times, ends, 9), Uint32Array.of(0, 1))
  assert.deepEqual(run(times, ends, 12), Uint32Array.of(1, 3))
  assert.deepEqual(run(times.subarray(1), ends, 10), new Uint32Array())
}
