import { describe, expect, it } from 'vitest'
import { buildLapLedger } from '@/app/components/dashboard-summary/model'

const damage = {
  data: [
    { loop: 0, 'L1 Alpha': 100, 'L1 Beta': 200, 'All Primes': 200 },
    { loop: 1, 'L1 Alpha': 150, 'L1 Beta': null }
  ],
  bosses: ['L1 Alpha', 'L1 Beta', 'All Primes'],
  detailedData: [
    { loop: 0, bossName: 'L1 Alpha', totalDamage: 1000, hitCount: 5 },
    { loop: 0, bossName: 'L1 Beta', totalDamage: 3000, hitCount: 9 },
    { loop: 1, bossName: 'L1 Alpha', totalDamage: 600, hitCount: 4 }
  ]
}

describe('buildLapLedger', () => {
  it('returns nothing without damage data', () => {
    expect(buildLapLedger(undefined, {})).toEqual([])
    expect(buildLapLedger({ data: [], bosses: [] }, {})).toEqual([])
  })

  it('builds one ordered row per lap with totals and per-token damage', () => {
    const rows = buildLapLedger(damage, {
      0: { bosses: 30, primes: 10 },
      1: { bosses: 5, primes: 0 }
    })
    expect(rows).toEqual([
      {
        lap: 1,
        bossesHit: 2,
        bossesInLap: 2,
        totalDamage: 4000,
        tokens: 40,
        damagePerToken: 100,
        isCurrent: false
      },
      {
        lap: 2,
        bossesHit: 1,
        bossesInLap: 2,
        totalDamage: 600,
        tokens: 5,
        damagePerToken: 120,
        isCurrent: true
      }
    ])
  })

  it('keeps missing token and damage figures null, never zero', () => {
    const rows = buildLapLedger(
      { ...damage, detailedData: damage.detailedData.slice(0, 2) },
      { 0: { bosses: 0, primes: 0 } }
    )
    expect(rows[0]).toMatchObject({ tokens: null, damagePerToken: null })
    expect(rows[0]?.totalDamage).toBe(4000)
    expect(rows[1]).toMatchObject({
      totalDamage: null,
      tokens: null,
      damagePerToken: null
    })
  })

  it('numbers laps like the loop charts when the source is one-based or skipping', () => {
    const oneBased = buildLapLedger(
      {
        data: [
          { loop: 1, A: 1 },
          { loop: 2, A: 2 }
        ],
        bosses: ['A'],
        detailedData: []
      },
      null
    )
    expect(oneBased.map((row) => row.lap)).toEqual([1, 2])
    const skipping = buildLapLedger(
      {
        data: [
          { loop: 0, A: 1 },
          { loop: 2, A: 2 }
        ],
        bosses: ['A'],
        detailedData: []
      },
      null
    )
    expect(skipping.map((row) => row.lap)).toEqual([1, 2])
  })
})
