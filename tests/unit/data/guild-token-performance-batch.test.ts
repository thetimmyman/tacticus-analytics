import { beforeEach, expect, it, vi } from 'vitest'
import type { SolverWasmModule } from '@tacticus/solver-core/wasmLoader'
import {
  getGuildTokenPerformance,
  type DamageRow
} from '@/app/lib/data/guild-token-performance'

const solver = vi.hoisted(() => ({
  run: vi.fn<NonNullable<SolverWasmModule['guild_token_performance']>>(),
  available: false,
  query: vi.fn()
}))
vi.mock('@/app/lib/boss-assignments/init-node-solver', () => ({
  initNodeSolver: async () => solver.available
}))
vi.mock('@tacticus/solver-core/wasmLoader', () => ({
  plannerBatch: (name: string) =>
    name === 'guild_token_performance' ? solver.run : null
}))
vi.mock('@/app/lib/db', () => ({
  db: async () => ({})
}))
vi.mock('@/app/lib/data/battle-rows', () => ({
  buildBattleRowsQuery: solver.query
}))

const hit: DamageRow = {
  displayName: 'Synthetic Member',
  userId: ' SYN-GUILD-A ',
  Name: 'Alpha',
  Season: '09',
  rarity: 'Legendary',
  set: 0,
  encounterId: 0,
  damageDealt: 25,
  remainingHp: 100,
  maxHp: 200,
  loopIndex: 1
}
const prime = { ...hit, Name: 'Side', encounterId: 1, maxHp: 100 }
const history: DamageRow[] = [
  { ...prime, Season: '9', maxHp: 9900 },
  { ...prime, remainingHp: 0, maxHp: 150 },
  { ...prime, remainingHp: 0, damageDealt: 24, loopIndex: 2 },
  prime,
  { ...hit, damageDealt: 0 },
  ...Array.from({ length: 1024 }, () => ({
    ...hit,
    displayName: null,
    Name: 'Beta'
  }))
]
const valid = Float64Array.from(
  [
    [150, 1, 6, 6, 1],
    [500, 1, 0, 8, 1024],
    [200, 1024, 8, 8, 1024],
    [50, 2, 0, 1],
    [50, 2, 0, 0, 0, 1]
  ].flat()
)
function read(damageData: DamageRow[]) {
  return getGuildTokenPerformance('SYN-GUILD', {
    includeHistoricalPlayers: true,
    includePrimes: true,
    includePerLoop: true,
    throwOnReadFailure: true,
    prefetched: {
      damageData,
      mostRecentSeasonPerBoss: { Alpha: '09', Side: '09', Beta: '09' },
      bossHpData: { byBossName: { Alpha_L1: 500, Beta_L1: 200 } },
      officerTargetsByBossKey: {}
    }
  })
}
beforeEach(() => {
  solver.available = false
  solver.run.mockReset()
  solver.query.mockReset()
})

it('shares one baseline and totals call across anonymous hits, prime peaks and player loops', async () => {
  const expected = await read(history)
  expect(expected['SYN-GUILD-A']).toMatchObject({
    Side_L1: {
      tier: 'per_boss',
      expectedTokens: 6,
      tokensSpent: 2,
      actualDamage: 50,
      perLoop: { 1: { tokensSpent: 2, score: 1 } }
    },
    Alpha_L1: { tier: 'rarity_set_guild', expectedTokens: 8, score: 0 }
  })
  solver.available = true
  solver.run.mockReturnValueOnce(valid)
  let classified = 0
  const rows = history.map((row) => ({
    ...row,
    get remainingHp() {
      classified++
      return row.remainingHp
    }
  }))
  expect(await read(rows)).toStrictEqual(expected)
  expect(classified).toBe(1028)
  expect(solver.query).not.toHaveBeenCalled()
  expect(solver.run).toHaveBeenCalledOnce()
  const [hits, slots, players, bosses, loops] = solver.run.mock.calls[0]!
  expect(hits).toHaveLength(1028 * 4)
  expect(hits.slice(0, 12)).toEqual(
    Float64Array.of(0, 150, 25, 1, 0, 100, 24, 1, 0, 100, 25, 0)
  )
  expect(slots).toEqual(Float64Array.of(1, 0, 0, 0, 0, 500, 0, 0, 0, 200, 0, 0))
  expect(players).toEqual(
    Float64Array.of(0, 0, 25, 1, 0, 1, 24, 1, 0, 0, 25, 0, 1, 2, 0, 0)
  )
  expect(bosses).toEqual(Uint32Array.of(0, 1))
  expect(loops).toBe(3)
})

it('replays the baseline without duplicating players on traps or bad output', async () => {
  const expected = await read(history)
  solver.available = true
  solver.run.mockImplementationOnce(() => {
    throw new Error('trap')
  })
  expect(await read(history)).toStrictEqual(expected)
  const changed = (index: number, value: number) => {
    const copy = valid.slice()
    copy[index] = value
    return copy
  }
  for (const invalid of [
    valid.subarray(1),
    changed(0, NaN),
    changed(1, 2),
    changed(2, 0),
    changed(3, -1),
    changed(4, 0.5),
    changed(5, 900),
    changed(16, 0),
    changed(19, Infinity),
    changed(20, 4),
    changed(24, 0),
    valid.slice().fill(0, 0, 5)
  ]) {
    solver.run.mockReturnValueOnce(invalid)
    expect(await read(history)).toStrictEqual(expected)
  }
})

it('keeps small, oversized and ambiguous histories on the original path', async () => {
  for (const rows of [
    history.slice(0, 511),
    Array<DamageRow>(10001).fill(hit),
    [...history, { ...prime, Name: 'Alpha' }],
    [...history, { ...hit, set: 5 }],
    [...history, { ...hit, encounterId: -1 }]
  ]) {
    solver.available = false
    const expected = await read(rows)
    solver.available = true
    expect(await read(rows)).toStrictEqual(expected)
  }
  expect(solver.run).not.toHaveBeenCalled()
})

it('uses only cluster rows for baselines and only guild rows for player totals', async () => {
  const guildRows = [hit, { ...hit, remainingHp: 0 }, { ...hit, Name: 'Beta' }]
  const clusterRows = Array<DamageRow>(512).fill({
    ...hit,
    displayName: 'Synthetic Peer',
    userId: 'SYN-CLUSTER-B'
  })
  function compare() {
    solver.query
      .mockResolvedValueOnce({ data: guildRows })
      .mockResolvedValueOnce({ data: clusterRows })
    return getGuildTokenPerformance('SYN-GUILD', {
      seasonOverride: '09',
      compareMode: 'cluster',
      clusterCode: 'SYN-CLUSTER',
      includeHistoricalPlayers: true,
      throwOnReadFailure: true,
      prefetched: {
        mostRecentSeasonPerBoss: {},
        bossHpData: { byBossName: { Alpha_L1: 500, Beta_L1: 200 } },
        officerTargetsByBossKey: { Alpha_L1_0: 3.1 }
      }
    })
  }
  const expected = await compare()
  solver.available = true
  solver.run.mockReturnValueOnce(
    Float64Array.of(500, 512, 20, 20, 512, 50, 2, 25, 1)
  )
  const actual = await compare()
  expect(actual).toStrictEqual(expected)
  expect(Object.keys(actual)).toEqual(['SYN-GUILD-A'])
  expect(Object.keys(actual['SYN-GUILD-A']!)).toEqual(['Alpha_L1'])
  expect(actual['SYN-GUILD-A']!.Alpha_L1).toMatchObject({
    tokensSpent: 2,
    tier: 'officer_target',
    expectedTokens: 4
  })
  expect(solver.run).toHaveBeenCalledOnce()
  const [baseline, slots, players, groups, loops] = solver.run.mock.calls[0]!
  expect(baseline).toHaveLength(512 * 4)
  expect(slots).toEqual(Float64Array.of(0, 500, 0, 0))
  expect(players).toHaveLength(3 * 4)
  expect(groups).toEqual(Uint32Array.of(0, 0xffffffff))
  expect(loops).toBe(0)
})

it('indexes HP once per boss and reads all 300 member targets after packing 2,400 hits', async () => {
  const byBossName: Record<string, number> = {}
  let lookups = 0
  const keys = Array.from({ length: 10 }, (_, stage) => {
    const key = 'Sample_' + (stage < 5 ? 'L' : 'M') + ((stage % 5) + 1)
    Object.defineProperty(byBossName, key, {
      get() {
        lookups++
        return 500
      }
    })
    return key
  })
  const damageData = Array.from({ length: 2400 }, (_, i) => ({
    ...hit,
    Name: 'Sample',
    rarity: i % 10 < 5 ? 'Legendary' : 'Mythic',
    set: i % 5,
    userId: 'SYN-ROSTER-' + (Math.floor(i / 10) % 30)
  }))
  const calculate = () =>
    getGuildTokenPerformance('SYN-GUILD', {
      seasonOverride: '09',
      includeHistoricalPlayers: true,
      throwOnReadFailure: true,
      prefetched: {
        damageData,
        mostRecentSeasonPerBoss: {},
        bossHpData: { byBossName },
        officerTargetsByBossKey: {}
      }
    })
  const expected = await calculate()
  lookups = 0
  solver.available = true
  const output = new Float64Array(10 * 5 + 300 * 2)
  for (let i = 0; i < 10; i++) output.set([500, 240, 20, 20, 240], i * 5)
  for (let i = 0; i < 300; i++) output.set([200, 8], 50 + i * 2)
  solver.run.mockReturnValueOnce(output)
  const result = await calculate()
  expect(result).toStrictEqual(expected)
  expect(lookups).toBe(10)
  expect(solver.run).toHaveBeenCalledOnce()
  const [baseline, slots, players, groups] = solver.run.mock.calls[0]!
  expect(baseline.length).toBe(2400 * 4)
  expect(players.length).toBe(2400 * 4)
  expect(slots.length).toBe(10 * 4)
  expect(groups).toEqual(Uint32Array.from({ length: 300 }, (_, i) => i % 10))
  for (let i = 0; i < 30; i++) {
    const targets = result['SYN-ROSTER-' + i]!
    expect(Object.keys(targets)).toEqual(keys)
    expect(keys.map((key) => targets[key]?.score)).toEqual(Array(10).fill(1))
  }
})
