import { afterEach, expect, it, vi } from 'vitest'
import { registerWasmSolver } from '@tacticus/solver-core/wasmLoader'
import { getGuildPerBossActualTokens } from '@/app/lib/data/guild-per-boss-actual-tokens'

const { query, init, prime } = vi.hoisted(() => ({
  query: vi.fn(),
  init: vi.fn(async () => true),
  prime: vi.fn(() => 900)
}))
vi.mock('@/app/lib/db', () => ({ db: async () => ({}) }))
vi.mock('@/app/lib/data/battle-rows', () => ({ buildBattleRowsQuery: query }))
vi.mock('@/app/lib/boss-assignments/init-node-solver', () => ({
  initNodeSolver: init
}))
vi.mock('@/app/lib/data/boss-hp', () => ({
  getAllBossHp: async () => ({ byBossName: { Alpha_L1: 600, Beta_L1: 300 } })
}))
vi.mock('@/app/lib/data/prime-boss-hp', () => ({ lookupPrimeBossHp: prime }))
vi.mock('@/app/lib/loki/season-configs', () => ({
  SEASON_ROTATION: ['synthetic'],
  getSeasonConfigForSeasonNumber: () => ({
    bosses: [{ boss_type: 'Alpha', rarity: 'Mythic', set: 4, encounter_id: 2 }]
  })
}))

const hit = {
  Name: 'Alpha',
  Season: '09',
  rarity: 'Legendary',
  set: 0,
  encounterId: 0,
  damageDealt: 50,
  remainingHp: 0,
  maxHp: 100
}
const primeHit = {
  ...hit,
  Name: 'Prime',
  rarity: 'Mythic',
  set: 4,
  encounterId: 2,
  remainingHp: 1
}
const read = () => getGuildPerBossActualTokens('synthetic')
afterEach(() => {
  registerWasmSolver(null)
  vi.clearAllMocks()
})

it('indexes rotation slots once and selects the first exact season before excluding sweeps', async () => {
  const rows = [
    hit,
    { ...hit, Name: 'Beta' },
    { ...hit, Name: 'Beta', Season: '10', remainingHp: 1 },
    { ...hit, Season: '9', remainingHp: 1 },
    { ...hit, Name: 'No HP' },
    ...Array.from({ length: 9993 }, () => primeHit),
    { ...hit, damageDealt: 100 },
    { ...hit, remainingHp: 1 }
  ]
  query.mockResolvedValue({ data: rows })
  const expected = await read()
  expect(expected).toEqual({
    Alpha__Mythic__5__2: { season: '09', tokensToKill: 18, sampleCount: 9993 },
    Alpha__Legendary__1__0: { season: '09', tokensToKill: 8, sampleCount: 2 }
  })
  prime.mockClear()
  const boss_actuals = vi.fn((_rows: Float64Array, _hp: Float64Array) =>
    Float64Array.of(9999, 2, 18, 9993, 0, 8, 2)
  )
  registerWasmSolver({ solve_raid_assignments_json: String, boss_actuals })
  expect(Object.entries(await read())).toEqual(Object.entries(expected))
  expect(boss_actuals).toHaveBeenCalledOnce()
  expect(prime).toHaveBeenCalledOnce()
  expect(prime).toHaveBeenCalledWith('Alpha', 'M5', {}, 2)
  const [rowsIn, hp] = boss_actuals.mock.calls[0]!
  expect(hp).toEqual(Float64Array.of(600, 300, 900))
  expect(rowsIn.length).toBe(9999 * 5)
  expect(rowsIn.slice(15, 20)).toEqual(Float64Array.of(0, 2, 50, 1, 100))
  expect(query).toHaveBeenCalledWith(
    {},
    expect.objectContaining({
      scope: { guild: 'synthetic' },
      encounters: 'main-and-primes'
    })
  )
})

it('skips small inputs and falls back on nonfinite data, malformed output or traps', async () => {
  const boss_actuals = vi.fn(() => Float64Array.of(1024, 0, 6, 1024))
  registerWasmSolver({ solve_raid_assignments_json: String, boss_actuals })
  query.mockResolvedValue({ data: [primeHit] })
  expect(await read()).toEqual({
    Alpha__Mythic__5__2: { season: '09', tokensToKill: 18, sampleCount: 1 }
  })
  expect(init).not.toHaveBeenCalled()
  const rows = Array.from({ length: 1024 }, () => ({
    ...hit,
    damageDealt: 100
  }))
  query.mockResolvedValue({
    data: [...rows, { ...hit, remainingHp: 1, damageDealt: NaN }]
  })
  expect(await read()).toEqual({})
  expect(boss_actuals).not.toHaveBeenCalled()
  query.mockResolvedValue({ data: rows })
  const expected = {
    Alpha__Legendary__1__0: { season: '09', tokensToKill: 6, sampleCount: 1024 }
  }
  for (const result of [
    [],
    [1024, 1, 6, 1],
    [1024, 0, Infinity, 1],
    [1024, 0, 1, NaN],
    [1024, 0, 1, 1025],
    [1024, 0, 1, 2, 0, 2, 4]
  ]) {
    boss_actuals.mockReturnValueOnce(Float64Array.from(result))
    expect(await read()).toEqual(expected)
  }
  boss_actuals.mockImplementationOnce(() => {
    throw new Error('trap')
  })
  expect(await read()).toEqual(expected)
  expect(boss_actuals).toHaveBeenCalledTimes(7)
})
