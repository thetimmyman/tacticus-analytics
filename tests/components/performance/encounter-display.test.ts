import { describe, it, expect } from 'vitest'
import { normalizeRpcRow } from '@/app/lib/calculations/experimental/player-boss-performance'
import { displayEncounter } from '@/app/components/performance/encounter-display'

describe('Player encounter labels', () => {
  it('uses the raid rarity and zero-based set even with a legacy Legendary hint', () => {
    const row = displayEncounter(
      normalizeRpcRow({
        boss_name: 'Magnus',
        set_num: 1,
        rarity: 'Mythic',
        encounter_id: 0,
        token_usage_label: 'L2 Magnus'
      })
    )
    expect(row.overallTokenUsage).toBe('M2 Magnus the Red')
    expect(row.boss_name).toBe('Magnus the Red')
    expect(row.encounterLabel).toBe('M2 · Main')
    expect(row.weighted_contribution).toBeNull()
  })
  it('retains named prime variants without leaking the rarity suffix or repeating the tier', () => {
    const row = displayEncounter(
      normalizeRpcRow({
        prime_name: 'Example Guard_Legendary',
        set_num: 4,
        rarity: 'Legendary',
        encounter_id: 2,
        weighted_contribution: 0
      })
    )
    expect(row.boss_name).toBe('Example Guard')
    expect(row.overallTokenUsage).toBe('Primes')
    expect(row.encounterLabel).toBe('L5 · Prime 2')
    expect(row.weighted_contribution).toBe(0)
  })
  it('does not assign a tier to missing metadata', () => {
    expect(
      displayEncounter(normalizeRpcRow({ boss_name: 'Main' })).encounterLabel
    ).toBe('Main')
  })
})
