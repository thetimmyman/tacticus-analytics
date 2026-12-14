import { describe, it, expect } from 'vitest'
import {
  bossGroups,
  changePreference,
  changedKeys,
  readPreferences
} from '@/app/components/boss-preferences/model'

const rows = [
  { boss_type: 'Mortarion', boss_name: 'Mortarion', encounter_index: 0 },
  { boss_type: 'Mortarion', boss_name: 'Example support', encounter_index: 1 },
  {
    boss_type: 'BelisariusRW',
    boss_name: 'Belisarius Cawl',
    encounter_index: 0
  },
  {
    boss_type: 'BelisariusRW',
    boss_name: 'Example support',
    encounter_index: 2
  },
  {
    boss_type: 'BelisariusRW',
    boss_name: 'Belisarius Prime',
    encounter_index: 1
  }
]
describe('Personal boss preferences', () => {
  it('uses one control per main boss, even when the encounter and type differ', () => {
    const groups = bossGroups(rows, {})
    expect(groups.map((g) => g.main.map((item) => item.key))).toEqual([
      ['main_BelisariusRW'],
      ['main_Mortarion']
    ])
    expect(groups[0]?.label).toBe('Belisarius Cawl')
    expect(groups[0]?.primes.map((item) => item.name)).toEqual([
      'Belisarius Prime',
      'Example support'
    ])
    expect(groups[0]?.primes[1]?.shared).toEqual(['Mortarion'])
    expect(groups[1]?.primes[0]?.shared).toEqual(['Belisarius Cawl'])
    expect(groups[1]?.primes[0]?.key).toBe(groups[0]?.primes[1]?.key)
  })
  it('edits an existing alternate key and exposes both if they have separate choices', () => {
    const prior = { 'main_Belisarius Cawl': 'avoid', Mortarion: 'preferred' }
    expect(
      bossGroups(rows, prior).map((g) => g.main.map((item) => item.key))
    ).toEqual([['main_Belisarius Cawl'], ['Mortarion']])
    const both = bossGroups(rows, { ...prior, main_Mortarion: 'avoid' })
    expect(both[1]?.main.map((item) => item.key)).toEqual([
      'main_Mortarion',
      'Mortarion'
    ])
    expect(both[1]?.main[0]?.name).not.toEqual(both[1]?.main[1]?.name)
  })
  it('treats neutral as no choice and keeps unrelated entries intact', () => {
    const prefs = readPreferences(
      '{"main_Mortarion":"preferred","older":"avoid"}'
    )
    const changed = changePreference(prefs, 'main_Mortarion', 'neutral')
    expect(changed).toEqual({ older: 'avoid' })
    expect(changedKeys(prefs, changed)).toEqual(['main_Mortarion'])
    expect(
      changedKeys(
        prefs,
        changePreference(changed, 'main_Mortarion', 'preferred')
      )
    ).toEqual([])
    expect(readPreferences(null)).toEqual({})
    expect(() => readPreferences('invalid')).toThrow()
    expect(() => readPreferences({ key: {} })).toThrow()
  })
})
