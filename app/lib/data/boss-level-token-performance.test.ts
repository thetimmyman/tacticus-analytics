import { describe, expect, it, vi } from 'vitest'
import type { TokenPerformanceData } from '@/app/lib/boss-assignments/token-performance-types'
import {
  materializeBossLevelTokenPerformance,
  getBossLevelTokenPerformance
} from './boss-level-token-performance'

const solver = vi.hoisted(() => ({ init: vi.fn(), batch: vi.fn() }))
vi.mock('@/app/lib/boss-assignments/init-node-solver', () => ({
  initNodeSolver: solver.init
}))
vi.mock('@tacticus/solver-core/wasmLoader', () => ({
  plannerBatch: (name: string) =>
    name === 'token_performance' ? solver.batch : null
}))
vi.mock('@/app/lib/data/boss-hp', () => ({
  getAllBossHp: async () => ({}),
  lookupBossHpByName: () => 5000
}))
vi.mock('@/app/lib/data/prime-boss-hp', () => ({
  lookupPrimeBossHp: () => 1000
}))
vi.mock('@/app/lib/data/guild-roster', () => ({
  guildRosterQuery: async () => ({ data: [{ display_name: 'Synthetic' }] })
}))
vi.mock('@/app/lib/loki/season-configs', () => ({
  getSeasonConfigById: () => ({ bosses: [] }),
  getSeasonConfigIdForOffset: () => ({ id: 1 })
}))
vi.mock('@/app/lib/dashboard/skipped-primes', () => ({
  getSkippedPrimeEncounters: async () => new Set()
}))
vi.mock('@/app/lib/db', () => ({
  db: async () => ({
    from: (table: string) => {
      const query = {
        select: () => query,
        eq: () => query,
        gt: () => query,
        in: () => (table === 'boss_target_tokens' ? { data: [] } : query),
        order: () => ({ data: attacks })
      }
      return query
    }
  })
}))

function hit(
  damageDealt: number,
  remainingHp: number,
  loopIndex: number | null,
  encounterId = 0,
  displayName = 'Synthetic'
) {
  return {
    displayName,
    Name: 'SyntheticBoss',
    damageDealt,
    remainingHp,
    maxHp: 1000,
    loopIndex,
    encounterId
  }
}
const attacks = [
  hit(600, 100, 0),
  hit(400, 0, 1),
  hit(600, 0, 1),
  hit(700, 0, null),
  hit(100, 100, 0, 1),
  hit(150, 0, 1, 1),
  hit(200, 0, 1, 1),
  hit(300, 100, 0, 1, 'Former'),
  hit(500, 0, 0, 2)
]
const calculate = (includePerLoop = true) =>
  getBossLevelTokenPerformance({
    guildCode: 'TESTGUILD',
    season: '1',
    bossName: 'SyntheticBoss',
    level: 'L1',
    includePerLoop
  })

describe('boss heatmap', () => {
  it('omits loop buckets by default and rejects impossible counts', async () => {
    solver.batch.mockClear()
    solver.init.mockResolvedValue(true)
    solver.batch.mockReturnValueOnce(Float64Array.of(1900, 5, 300, 2, 0, 0))
    const result = await calculate(false)
    expect(solver.batch.mock.calls[0]?.[2]).toBe(0)
    expect(result.Synthetic?.Main_L1).toMatchObject({
      actualDamage: 1900,
      tokensSpent: 3
    })
    expect(result.Synthetic?.Main_L1).not.toHaveProperty('perLoop')
  })
  it('batches encounters once and matches the fallback for player and guild sweep floors', async () => {
    solver.batch.mockClear()
    solver.init.mockResolvedValue(false)
    const expected = await calculate()
    expect(Object.keys(expected)).toEqual(['Synthetic'])
    expect(expected.Synthetic?.Main_L1).toMatchObject({
      actualDamage: 1900,
      tokensSpent: 3,
      perLoop: { 0: { actualDamage: 600 }, 1: { actualDamage: 600 } }
    })
    expect(expected.Synthetic?.Prime1_L1).toMatchObject({
      actualDamage: 300,
      tokensSpent: 2,
      perLoop: { 1: { actualDamage: 200 } }
    })
    expect(expected.Synthetic?.Prime2_L1).toBeUndefined()
    solver.init.mockResolvedValue(true)
    solver.batch.mockReturnValueOnce(
      Float64Array.from(
        [
          [1900, 3],
          [300, 2],
          [0, 0],
          [600, 1],
          [600, 1],
          [100, 1],
          [200, 1],
          [0, 0]
        ].flat()
      )
    )
    expect(await calculate()).toEqual(expected)
    expect(solver.batch).toHaveBeenCalledExactlyOnceWith(
      Float64Array.from(
        [
          [0, 0, 600, 0],
          [0, 1, 400, 1],
          [0, 1, 600, 1],
          [0, -1, 700, 1],
          [1, 2, 100, 0],
          [1, 3, 150, 1],
          [1, 3, 200, 1],
          [2, 4, 500, 1]
        ].flat()
      ),
      Float64Array.of(600, 200, 0),
      5
    )
    solver.batch.mockReturnValueOnce(Float64Array.of(9))
    expect(await calculate()).toEqual(expected)
    solver.batch.mockImplementationOnce(() => {
      throw new Error('trap')
    })
    expect(await calculate()).toEqual(expected)
  })
})

describe('materializeBossLevelTokenPerformance', () => {
  it('materializes reserved display names and encounter keys as own data properties', () => {
    const entry: TokenPerformanceData[string][string] = {
      score: 1,
      tier: 'per_boss',
      tokensSpent: 1,
      expectedTokens: 1,
      actualDamage: 100,
      expectedDamage: 100
    }
    const players = new Map<
      string,
      ReadonlyMap<string, TokenPerformanceData[string][string]>
    >([
      ['__proto__', new Map([['constructor', entry]])],
      ['constructor', new Map([['__proto__', entry]])]
    ])

    const result = materializeBossLevelTokenPerformance(players)

    expect(Object.hasOwn(result, '__proto__')).toBe(true)
    expect(Object.hasOwn(result, 'constructor')).toBe(true)
    expect(Object.hasOwn(result['__proto__']!, 'constructor')).toBe(true)
    expect(Object.hasOwn(result['constructor']!, '__proto__')).toBe(true)
    expect(({} as Record<string, unknown>)['tokensSpent']).toBeUndefined()
    expect(JSON.parse(JSON.stringify(result))).toEqual(result)
  })
})
