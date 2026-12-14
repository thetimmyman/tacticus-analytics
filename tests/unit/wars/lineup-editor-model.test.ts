import { describe, expect, it } from 'vitest'
import {
  buildLineupSlots,
  filterMachinesOfWar,
  getAbilityLevels,
  lineupChoices,
  normalizedStats,
  lookupChoice,
  pickHero,
  firstAvailableSlot,
  filterAndSortRoster
} from '@/app/(dashboard)/wars/_components/lineup-editor-model'
import type {
  HeroMapping,
  RosterUnit,
  WarLineup
} from '@/app/(dashboard)/wars/_hooks/useWarLineups'

describe('lineup editor model', () => {
  it('adds the next available slot while respecting the configured maximum', () => {
    const lineups = [{ slot_number: 1 }, { slot_number: 4 }] as WarLineup[]

    expect(buildLineupSlots(lineups, 10).slots).toEqual([1, 2, 3, 4, 5])
    expect(buildLineupSlots(lineups, 3).slots).toEqual([1, 2, 3])
  })

  it('shows roster stars across the six rarity thresholds', () => {
    expect(
      [0, 3, 6, 9, 12, 16].map(
        (progressionIndex) =>
          normalizedStats({ id: 'example', progressionIndex }).stars
      )
    ).toEqual([0, 2, 4, 6, 8, 11])
  })

  it('orders ability levels by ability id', () => {
    const unit = {
      abilities: [
        { id: 'passive', level: 32 },
        { id: 'active', level: 35 }
      ]
    } as RosterUnit

    expect(getAbilityLevels(unit)).toBe('35/32')
  })

  it('searches machines by display name and unit id', () => {
    const machines = [
      { unit_id: 'mowBiovore', display_name: 'Biovore' },
      { unit_id: 'mowForgefiend', display_name: 'Forgefiend' }
    ] as HeroMapping[]

    expect(filterMachinesOfWar(machines, 'forge')).toEqual([machines[1]])
    expect(filterMachinesOfWar(machines, 'biovore')).toEqual([machines[0]])
  })
})

const mapping = (id: string, name: string): HeroMapping => ({
  unit_id: id,
  display_name: name,
  web_icon_url: null,
  category: 'Hero'
})
describe('personal team choices', () => {
  it('finds a hero beyond the first sixty even when the roster is unavailable', () => {
    const catalog = Array.from({ length: 85 }, (_, i) =>
      mapping('example-' + i, 'Example ' + i)
    )
    const options = lineupChoices(catalog, [])
    const filtered = filterAndSortRoster(options.heroes, {
      search: '  exAmple 79 ',
      faction: 'all',
      alliance: 'all',
      sortField: 'name',
      sortDirection: 'asc'
    })
    expect(filtered.map((o) => o.id)).toEqual(['example-79'])
  })
  it('resolves an engine alias for a previously saved team without adding the same hero twice', () => {
    const options = lineupChoices(
      [mapping('hero-a', 'Example A')],
      [{ id: 'source-a', engineId: 'hero-a' }]
    )
    expect(lookupChoice(options, 'source-a').name).toBe('Example A')
    expect(lookupChoice(options, 'hero-a').id).toBe('source-a')
    expect(pickHero(['hero-a'], 'source-a', options)).toEqual([])
    expect(lookupChoice(options, 'unknown').name).toBe('unknown')
  })
  it('keeps explicitly recorded stars, ability levels and unknowns distinct', () => {
    expect(
      normalizedStats({
        id: 'a',
        progressionIndex: 12,
        starLevel: 9,
        active: 28,
        passive: 21
      })
    ).toEqual({ stars: 9, abilities: '28/21' })
    expect(normalizedStats({ id: 'a', progressionIndex: 12 }).stars).toBe(8)
    expect(normalizedStats({ id: 'b' })).toEqual({
      stars: null,
      abilities: null
    })
  })
  it('caps the number of distinct heroes at five', () => {
    const current = ['a', 'b', 'c', 'd', 'e']
    expect(pickHero(current, 'f', lineupChoices([], []))).toEqual(current)
    expect(pickHero(current, 'c', lineupChoices([], []))).toEqual([
      'a',
      'b',
      'd',
      'e'
    ])
  })
  it('fills a gap before offering a new slot within the stored limits', () => {
    const lineups = Array.from({ length: 10 }, (_, i) => ({
      slot_number: i + 1
    })) as WarLineup[]
    expect(firstAvailableSlot(lineups.slice(0, 5), 'defensive')).toBeUndefined()
    expect(firstAvailableSlot(lineups.slice(0, 5), 'offensive')).toBe(6)
    expect(firstAvailableSlot(lineups, 'offensive')).toBeUndefined()
    expect(
      firstAvailableSlot(
        lineups.filter((item) => item.slot_number !== 3),
        'offensive'
      )
    ).toBe(3)
  })
})
