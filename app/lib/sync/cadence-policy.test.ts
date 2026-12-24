import { describe, expect, it } from 'vitest'
import {
  RAID_CADENCE_SECONDS,
  REALTIME_CADENCE_SECONDS,
  ROSTER_CADENCE_SECONDS,
  resolveRaidCadenceSeconds
} from '@/app/lib/sync/cadence-policy'

const HOUR = 3600

describe('the shared cadence values', () => {
  it('keeps raid sync at its long-standing pace', () => {
    expect(RAID_CADENCE_SECONDS).toEqual({
      active: HOUR,
      warm: 4 * HOUR,
      dormant: 12 * HOUR
    })
    expect(REALTIME_CADENCE_SECONDS).toBe(90)
  })

  it('only ever slows roster checks, and keeps warm guilds inside the six-hour officer readout', () => {
    expect(ROSTER_CADENCE_SECONDS).toEqual({
      active: 20 * 60,
      warm: 4 * HOUR,
      dormant: 12 * HOUR
    })
    // The sweep runs every half hour, so a member can wait that much longer.
    expect(ROSTER_CADENCE_SECONDS.warm + HOUR / 2).toBeLessThan(6 * HOUR)
  })
})

describe('resolveRaidCadenceSeconds', () => {
  it('gives realtime guilds the fast cadence whatever their tier', () => {
    expect(resolveRaidCadenceSeconds({ realtimeSync: true })).toBe(90)
    expect(
      resolveRaidCadenceSeconds({ realtimeSync: true, syncTier: 'dormant' })
    ).toBe(90)
  })

  it('uses the tier for every other guild', () => {
    expect(resolveRaidCadenceSeconds({ syncTier: 'active' })).toBe(HOUR)
    expect(resolveRaidCadenceSeconds({ syncTier: 'warm' })).toBe(4 * HOUR)
    expect(
      resolveRaidCadenceSeconds({ realtimeSync: false, syncTier: 'dormant' })
    ).toBe(12 * HOUR)
  })

  it.each([undefined, null, '', 'nonsense', 'constructor'])(
    'treats the unknown tier %s as active',
    (syncTier) => {
      expect(resolveRaidCadenceSeconds({ syncTier })).toBe(HOUR)
    }
  )
})
