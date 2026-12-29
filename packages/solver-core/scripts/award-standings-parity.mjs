import assert from 'node:assert/strict'

export function checkAwardStandings(run) {
  assert.ok(run, 'Missing award_standings')
  // A qualifying sweep raises the stage average but does not count toward
  // champion damage. An excluded player contributes to the baseline.
  const hits = Float64Array.of(0, 20, 0, 1, 40, 0, 0, 30, 50)
  const eligible = Uint8Array.of(1, 0)
  for (let level = 0; level < 10; level++) {
    const stages = Float64Array.from(
      [
        [level, 1, 1, 2, 20],
        [level, 0, 1, 0, 10],
        [level, 0, 1, 2, 5]
      ].flat()
    )
    const expected = new Float64Array(160)
    expected.set([20, 1, 1, 0, 0, 40, 1, 0, 0, 0])
    for (let earlier = 0; earlier < level; earlier++)
      expected[10 + earlier * 15] = -1
    expected.set(
      [1, 1, 25, 0, 0, 0, 0, 1, 50, 0, 0, 1, 25, 1, 30],
      10 + level * 15
    )
    assert.deepEqual(run(hits, stages, eligible), expected)
    assert.deepEqual(
      run(hits, stages.subarray(1), eligible),
      new Float64Array()
    )
  }
}
