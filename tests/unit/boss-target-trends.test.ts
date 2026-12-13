import { targetMetrics } from '@/app/components/dashboard/target-metrics'
import { describe, it, expect } from 'vitest'
import {
  changeDirection,
  compareLaps
} from '@/app/components/dashboard/target-laps'

describe('raid target changes', () => {
  it('uses the previous measured value and handles a missing or zero baseline explicitly', () => {
    expect(changeDirection(200, undefined)).toBe('unavailable')
    expect(changeDirection(0, 0)).toBe('stable')
    expect(changeDirection(1, 0)).toBe('improving')
    expect(changeDirection(9, 10, true)).toBe('improving')
    expect(changeDirection(10, 8, true)).toBe('declining')
    expect(changeDirection(100, 103)).toBe('stable')
    expect(changeDirection(105, 100)).toBe('improving')
  })
  it('weights damage by tokens in the current selection and keeps raw lap gaps', () => {
    const rows = [
      {
        loop: 3,
        name: 'E1 Example',
        tokenCount: 3,
        totalDamage: 1500,
        avgDamage: 500,
        maxDamage: 1000
      },
      {
        loop: 1,
        name: 'E1 Example',
        tokenCount: 2,
        totalDamage: 2000,
        avgDamage: 1000,
        maxDamage: 1000
      },
      {
        loop: 1,
        name: 'E1 Watch',
        tokenCount: 8,
        totalDamage: 2000,
        avgDamage: 250,
        maxDamage: 400
      }
    ]
    const compared = compareLaps(rows, (loop) => loop + 1)
    expect(compared).toMatchObject([
      {
        lap: 2,
        problemCount: 0,
        performingWellCount: 1,
        avgTokensPerBoss: 5,
        damagePerToken: 400,
        trends: { damagePerToken: 'unavailable' }
      },
      {
        lap: 4,
        problemCount: 1,
        performingWellCount: 0,
        avgTokensPerBoss: 3,
        damagePerToken: 500,
        trends: { damagePerToken: 'improving', problemCount: 'declining' }
      }
    ])
    expect(
      compareLaps(
        rows.filter((row) => row.name.includes('Watch')),
        (loop) => loop
      )
    ).toMatchObject([{ lap: 1, avgTokensPerBoss: 8, damagePerToken: 250 }])
  })
})

describe('target detail measurements', () => {
  const boss = {
    bossName: 'Example Regent',
    Name: null,
    encounterId: 0,
    tier: null,
    rarity: 'Mythic',
    set: 1,
    hitCount: 4,
    totalDamage: 160000,
    maxDamage: 50000,
    avgDamage: 40000,
    maxHp: 200000
  }
  function results(totalDamage = 160000) {
    const row = {
      bossName: 'M2 Example Regent',
      loop: 0,
      avgDamage: 50000,
      maxDamage: 50000,
      totalDamage: 100000,
      hitCount: 3,
      startTime: null,
      endTime: null,
      isPrime: false
    }
    return targetMetrics(
      {
        bossPerformanceData: [{ ...boss, totalDamage }],
        bossTimeData: [
          {
            name: 'Example Regent',
            displayName: 'Example Regent',
            tier: 'M2',
            rarity: 'Mythic',
            set: 1,
            encounterId: 0,
            attempts: 2,
            timeMinutes: 24,
            hitCount: 4,
            totalDamage: 160000,
            completedLoops: 2,
            totalLoops: 2,
            completionRate: 1,
            avgDamagePerAttempt: 40000
          }
        ],
        damageByLoopData: {
          bosses: [row.bossName],
          data: [],
          detailedData: [
            {
              ...row,
              loop: 2,
              totalDamage: 60000,
              avgDamage: 30000,
              hitCount: 2
            },
            {
              ...row,
              isPrime: true,
              totalDamage: 8000,
              avgDamage: 4000,
              hitCount: 2
            },
            row
          ]
        }
      },
      (loop) => loop + 1
    )[0]!
  }
  it('compares the same target over time, distinguishing tokens and positive hits', () => {
    const actual = results()
    expect(actual).toMatchObject({
      tokenCount: 5,
      hitCount: 4,
      timeTrend: 'declining',
      tokenTrend: 'improving',
      durationTrend: 'unavailable',
      averageTimeToKill: 24,
      avgDamagePerHour: 200000,
      lastLoopTimeToKill: null
    })
    expect(
      actual.rows.map((row) => [row.lap, row.tokenCount, row.trend])
    ).toEqual([
      [1, 3, 'unavailable'],
      [3, 2, 'declining']
    ])
  })
  it('withholds denominators when a season summary and its lap read differ', () => {
    expect(results(180000)).toMatchObject({
      tokenCount: null,
      avgDamagePerHour: null
    })
  })
})
