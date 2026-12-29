import { expect, it } from 'vitest'
import {
  selectLineups,
  parseTeamComposition,
  calculateCoverage,
  coverageIndex
} from '@/app/lib/meta/team-coverage'

it('indexes both substring directions without losing case, duplicates or missing order', () => {
  const roster = new Set(['FixtureQ71 Alpha', 'Beta', 'İ', '😀'])
  const units = [
    'ALPHA',
    'Missing',
    'Beta Prime',
    'missing',
    'i\u0307',
    '\ud83d',
    ''
  ]
  const index = coverageIndex(roster, units, null)
  expect(calculateCoverage(units, roster, index)).toEqual({
    score: (5 / 7) * 100,
    missing: ['Missing', 'missing']
  })
  expect(calculateCoverage([], roster, index)).toEqual({
    score: 0,
    missing: []
  })
  expect(calculateCoverage(['FixtureQ71'], roster, index).score).toBe(100)
})

it('keeps the original result for small, invalid or unavailable batches', () => {
  const roster = new Set(Array.from({ length: 100 }, (_, i) => 'Unit ' + i))
  const units = Array.from({ length: 60 }, (_, i) => 'UNIT ' + i)
  units.push('Unknown', 'Unknown', 'Prime Unit 2')
  const expected = calculateCoverage(units, roster)
  for (const run of [
    () => new Uint8Array(),
    () => new Uint8Array(units.length - 1).fill(2),
    () => {
      throw new Error('unavailable')
    }
  ]) {
    expect(
      calculateCoverage(units, roster, coverageIndex(roster, units, run))
    ).toEqual(expected)
  }
  const small = coverageIndex(roster, ['Unit 1'], () => Uint8Array.of(0))
  expect(small('unit 1')).toBe(true)
})

it('uses one packed result across teams and isolates different rosters', () => {
  const roster = new Set(Array.from({ length: 100 }, (_, i) => 'Alpha-' + i))
  const units = Array.from({ length: 60 }, (_, i) => 'Beta-' + i)
  const index = coverageIndex(roster, units, () =>
    Uint8Array.from(units, (_, i) => i % 2)
  )
  expect(
    calculateCoverage(['BETA-1', 'Beta-0', 'Beta-1'], roster, index)
  ).toEqual({
    score: (2 / 3) * 100,
    missing: ['Beta-0']
  })
  expect(coverageIndex(new Set(), units, null)('Beta-1')).toBe(false)
})

it('reserves missing machines case-insensitively, keeps ties and skips empty bosses', () => {
  const row = (team_composition: string, damage_p90: number) => ({
    team_composition,
    damage_p90
  })
  const first = row('A + Rig', 30_000_000)
  const next = row('B', 1)
  const groups = [
    [first, next],
    [],
    [row('C + RIG', 31_000_000), next, row('C', 1)]
  ]
  const parsed = new Map(
    groups
      .flat()
      .map((t) => [
        t.team_composition,
        parseTeamComposition(t.team_composition)
      ])
  )
  const lookup = (unit: string) => unit.length === 1
  expect(selectLineups(groups, parsed, lookup, 50, false, null)).toEqual([
    1, 0, 2
  ])
  expect(selectLineups(groups, parsed, lookup, 50, true, null)).toEqual([
    1, 0, 1
  ])
  expect(selectLineups(groups, parsed, lookup, 50.01, false, null)).toEqual([
    2, 0, 3
  ])
})

it('uses one batch for repeated teams and falls back on malformed picks or traps', () => {
  const candidate = { team_composition: 'A', damage_p90: 1 }
  const groups = Array.from({ length: 4 }, () => Array(128).fill(candidate))
  const parsed = new Map([['A', parseTeamComposition('A')]])
  const choose = (run: () => Uint32Array) =>
    selectLineups(groups, parsed, () => true, 100, false, run)
  let calls = 0
  expect(
    choose(() => {
      calls++
      return Uint32Array.of(2, 0, 0, 0)
    })
  ).toEqual([2, 0, 0, 0])
  expect(calls).toBe(1)
  for (const run of [
    () => Uint32Array.of(129, 0, 0, 0),
    () => new Uint32Array(),
    () => {
      throw Error('unavailable')
    }
  ]) {
    expect(choose(run)).toEqual([1, 0, 0, 0])
  }
})
