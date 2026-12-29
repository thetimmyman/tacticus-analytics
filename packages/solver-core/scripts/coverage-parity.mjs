import assert from 'node:assert/strict'
import {
  calculateCoverage,
  coverageIndex
} from '../../../app/lib/meta/team-coverage.ts'

export function compareCoverage(run) {
  assert.ok(run)
  assert.deepEqual(
    run(Uint16Array.of(1), Uint32Array.of(2, 1), 1),
    new Uint8Array()
  )
  for (const [size, count] of [
    [64, 64],
    [300, 250],
    [300, 5000]
  ]) {
    const roster = new Set(['FixtureQ71 Alpha', 'Beta', 'İ', '😀'])
    while (roster.size < size)
      roster.add('Pilot-' + String(roster.size).padStart(3, '0'))
    const units = [
      'Alpha',
      'Beta Prime',
      'i\u0307',
      '\ud83d',
      '',
      'missing',
      'MISSING'
    ]
    for (let i = 0; i < 160; i++)
      units.push((i % 2 ? 'PILOT-' : 'Robot-') + String(i).padStart(3, '0'))
    const teams = Array.from({ length: count }, (_, i) =>
      Array.from({ length: 6 }, (_, j) => units[(i * 6 + j) % units.length])
    )
    const original = () => teams.map((team) => calculateCoverage(team, roster))
    const measure = (batch) => {
      const index = coverageIndex(roster, new Set(teams.flat()), batch)
      return teams.map((team) => calculateCoverage(team, roster, index))
    }
    const expected = original()
    let calls = 0
    assert.deepEqual(
      measure((...args) => {
        calls++
        const result = run(...args)
        assert.equal(result.length, args[1].length - size)
        return result
      }),
      expected
    )
    assert.equal(calls, 1)
    assert.deepEqual(measure(null), expected)
    const time = (fn) => {
      const start = performance.now()
      for (let i = 0; i < 5; i++) fn()
      return (performance.now() - start) / 5
    }
    console.log('Optimizer coverage including packing and lookup (ms)', {
      size,
      count,
      original: time(original),
      indexed: time(() => measure(null)),
      wasm: time(() => measure(run))
    })
  }
}
