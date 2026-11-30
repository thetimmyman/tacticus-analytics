import { describe, expect, it } from 'vitest'
import { classifyTeamType } from './team-type'
import {
  battlefieldLevels,
  defenceHoldRate,
  levelHolds,
  matchupRate,
  mowAdvice,
  rankAttacksAgainst,
  wilsonLower,
  type MetaInsightsSnapshot
} from './meta-insights'
import type { MetaTeamHero, WarSide } from '@/app/(dashboard)/war-room/types'

const MECH = [
  'admecMarshall',
  'admecDominus',
  'eldarMauganRa',
  'blackAbaddon',
  'eldarAutarch'
]
const GSC = [
  'genesKelermorph',
  'genesPrimus',
  'genesMagus',
  'tauMarksman',
  'emperLucius'
]

const snapshot: MetaInsightsSnapshot = {
  version: 1,
  generatedAt: '2026-11-30',
  seasons: [26],
  battles: 1000,
  attackMow: {
    Mech: {
      necroReanimator: [810, 1000],
      tyranBiovore: [440, 500],
      tauBroadside: [160, 200]
    },
    GSC: { tyranBiovore: [970, 1000], astraOrdnanceBattery: [470, 500] }
  },
  defenceMow: {
    GSC: { blackForgefiend: [300, 1000], tyranBiovore: [260, 1000] }
  },
  matchups: {
    Mech: { GSC: [710, 1000], CRIMJ: [67, 100] },
    GSC: { GSC: [94, 100], CRIMJ: [92, 100] }
  },
  levelHolds: { GSC: { '2': [41, 100], '5': [160, 1000] } }
}

const team = (ids: string[], side: WarSide = 'offense', mow?: string) => ({
  side,
  heroes: [
    ...ids.map((unitId): MetaTeamHero => ({ unitId, role: 'core' })),
    ...(mow ? [{ unitId: mow, role: 'mow' as const }] : [])
  ]
})

describe('classifyTeamType', () => {
  it('names the main team types', () => {
    expect(classifyTeamType(MECH)).toBe('Mech')
    expect(classifyTeamType(GSC)).toBe('GSC')
    expect(
      classifyTeamType([
        'deathBlightlord',
        'deathRotbone',
        'deathTyphus',
        'thousTerminator',
        'blackObliterator'
      ])
    ).toBe('Death Guard')
    expect(
      classifyTeamType([
        'deathTyphus',
        'thousTerminator',
        'blackAbaddon',
        'x',
        'y'
      ])
    ).toBe('Psy bomb')
    expect(
      classifyTeamType([
        'adeptCelestine',
        'tauCrisis',
        'genesPrimus',
        'bloodMephiston',
        'x'
      ])
    ).toBe('CRIMJ')
  })

  it('returns null for an unknown mix', () => {
    expect(classifyTeamType(['a', 'b', 'c', 'd', 'e'])).toBeNull()
  })
})

describe('mowAdvice', () => {
  it('suggests the better MoW with its gain', () => {
    const advice = mowAdvice(team(MECH, 'offense', 'necroReanimator'), snapshot)
    expect(advice?.best.unitId).toBe('tyranBiovore')
    expect(advice?.current?.unitId).toBe('necroReanimator')
    expect(advice?.gain).toBeCloseTo(0.07)
    expect(advice?.confidence).toBe('clear')
  })

  it('stays quiet when the team already uses the best MoW', () => {
    expect(mowAdvice(team(GSC, 'offense', 'tyranBiovore'), snapshot)).toBeNull()
  })

  it('suggests a MoW for a team without one', () => {
    const advice = mowAdvice(team(MECH), snapshot)
    expect(advice?.best.unitId).toBe('tyranBiovore')
    expect(advice?.current).toBeNull()
    expect(advice?.gain).toBeNull()
  })

  it('uses hold rates for defence teams', () => {
    expect(
      mowAdvice(team(GSC, 'defense', 'tyranBiovore'), snapshot)?.best.unitId
    ).toBe('blackForgefiend')
  })

  it('returns null for unknown team types', () => {
    expect(mowAdvice(team(['a', 'b', 'c', 'd', 'e']), snapshot)).toBeNull()
  })
})

describe('matchups', () => {
  it('ranks attacks by clear rate into the chosen defence, unknown last', () => {
    const teams = [
      { name: 'unknown', ...team(['a', 'b', 'c', 'd', 'e']) },
      { name: 'mech', ...team(MECH) },
      { name: 'gsc', ...team(GSC) }
    ]
    const ranked = rankAttacksAgainst(teams, 'CRIMJ', snapshot)
    expect(ranked.map((r) => r.team.name)).toEqual(['gsc', 'mech', 'unknown'])
    expect(ranked[1]?.matchup?.rate).toBeCloseTo(0.67)
    expect(ranked[2]?.matchup).toBeNull()
  })

  it('computes defence hold rate across attacks', () => {
    expect(defenceHoldRate('CRIMJ', snapshot)?.rate).toBeCloseTo(41 / 200)
    expect(matchupRate('Mech', 'Terminators', snapshot)).toBeNull()
  })

  it('reports hold rate by battlefield level with gaps as null', () => {
    expect(battlefieldLevels(snapshot)).toEqual(['2', '5'])
    const holds = levelHolds('GSC', snapshot)
    expect(holds['2']?.rate).toBeCloseTo(0.41)
    expect(levelHolds('Mech', snapshot)['5']).toBeNull()
  })
})

describe('wilsonLower', () => {
  it('sits below the observed rate and tightens with more battles', () => {
    expect(wilsonLower(80, 100)).toBeLessThan(0.8)
    expect(wilsonLower(800, 1000)).toBeGreaterThan(wilsonLower(80, 100))
    expect(wilsonLower(0, 0)).toBe(0)
  })
})
