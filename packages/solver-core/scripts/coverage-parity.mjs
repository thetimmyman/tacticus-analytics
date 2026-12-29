import { rosterGaps } from '../../../app/lib/meta/roster-gaps.ts'
import assert from 'node:assert/strict'
import {
  calculateCoverage,
  coverageIndex,
  parseTeamComposition,
  selectLineups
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

export function compareSelection(run) {
  assert.ok(run)
  for (const [bosses, width, distinct] of [
    [4, 128, 64],
    [20, 250, 250],
    [20, 250, 1250]
  ]) {
    const roster = new Set(
      Array.from(
        { length: 80 },
        (_, i) => 'Fixture-' + String(i).padStart(3, '0')
      )
    )
    const compositions = new Map()
    const groups = Array.from({ length: bosses }, (_, b) =>
      Array.from({ length: width }, (_, i) => {
        const k = (b * width + i) % distinct
        const names = Array.from(
          { length: 5 },
          (_, j) => 'Fixture-' + String((k * 7 + j * 13) % 100).padStart(3, '0')
        )
        const key = names.join(', ') + ' + Rig-' + Math.floor(k / 100)
        compositions.set(key, parseTeamComposition(key))
        return {
          team_composition: i === 1 ? null : key,
          damage_p90: i === 2 ? 0 : 1e6 + ((i * 37 + b) % 100)
        }
      })
    )
    for (const reuse of [false, true]) {
      const measure = (batch) => {
        const lookup = coverageIndex(roster, [], null)
        const picks = selectLineups(
          groups,
          compositions,
          lookup,
          50,
          reuse,
          batch
        )
        return picks.map((pick, i) => [pick, groups[i][pick - 1]])
      }
      const expected = measure(null)
      let calls = 0
      assert.deepEqual(
        measure((...args) => {
          calls++
          const result = run(...args)
          assert.deepEqual(
            Array.from(result),
            expected.map(([pick]) => pick)
          )
          return result
        }),
        expected
      )
      assert.equal(calls, 1)
      const time = (batch) => {
        for (let i = 0; i < 3; i++) measure(batch)
        const start = performance.now()
        for (let i = 0; i < 10; i++) measure(batch)
        return (performance.now() - start) / 10
      }
      console.log(
        'Optimizer selection including packing and winner lookup (ms)',
        { bosses, width, distinct, reuse, indexed: time(null), wasm: time(run) }
      )
    }
  }
}

export function compareRosterGaps(run) {
  assert.ok(run)
  const normalize = (name) => name.toLowerCase().replace(/[^a-z0-9]/g, '')
  for (const [size, width] of [
    [8, 8],
    [16, 10],
    [32, 10]
  ]) {
    const bosses = Array.from({ length: size }, (_, i) => 'FixtureBoss' + i)
    const roster = new Set(['Pilot', 'Black Scout'])
    const teams = new Map(
      bosses.map((boss, i) => [
        boss,
        Array.from({ length: width }, (_, j) => ({
          team_composition: `Shadowkeeper Pilot, Scout, Unit${j}, Unit${j}, Unit${(i + j) % 17} + Engine`,
          damage_p90: i * 100 + j + 0.5
        }))
      ])
    )
    const calculate = (batch) =>
      rosterGaps(bosses, teams, roster, normalize, batch)
    const expected = calculate(null)
    let packed
    const actual = calculate((...args) => {
      packed = run(...args)
      return packed
    })
    assert.deepEqual(actual, expected)
    assert.equal(packed.length, 40)
    assert.equal(packed[1], size * width)
    assert.equal(packed[3], 2 ** size - 1)
    const time = (batch) => {
      const start = performance.now()
      for (let i = 0; i < 20; i++) calculate(batch)
      return (performance.now() - start) / 20
    }
    console.log('Roster gaps including parsing, packing and lookup (ms)', {
      teams: size * width,
      original: time(null),
      wasm: time(run)
    })
  }
}
