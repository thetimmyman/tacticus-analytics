import { afterEach, expect, it, vi } from 'vitest'
import type { TypedSupabaseClient } from '@tacticus/app-core/types'
import { getAchievementEvaluation } from './evaluate'
import { evaluateAndPersistAchievements } from './persist'

const batch = vi.hoisted(() => vi.fn())
vi.mock('../boss-assignments/init-node-solver', () => ({
  initNodeSolver: async () => true
}))
vi.mock('@tacticus/solver-core/wasmLoader', () => ({
  plannerBatch: () => batch
}))
vi.mock('@/app/lib/logging', () => ({
  createComponentLogger: () => ({ info: vi.fn(), warn: vi.fn() })
}))
const discord = vi.hoisted(() => vi.fn())
vi.mock('@/app/lib/auth/verified-player-authority', () => ({
  resolveVerifiedDiscordIdentities: discord,
  findVerifiedDiscordForMapping: () => null
}))
afterEach(() => {
  vi.restoreAllMocks()
  batch.mockReset()
})

const player = {
  playerId: 'sample',
  guildCode: 'current',
  displayName: 'Example'
}
function fixture(rows: unknown[]) {
  const rpc = vi.fn(async (_name: string) => ({ data: [] }))
  const upsert = vi.fn(async () => ({ error: null }))
  const members = ['first', 'second'].map((id) => ({
    player_id: id,
    user_id: id
  }))
  const raidFilter = vi.fn().mockReturnThis()
  const db = {
    rpc,
    from(table: string) {
      return {
        data:
          table === 'player_mapping'
            ? members
            : table === 'EOT_GR_data'
              ? rows
              : [],
        select() {
          return this
        },
        eq: table === 'EOT_GR_data' ? raidFilter : vi.fn().mockReturnThis(),
        order() {
          return this
        },
        in() {
          return this
        },
        or() {
          return this
        },
        upsert
      }
    }
  } as unknown as TypedSupabaseClient
  return { db, rpc, upsert, raidFilter }
}

it('passes strictness on to the Discord lookup', async () => {
  const { db } = fixture([])
  const linked = { ...player, mappingId: 1, userId: 'u', discordUserId: 'd' }
  discord.mockResolvedValue([])
  for (const strict of [true, false])
    await getAchievementEvaluation(db, player.playerId, linked, {
      includeVotlwAwards: false,
      strict
    })
  expect(discord.mock.calls.map((call) => call[2])).toEqual([
    { strict: true },
    { strict: false }
  ])
})

it('reads each lifetime season and parses each start once across guilds', async () => {
  const startedOn = '2025-01-02T02:00:00+02:00'
  let reads = 0
  const rows = Array.from({ length: 1000 }, (_, i) => ({
    startedOn,
    Guild: i % 2 ? 'previous' : 'current',
    get Season() {
      reads++
      return i % 2 ? 'A' : 'B'
    },
    damageDealt: 1
  }))
  const { db, raidFilter, rpc } = fixture(rows)
  const parse = vi.spyOn(Date, 'parse')
  const { stats } = await getAchievementEvaluation(db, player.playerId, player)
  expect(stats).toMatchObject({
    totalDamage: 1000,
    maxSeasonDamage: 500,
    activeDaysAllTime: 1
  })
  expect(raidFilter.mock.calls).toEqual([['userId', player.playerId]])
  expect(rpc.mock.calls).toEqual(
    ['B', 'A'].map((p_season) => [
      'get_votlw_set_winners',
      expect.objectContaining({ p_season })
    ])
  )
  expect([parse.mock.calls.length, reads]).toEqual([1000, 1000])
})

it('keeps UTC days, starts only for recency, exact thresholds and independent kill attribution', async () => {
  vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2025-01-15T00:00:00Z'))
  const hit = {
    Season: 'S',
    damageType: 'Battle',
    damageDealt: 100,
    maxHp: 100,
    remainingHp: 0,
    encounterType: 'Prime',
    encounterId: 0,
    encounterIndex: 1,
    completedOn: '2025-01-04T00:00:00Z'
  }
  const { db } = fixture([
    { ...hit, startedOn: '2025-01-01T01:00:00+01:00' },
    { ...hit, startedOn: '2024-12-31T23:59:59.999Z', remainingHp: 5 },
    { ...hit, startedOn: null, remainingHp: null },
    {
      ...hit,
      startedOn: 'invalid',
      completedOn: '2025-01-05',
      remainingHp: 5.001
    },
    {
      ...hit,
      startedOn: '',
      completedOn: '2025-01-06',
      Season: null,
      damageDealt: null,
      damageType: 'Bomb',
      encounterId: null,
      encounterType: 'prime'
    },
    {
      ...hit,
      startedOn: '2025-01-16T00:00:00Z',
      Season: '',
      damageType: 'Bomb',
      remainingHp: 1,
      maxHp: 0
    }
  ])
  const { stats } = await getAchievementEvaluation(
    db,
    player.playerId,
    player,
    { includeVotlwAwards: false }
  )
  expect(stats).toMatchObject({
    seasonCount: 1,
    submissionCount: 6,
    battleTokenCount: 4,
    bombCount: 2,
    totalDamage: 500,
    maxSeasonDamage: 400,
    maxSeasonSubmissions: 4,
    bestHit: 100,
    bestBomb: 100,
    killCount: 2,
    primeKills: 2,
    sideBossKills: 1,
    maxSweepsInSeason: 1,
    perfectHits: 1,
    nearMisses: 1,
    activeDaysAllTime: 4,
    maxActiveDaysInSeason: 3,
    recentSubmissionCount: 2
  })
  expect(batch).not.toHaveBeenCalled()
})

it('persists in member order after a trap and isolates a failed write without award reads', async () => {
  const { db, upsert, rpc } = fixture(
    Array(256).fill({ Season: 'S', damageType: 'Battle', damageDealt: 100 })
  )
  batch
    .mockImplementationOnce(() => {
      throw new Error('trap')
    })
    .mockReturnValue(new Float64Array(16))
  upsert.mockRejectedValueOnce(new Error('write failed'))
  await evaluateAndPersistAchievements(db, 'current')
  expect(batch).toHaveBeenCalledTimes(2)
  expect(rpc.mock.calls.map(([name]) => name)).toEqual([
    'get_achievement_inputs'
  ])
  expect(upsert.mock.calls).toEqual(
    ['first', 'second'].map((user_id) => [
      expect.arrayContaining([expect.objectContaining({ user_id })]),
      { onConflict: 'user_id,achievement_key', ignoreDuplicates: true }
    ])
  )
})

it('checks cancellation before writing computed unlocks', async () => {
  const controller = new AbortController()
  const { db, upsert } = fixture(Array(256).fill({ Season: 'S' }))
  batch.mockImplementation(() => {
    controller.abort()
    return null
  })
  await expect(
    evaluateAndPersistAchievements(db, 'current', { signal: controller.signal })
  ).rejects.toMatchObject({ name: 'AbortError' })
  expect(upsert).not.toHaveBeenCalled()
})

it('supplies one numeric batch for the player and leaves awards disabled when requested', async () => {
  const { db, rpc } = fixture(
    Array(256).fill({
      Season: 'S',
      startedOn: null,
      completedOn: '1970-01-01',
      damageType: 'Battle',
      damageDealt: 100,
      remainingHp: 0,
      maxHp: 100,
      encounterId: 1,
      encounterType: 'Prime'
    })
  )
  batch.mockReturnValue(
    Float64Array.of(
      256,
      0,
      25600,
      100,
      0,
      25600,
      256,
      256,
      256,
      256,
      256,
      256,
      0,
      1,
      1,
      0
    )
  )
  const { stats } = await getAchievementEvaluation(
    db,
    player.playerId,
    player,
    { includeVotlwAwards: false }
  )
  expect(batch).toHaveBeenCalledTimes(1)
  const [packed, seasons] = batch.mock.calls[0]!
  expect(seasons).toBe(1)
  expect(packed).toHaveLength(256 * 6)
  expect(packed.slice(0, 6)).toEqual(Float64Array.of(1, 0, 100, 0, 100, 13))
  expect(stats).toMatchObject({
    maxSeasonDamage: 25600,
    perfectHits: 256,
    activeDaysAllTime: 1,
    recentSubmissionCount: 0
  })
  expect(rpc).not.toHaveBeenCalled()
})

it('stops strict refresh on the first failed write', async () => {
  const { db, upsert } = fixture(Array(256).fill({ Season: 'S' }))
  upsert.mockRejectedValueOnce(new Error('write failed'))
  await expect(
    evaluateAndPersistAchievements(db, 'current', { strict: true })
  ).rejects.toThrow('write failed')
  expect(upsert).toHaveBeenCalledTimes(1)
})
