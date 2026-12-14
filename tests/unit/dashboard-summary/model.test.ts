import { lapNumbering } from '@/app/components/dashboard-summary/lap-numbering'
import { describe, expect, it } from 'vitest'

import {
  buildBossPerformanceSummaries,
  buildDashboardLoopAggregates,
  buildLapLedger,
  buildDamageLoopModel,
  buildLoopTokenData,
  buildLoopTokenDataBySet,
  buildPrimePerformanceSummaries
} from '@/app/components/dashboard-summary/model'

describe('dashboard summary model', () => {
  const performance = [
    {
      bossName: 'Boss',
      rarity: 'Legendary',
      set: 2,
      encounterId: 0,
      avgDamage: 100,
      maxDamage: 200,
      hitCount: 3
    },
    {
      primeName: 'Prime',
      rarity: 'Legendary',
      set: 2,
      encounterId: 1,
      avgDamage: 50,
      maxDamage: 75,
      hitCount: 2
    }
  ]

  it('separates main and prime encounters with cluster comparisons', () => {
    expect(
      buildBossPerformanceSummaries(performance, [
        {
          boss_name: 'Boss',
          rarity: 'Legendary',
          set: 2,
          encounter_type: 'Boss',
          vs_cluster_percent: 12
        }
      ])
    ).toEqual([
      expect.objectContaining({ boss: 'Boss', level: 3, vsClusterPercent: 12 })
    ])
    expect(
      buildPrimePerformanceSummaries(performance, [
        {
          prime_name: 'Prime',
          rarity: 'Legendary',
          set: 2,
          vs_cluster_percent: -4
        }
      ])
    ).toEqual([
      expect.objectContaining({
        prime: 'Prime',
        encounterId: 1,
        vsClusterPercent: -4
      })
    ])
  })

  it('normalizes sparse two-step and zero-based loop payloads', () => {
    const model = buildDamageLoopModel({
      data: [
        { loop: 0, Boss: 10 },
        { loop: 2, Boss: 20 },
        { loop: 4, Boss: 30 }
      ],
      bosses: ['Boss', null],
      detailedData: [{ bossName: 'Boss', isPrime: false }]
    })

    expect(model.processed.map((entry) => entry.loop)).toEqual([1, 2, 3])
    expect(model.bosses).toEqual(['Boss'])
    expect(model.primeStatus.get('Boss')).toBe(false)
  })

  it('returns a stable empty model for malformed payloads', () => {
    expect(buildDamageLoopModel(null)).toEqual({
      processed: [],
      bosses: [],
      detailed: [],
      primeStatus: new Map()
    })
  })

  it('normalizes token loops and joins them to damage aggregates', () => {
    const tokens = buildLoopTokenData(
      {
        0: { bosses: 2, primes: 1, rarities: ['Legendary'] },
        2: { bosses: 3, primes: 0, rarities: ['Mythic'] }
      },
      2
    )
    expect(tokens.map((row) => [row.loop, row.actualLoop])).toEqual([
      [1, 0],
      [2, 1]
    ])

    const aggregates = buildDashboardLoopAggregates(
      [{ loop: 0, Boss: 100 }],
      ['Boss'],
      new Map([['Boss', false]]),
      tokens
    )
    expect(aggregates[0]).toMatchObject({
      loopIndex: 0,
      totalTokens: 3,
      avgDamagePerBoss: 100,
      trend: 'stable'
    })
  })

  it.each([
    [0, 1, 2],
    [1, 2, 3],
    [0, 2, 4]
  ])(
    'keeps lap totals aligned across the ledger and the chart from %i, %i, %i',
    (a, b, c) => {
      const indices = [a, b, c]
      const damage = {
        data: indices.map((loop) => ({ loop, Boss: 10 })),
        bosses: ['Boss']
      }
      const raw = Object.fromEntries(
        indices.map((key, index) => [key, { bosses: 4 + index, primes: 1 }])
      )
      const tokens = buildLoopTokenData(raw, c)
      const model = buildDamageLoopModel(damage)
      const chart = buildDashboardLoopAggregates(
        model.processed,
        model.bosses,
        model.primeStatus,
        tokens
      )
      expect(chart.map((row) => [row.loopIndex, row.totalTokens])).toEqual(
        buildLapLedger(damage, raw).map((row) => [row.lap, row.tokens])
      )
      expect(chart.map((row) => row.totalTokens)).toEqual([5, 6, 7])
    }
  )

  it('keeps the season numbering for a selection that omits the first lap', () => {
    const display = lapNumbering([2, 0, 4])
    const tokens = buildLoopTokenData(
      { 2: { bosses: 1, primes: 1 } },
      4,
      display
    )
    expect(tokens.map((row) => row.loop)).toEqual([2])
    const levels = buildLoopTokenDataBySet(
      { 2: { total: 2, L1: 2 } },
      4,
      display
    )
    expect(levels?.chartData.map((row) => row.lap)).toEqual([2])
  })

  it('keeps prime damage but counts only main bosses reached, and excludes the aggregate from individual targets', () => {
    const damage = {
      data: [{ loop: 0, Alpha: 90, Guard: 20, 'All Primes': 20 }],
      bosses: ['Alpha', 'Guard', 'All Primes'],
      detailedData: [
        { bossName: 'Alpha', isPrime: false, totalDamage: 900, loop: 0 },
        { bossName: 'Guard', isPrime: true, totalDamage: 200, loop: 0 }
      ]
    }
    const model = buildDamageLoopModel(damage)
    const chart = buildDashboardLoopAggregates(
      model.processed,
      model.bosses,
      model.primeStatus,
      []
    )
    expect(buildLapLedger(damage, {}).at(0)).toMatchObject({
      bossesHit: 1,
      bossesInLap: 1,
      totalDamage: 1100
    })
    expect(chart.at(0)?.bosses.map((row) => row.name)).toEqual([
      'Alpha',
      'Guard'
    ])
    expect(chart.at(0)?.totalAvgDamage).toBe(110)
  })

  it('builds stacked token data with ordered Legendary and Mythic levels', () => {
    expect(
      buildLoopTokenDataBySet({ 0: { total: 4, M1: 1, L2: 2, L1: 1 } }, 0)
    ).toEqual({
      levelKeys: ['L1', 'L2', 'M1'],
      chartData: [{ lap: 1, actualLoop: 0, total: 4, L1: 1, L2: 2, M1: 1 }]
    })
  })
})
