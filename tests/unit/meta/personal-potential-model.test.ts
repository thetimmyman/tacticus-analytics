import { describe, expect, it } from 'vitest'
import {
  buildRosterEntryIndex,
  rankMetaTeamProgressions,
  resolveDefaultMetaTeamKey,
  resolvePotentialDelta,
  planComparison,
  selectMetaTeamProgression
} from '@/app/(dashboard)/meta-atlas/components/personal-potential-model'
import type {
  BossData,
  UpgradeStep,
  MetaTeamProgression
} from '@/app/(dashboard)/meta-atlas/types'
import { atlasFight } from './atlas-recommendation'

const progressions = [
  { meta_team: 'AdMech', target_team: { damage: 120 } },
  { meta_team: 'Neuro', target_team: { damage: 180 } }
] as MetaTeamProgression[]

describe('personal potential model', () => {
  it('prefers the buildable team and falls back to the first available team', () => {
    const preferred = {
      best_buildable_info: { meta_team: 'Neuro' },
      recommendations: []
    } as unknown as BossData
    const missing = {
      best_buildable_info: { meta_team: 'Unknown' },
      recommendations: []
    } as unknown as BossData

    expect(resolveDefaultMetaTeamKey(preferred, progressions)).toBe('Neuro')
    expect(resolveDefaultMetaTeamKey(missing, progressions)).toBe('AdMech')
  })

  it('ranks by target damage and resolves a selected progression', () => {
    const rankings = rankMetaTeamProgressions(progressions)

    expect(rankings.get('Neuro')).toBe(1)
    expect(selectMetaTeamProgression(progressions, 'AdMech')?.meta_team).toBe(
      'AdMech'
    )
  })

  it('indexes roster aliases to the original entry', () => {
    const entry = {
      id: 'hero-id',
      engineId: 'HeroEngine',
      name: 'Hero Name'
    }
    const index = buildRosterEntryIndex([entry])

    expect(index.get('heroid')).toBe(entry)
    expect(index.get('heroengine')).toBe(entry)
    expect(index.get('heroname')).toBe(entry)
  })

  it('prefers measured damage delta over the fallback increase', () => {
    expect(resolvePotentialDelta(100.4, 151.1, 999)).toBe(51)
    expect(resolvePotentialDelta(null, null, 12.6)).toBe(13)
    expect(resolvePotentialDelta(null, null, 0)).toBeNull()
  })
})

describe('Plan comparisons', () => {
  const first = {
    id: 'source',
    composition: 'One, Two',
    damage: 400000,
    meta_team: 'A'
  }
  const target = {
    id: 'target',
    composition: 'Two, Three',
    damage: 510000,
    meta_team: 'B'
  }
  const data: BossData = {
    boss_name: 'Boss',
    boss_type: 'Boss',
    boss_lookup_name: 'boss',
    rarity_set: 'L1',
    encounter_index: 0,
    recommendations: [],
    error: null,
    loading: false,
    current_team: first.composition,
    current_team_info: first,
    target_team: target.composition,
    target_team_info: target,
    best_buildable_team: first.composition,
    best_buildable_info: first
  }
  const unavailable: MetaTeamProgression = {
    meta_team: 'C',
    best_buildable_team: null,
    target_team: { ...target, id: 'other', meta_team: 'C', damage: 615000 },
    lowest_buildable_team: null,
    upgrade_path: [],
    is_buildable: false,
    total_damage_increase: 0,
    worst_state: 'Locked'
  }

  it('keeps a locked category separate from the default roster path', () => {
    const match = planComparison(data, 'roster', unavailable)
    expect(match.currentTeam).toBeNull()
    expect(match.currentTeamInfo).toBeNull()
    expect(match.targetTeamHash).toBe('other')
    expect(match.resolvedTargetDamage).toBe(615000)
    expect(match.resolvedDelta).toBeNull()
    expect(match.overrideMetaTeam).toBe('C')
  })
  it('uses the historical target even when a different roster category was selected', () => {
    const match = planComparison(data, 'history', unavailable)
    expect(match.targetTeamHash).toBe('target')
    expect(match.resolvedDelta).toBe(110000)
    expect(match.overrideMetaTeam).toBe('B')
  })
  it('does not borrow the top result when the named target lacks a sample', () => {
    const update = {
      ...data,
      target_team_info: null,
      recommendations: atlasFight([
        {
          team_composition: 'Another lineup',
          team_hash: 'other',
          typical_damage: 720000
        }
      ]).recommendations
    }
    const match = planComparison(update, 'history', null)
    expect(match.resolvedTargetTeam).toBe(target.composition)
    expect(match.targetTeamHash).toBeNull()
    expect(match.resolvedTargetDamage).toBeNull()
    expect(match.resolvedDelta).toBeNull()
  })
  it('keeps a tie and an empty historical path when a generic path is also present', () => {
    const match = planComparison(
      {
        ...data,
        upgrade_path_from_history: [],
        upgrade_path: [{} as UpgradeStep],
        target_team_info: first,
        target_team: first.composition,
        total_damage_increase: 61000
      },
      'history',
      null
    )
    expect(match.upgradePath).toEqual([])
    expect(match.resolvedDelta).toBe(0)
  })
})
