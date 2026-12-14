import { describe, it, expect } from 'vitest'
import { buildHeroCatalog } from '@/app/lib/catalogs/heroes'
import {
  memberRoster,
  scoreRosterAgainstThresholds
} from '@/app/lib/roster-development/member-roster'

const catalog = buildHeroCatalog([
  {
    unit_id: 'ultraCalgar',
    display_name: 'Marneus Calgar',
    game_id: 'exampleOne',
    web_icon_url: null
  },
  {
    unit_id: 'machine',
    display_name: 'Example Engine',
    game_id: 'exampleEngine',
    category: 'mow',
    web_icon_url: null
  }
])
const targets = ['Calgar', 'Example Engine']
const thresholds = [
  {
    rarity: 'Mythic',
    strength_level: 'Strong',
    min_rank: 'Example rank',
    min_rank_index: 20,
    min_ability_active: 38,
    min_ability_passive: 38
  }
]
const hero = {
  id: 'exampleOne',
  name: 'Raw Name',
  rank: 21,
  abilities: [
    { id: 'first', level: 40 },
    { id: 'second', level: 38 }
  ]
}
const machine = {
  id: 'exampleEngine',
  name: 'Raw Engine',
  rank: 0,
  abilities: [
    { id: 'first', level: 40 },
    { id: 'second', level: 38 }
  ]
}

describe('Member scoring sample', () => {
  it('matches aliases, native IDs and positional abilities without requiring hero rank on a machine', () => {
    const { lookup, heroCount, machineCount } = memberRoster(
      [hero],
      [machine],
      targets,
      catalog
    )
    expect(heroCount).toBe(1)
    expect(machineCount).toBe(1)
    expect(lookup.get('calgar')).toMatchObject({
      rank: 21,
      activeAbility: 40,
      passiveAbility: 38
    })
    expect(
      scoreRosterAgainstThresholds(lookup, targets, thresholds)
    ).toMatchObject({ percentage: 100, passing: 2, missing: 0 })
  })
  it('keeps weak machines, missing machines and absent ability data distinct', () => {
    const score = (abilities: { id: string; level: number }[] | null) =>
      scoreRosterAgainstThresholds(
        memberRoster(
          [hero],
          abilities ? [{ ...machine, abilities }] : [],
          targets,
          catalog
        ).lookup,
        targets,
        thresholds
      )
    expect(score(null)).toMatchObject({
      percentage: 50,
      missing: 1,
      failing: 0
    })
    expect(score([]).details[1]?.reason).toMatch(/Missing machine ability/)
    expect(
      score([
        { id: 'first', level: 37 },
        { id: 'second', level: 39 }
      ])
    ).toMatchObject({ percentage: 50, missing: 0, failing: 1 })
    expect(score([{ id: 'first', level: 40 }]).percentage).toBe(100)
  })
  it('respects explicit ability identifiers ahead of list order', () => {
    const { lookup } = memberRoster(
      [
        {
          ...hero,
          abilities: [
            { id: 'HeroPassive', level: 24 },
            { id: 'HeroActive', level: 47 }
          ]
        }
      ],
      [],
      targets,
      catalog
    )
    expect(lookup.get('calgar')).toMatchObject({
      activeAbility: 47,
      passiveAbility: 24
    })
    expect(
      scoreRosterAgainstThresholds(lookup, targets, thresholds).details[0]
        ?.reason
    ).toContain('Passive')
  })
  it('avoids a guessed passive ability when the hero has only one rating', () => {
    const { lookup } = memberRoster(
      [{ ...hero, abilities: [{ id: 'only', level: 42 }] }],
      [],
      targets,
      catalog
    )
    expect(
      scoreRosterAgainstThresholds(lookup, targets, thresholds).details[0]
        ?.reason
    ).toContain('Missing passive')
  })
})
