import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  getGuildTokenPerformance,
  type DamageRow
} from '@/app/lib/data/guild-token-performance'

const io = vi.hoisted(() => ({
  db: vi.fn(() => {
    throw new Error('Unexpected database access')
  }),
  bossHp: vi.fn(() => {
    throw new Error('Unexpected boss HP load')
  }),
  fetch: vi.fn(() => {
    throw new Error('Unexpected network access')
  })
}))

vi.mock('@/app/lib/db', () => ({ db: io.db }))
vi.mock('@/app/lib/data/boss-hp', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/app/lib/data/boss-hp')>()),
  getAllBossHp: io.bossHp
}))

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubGlobal('fetch', io.fetch)
})

afterEach(() => {
  try {
    expect(io.db).not.toHaveBeenCalled()
    expect(io.bossHp).not.toHaveBeenCalled()
    expect(io.fetch).not.toHaveBeenCalled()
  } finally {
    vi.unstubAllGlobals()
  }
})

const firstAttack: DamageRow = {
  displayName: 'Synthetic Twin',
  userId: 'SYN-PERF-A',
  Name: 'Riptide',
  set: 0,
  damageDealt: 1000000,
  remainingHp: 4000000,
  maxHp: 5000000,
  Season: '101',
  rarity: 'Legendary',
  loopIndex: 0,
  encounterId: 0
}

const secondAttack: DamageRow = {
  ...firstAttack,
  userId: 'SYN-PERF-B',
  damageDealt: 2000000,
  remainingHp: 2000000
}

function calculate(
  damageData: DamageRow[],
  currentNames: string[],
  includeHistoricalPlayers = false
) {
  return getGuildTokenPerformance('SYN-PERF', {
    seasonOverride: '101',
    includePerLoop: true,
    includeHistoricalPlayers,
    prefetched: {
      damageData,
      mostRecentSeasonPerBoss: { Riptide: '101' },
      bossHpData: { byBossName: { Riptide_L1: 5000000 } },
      activeCurrentPlayers: new Set(currentNames),
      officerTargetsByBossKey: { Riptide_L1_0: 4 }
    }
  })
}

describe('current-roster token performance uses stable player identity', () => {
  it('retains the canonical ID-keyed historical option and unchanged score math', async () => {
    const performance = await calculate(
      [firstAttack, secondAttack],
      ['synthetic twin'],
      true
    )

    expect(Object.keys(performance).sort()).toEqual([
      'SYN-PERF-A',
      'SYN-PERF-B'
    ])
    expect(performance['SYN-PERF-A']?.Riptide_L1).toMatchObject({
      playerId: 'SYN-PERF-A',
      tokensSpent: 1,
      actualDamage: 1000000,
      expectedDamage: 1250000,
      score: 0.8,
      tier: 'officer_target'
    })
    expect(performance['SYN-PERF-B']?.Riptide_L1).toMatchObject({
      playerId: 'SYN-PERF-B',
      tokensSpent: 1,
      actualDamage: 2000000,
      expectedDamage: 1250000,
      score: 1.6,
      tier: 'officer_target'
    })
  })
})

describe('Assignment report completeness', () => {
  const supplied = {
    bossHpData: { byBossName: { Riptide_L1: 5000000 } },
    mostRecentSeasonPerBoss: {},
    activeCurrentPlayers: new Set(['synthetic twin']),
    officerTargetsByBossKey: { Riptide_L1_0: 4 }
  }
  it('keeps an interrupted battle read separate from a season with no rows', async () => {
    const read = (damageData: DamageRow[] | null) =>
      getGuildTokenPerformance('SYN-PERF', {
        seasonOverride: '101',
        throwOnReadFailure: true,
        prefetched: { ...supplied, damageData }
      })
    await expect(read([])).resolves.toEqual({})
    await expect(read(null)).rejects.toThrow(/battles/i)
  })
  it('preserves the fallback for the queue', async () => {
    await expect(
      getGuildTokenPerformance('SYN-PERF', {
        seasonOverride: '101',
        prefetched: { ...supplied, damageData: null }
      })
    ).resolves.toEqual({})
  })
})

const native = vi.hoisted(() => ({
  init: vi.fn(async () => true),
  totals: vi.fn<() => Float64Array>()
}))
vi.mock('@/app/lib/boss-assignments/init-node-solver', () => ({
  initNodeSolver: native.init
}))
vi.mock('@tacticus/solver-core/wasmLoader', () => ({
  plannerBatch: (name: string) =>
    name === 'token_performance' ? native.totals : null
}))

it('batches all players once, including zero hits, unknown loops and tied sweeps', async () => {
  const rows = [
    { ...firstAttack, damageDealt: 0 },
    { ...secondAttack, loopIndex: null },
    { ...firstAttack, remainingHp: 0 },
    { ...secondAttack, remainingHp: 0, loopIndex: 1 },
    { ...secondAttack, remainingHp: 0, damageDealt: 1999999 }
  ]
  native.totals.mockReturnValueOnce(
    Float64Array.of(1000000, 2, 4000000, 2, 1000000, 2, 2000000, 1, 0, 0)
  )
  const result = await calculate(rows, [], true)
  expect(native.totals).toHaveBeenCalledExactlyOnceWith(
    Float64Array.of(
      0,
      0,
      0,
      0,
      1,
      -1,
      2000000,
      0,
      0,
      0,
      1000000,
      1,
      1,
      1,
      2000000,
      1,
      1,
      2,
      1999999,
      1
    ),
    Float64Array.of(1000000, 1000000),
    3
  )
  expect(result['SYN-PERF-A']?.Riptide_L1?.perLoop?.[0]).toMatchObject({
    actualDamage: 1000000,
    tokensSpent: 2
  })
  expect(result['SYN-PERF-B']?.Riptide_L1).toMatchObject({
    actualDamage: 4000000,
    tokensSpent: 2,
    perLoop: { 1: { tokensSpent: 1 } }
  })
  for (const invalid of [
    Float64Array.of(1),
    new Float64Array(10),
    Float64Array.of(1, 1, 2, 1, 0, 0, 0, 0, NaN, 0),
    Float64Array.of(1, 1, 2, 1, 0, 0, 0, 0, 1, 0.5)
  ]) {
    native.totals.mockReturnValueOnce(invalid)
    expect(await calculate(rows, [], true)).toEqual(result)
  }
  native.totals.mockImplementationOnce(() => {
    throw new Error('trap')
  })
  expect(await calculate(rows, [], true)).toEqual(result)
})

it('skips solver startup for empty and filtered seasons', async () => {
  expect(await calculate([], [], true)).toEqual({})
  expect(
    await calculate([{ ...firstAttack, Season: '100' }], [], true)
  ).toEqual({})
  expect(native.init).not.toHaveBeenCalled()
})

it('classifies each ordinary guild hit once and retains a zero score without a solver', async () => {
  let checks = 0
  const rows = Array.from({ length: 100 }, () => ({
    ...firstAttack,
    damageDealt: 0,
    get remainingHp() {
      checks++
      return 1
    }
  }))
  native.init.mockResolvedValueOnce(false)
  const result = await calculate(rows, [], true)
  expect(checks).toBe(rows.length)
  expect(native.totals).not.toHaveBeenCalled()
  expect(result['SYN-PERF-A']?.Riptide_L1).toMatchObject({
    score: 0,
    tokensSpent: 100,
    actualDamage: 0,
    perLoop: { 0: { score: 0, tokensSpent: 100 } }
  })
})
