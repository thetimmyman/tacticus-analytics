import { expect, it } from 'vitest'
import { calculateCoverage, coverageIndex } from '@/app/lib/meta/team-coverage'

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
