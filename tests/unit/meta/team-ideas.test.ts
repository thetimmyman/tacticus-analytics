import { describe, it, expect } from 'vitest'
import {
  matchesEncounter,
  previewLineup,
  type SeasonTeam
} from '@/app/(dashboard)/meta-atlas/utils/team-ideas'
import type { BossData } from '@/app/(dashboard)/meta-atlas/types'

const fight: BossData = {
  boss_type: 'Example',
  boss_name: 'First',
  boss_lookup_name: 'example',
  rarity_set: 'L3',
  encounter_index: 1,
  loading: false,
  error: null,
  recommendations: [],
  best_buildable_team: 'Roster lineup',
  current_team: 'History lineup'
}

describe('Team Ideas encounter evidence', () => {
  it('matches the representative team only to its exact stage and encounter', () => {
    const team: SeasonTeam = {
      rarity_set: 'L3',
      encounter_index: 1,
      current_team: 'History lineup'
    }
    expect(matchesEncounter(fight, team)).toBe(true)
    expect(matchesEncounter(fight, { ...team, rarity_set: 'M3' })).toBe(false)
    expect(matchesEncounter(fight, { ...team, encounter_index: 0 })).toBe(false)
    expect(matchesEncounter(fight, { ...team, current_team: null })).toBe(false)
    expect(matchesEncounter(fight, undefined)).toBe(false)
    expect(
      matchesEncounter(
        { ...fight, encounter_index: 0 },
        { ...team, encounter_index: null }
      )
    ).toBe(true)
  })
  it('never substitutes an unrelated or unavailable personal team for the preview', () => {
    expect(previewLineup(fight, true)).toMatchObject({
      label: 'Most used',
      composition: 'History lineup'
    })
    expect(previewLineup(fight, false)).toMatchObject({
      label: 'From your roster',
      composition: 'Roster lineup'
    })
    expect(
      previewLineup(
        { ...fight, best_buildable_team: null, target_team: 'Sample' },
        false
      )
    ).toMatchObject({ label: 'Target lineup', composition: 'Sample' })
    expect(
      previewLineup({ ...fight, best_buildable_team: null }, false)
    ).toBeNull()
  })
})
