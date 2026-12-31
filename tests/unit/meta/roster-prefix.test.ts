import { it, expect } from 'vitest'
import { buildRosterLookup } from '@/app/lib/meta/roster-strength'

it('keeps exact power precedence separate from ordered prefix matches', () => {
  const lookup = buildRosterLookup([
    { name: 'Alpha Long', engineId: 'BetaVariant' },
    'Alpha',
    { name: 'Alpha', power: 750 },
    ...Array.from({ length: 150 }, (_, i) => 'Unit' + i)
  ])
  const names = [
    ...Array.from({ length: 7 }, (_, i) => 'Warmup' + i),
    'Alpha',
    'Alpha-L',
    'Alpha Variant',
    'Beta',
    'Alp',
    ...Array.from({ length: 90 }, (_, i) => 'Absent' + i)
  ]
  let calls = 0
  const find = lookup.forTeams?.([names], () => {
    calls++
    return Uint32Array.of(9999)
  })
  names.forEach((name) => find?.(name))
  expect(calls).toBe(1)
  expect(lookup.find('Alpha')?.power).toBe(750)
  expect(lookup.find('Alpha-L')).toBe(lookup.entries[0])
  expect(lookup.find('Alpha Variant')).toBe(lookup.entries[1])
  expect(lookup.find('Beta')).toBe(lookup.entries[0])
  expect(lookup.find('Alp')).toBeNull()
  expect(lookup.find('Absent1')).toBeNull()
})
