import { beforeEach, describe, expect, it, vi } from 'vitest'

import { resolvePrimeTargets } from '@/app/lib/briefing/prime-targets'

const mocks = vi.hoisted(() => ({
  db: vi.fn(),
  serviceDb: vi.fn(),
  getTokenUsage: vi.fn(),
  getPersonalTokenAvailability: vi.fn(),
  getPlayerPerformanceSummaryRPC: vi.fn(),
  recordCalculationMetric: vi.fn(),
  getCurrentBossStatus: vi.fn(),
  getGuildSeasonSummary: vi.fn(),
  getCachedPlayerSummary: vi.fn(),
  ensureRotationSnapshot: vi.fn(),
  getAllBossHp: vi.fn(),
  getActiveProgressionConfig: vi.fn(),
  getSkippedPrimeEncounters: vi.fn(),
  getLatestSeason: vi.fn()
}))

vi.mock('@/app/lib/db', () => ({
  db: mocks.db,
  serviceDb: mocks.serviceDb
}))
vi.mock('@/app/lib/data/token-usage', () => ({
  getTokenUsage: mocks.getTokenUsage
}))
vi.mock('@/app/lib/data/token-usage-overlay', () => ({
  getPersonalTokenAvailability: mocks.getPersonalTokenAvailability
}))
vi.mock(
  '@/app/lib/calculations/experimental/player-performance-summary',
  () => ({
    getPlayerPerformanceSummaryRPC: mocks.getPlayerPerformanceSummaryRPC
  })
)
vi.mock('@/app/lib/calculations/metrics', () => ({
  recordCalculationMetric: mocks.recordCalculationMetric
}))
vi.mock('@/app/lib/data/boss-status', () => ({
  getCurrentBossStatus: mocks.getCurrentBossStatus
}))
vi.mock('@/app/lib/data/guild-season-summary', () => ({
  getGuildSeasonSummary: mocks.getGuildSeasonSummary
}))
vi.mock('@/app/lib/dashboard/cached-widgets', () => ({
  getCachedPlayerSummary: mocks.getCachedPlayerSummary
}))
vi.mock('@/app/lib/loki/rotation-cache', () => ({
  ensureRotationSnapshot: mocks.ensureRotationSnapshot
}))
vi.mock('@/app/lib/data/boss-hp', () => ({
  getAllBossHp: mocks.getAllBossHp
}))
vi.mock('@/app/lib/boss-assignments/progression-config', () => ({
  getActiveProgressionConfig: mocks.getActiveProgressionConfig
}))
vi.mock('@/app/lib/dashboard/skipped-primes', () => ({
  getSkippedPrimeEncounters: mocks.getSkippedPrimeEncounters
}))
vi.mock('@/app/lib/data/get-latest-season', () => ({
  getLatestSeason: mocks.getLatestSeason
}))

import { getLandingPageRpcData } from './home-summary-rpc'

describe('getLandingPageRpcData progression degradation', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.db.mockResolvedValue({})

    const guildConfigQuery: Record<string, unknown> = {}
    guildConfigQuery.select = vi.fn(() => guildConfigQuery)
    guildConfigQuery.eq = vi.fn(() => guildConfigQuery)
    guildConfigQuery.maybeSingle = vi.fn().mockResolvedValue({
      data: {
        GR_Ranking: 1,
        GW_Ranking: 2,
        display_name: 'Test Guild',
        guild_tag: 'TEST'
      },
      error: null
    })
    mocks.serviceDb.mockReturnValue({ from: vi.fn(() => guildConfigQuery) })

    mocks.getTokenUsage.mockResolvedValue([
      {
        player_id: 'u1',
        display_name: 'Player One',
        tokens_used: 3,
        max_possible: 6
      }
    ])
    mocks.getPersonalTokenAvailability.mockResolvedValue(undefined)
    mocks.getPlayerPerformanceSummaryRPC.mockResolvedValue([])
    mocks.getGuildSeasonSummary.mockResolvedValue({
      recent_activity: 0,
      total_damage: 0,
      total_battles: 0,
      max_hit: 0,
      boss_kills: 0,
      avg_damage_per_hour: null
    })
    mocks.getCachedPlayerSummary.mockResolvedValue(null)
    mocks.getCurrentBossStatus.mockResolvedValue([
      {
        boss_name: 'Szarekh',
        rarity: 'Legendary',
        set: 2,
        encounter_id: 0,
        max_hp: 1000,
        remaining_hp: 0,
        loop_index: 0,
        completed_on: '2026-08-24T12:00:00Z'
      }
    ])
    mocks.ensureRotationSnapshot.mockResolvedValue({ currentBosses: [] })
    mocks.getAllBossHp.mockResolvedValue({
      legendary: {},
      mythic: {},
      primes: {},
      byBossName: {}
    })
    mocks.getActiveProgressionConfig.mockRejectedValue(
      new Error('No captured progression config')
    )
    mocks.getSkippedPrimeEncounters.mockResolvedValue(new Set())
  })

  it('keeps the last hit point and the exact prime stop boundary for the briefing', async () => {
    const row = {
      rarity: 'Legendary',
      set: 2,
      max_hp: 10000,
      loop_index: 0,
      completed_on: '2026-08-24T12:00:00Z'
    }
    mocks.getCurrentBossStatus.mockResolvedValueOnce([
      { ...row, boss_name: 'Magnus', encounter_id: 0, remaining_hp: 1 },
      { ...row, boss_name: 'First prime', encounter_id: 1, remaining_hp: 2501 },
      { ...row, boss_name: 'Second prime', encounter_id: 2, remaining_hp: 700 }
    ])
    const result = await getLandingPageRpcData(
      {
        guild_code: 'TEST',
        user_id: 'u1',
        display_name: 'Player One',
        cluster_code: null,
        api_key_last_verified: null
      } as never,
      '104'
    )
    expect(result.currentBoss?.hpPercentage).toBeCloseTo(0.01)
    const targets = resolvePrimeTargets(result.primeBosses, {
      side1Behaviour: 'threshold',
      side2Behaviour: 'threshold',
      side1ThresholdHpPct: 25,
      side2ThresholdHpPct: 7
    })
    expect(targets).toHaveLength(1)
    expect(targets[0]).toMatchObject({
      encounterId: 1,
      hpPercentage: 25.01,
      thresholdHpPct: 25
    })
  })

  describe('personal tokens', () => {
    const usage = (player_id: string, tokens_used: number) => ({
      player_id,
      display_name: 'SameName',
      tokens_used,
      max_possible: 6
    })
    const load = (player_id: string) =>
      getLandingPageRpcData(
        {
          guild_code: 'TEST',
          user_id: 'auth-user',
          player_id,
          display_name: 'SameName',
          cluster_code: null,
          api_key_last_verified: null
        } as never,
        '104'
      )

    it('come from the caller’s player ID, not from a namesake listed first', async () => {
      mocks.getTokenUsage.mockResolvedValue([
        usage('player-other', 9),
        usage('player-own', 4)
      ])
      mocks.getPersonalTokenAvailability.mockResolvedValue({
        tokensAvailable: 1,
        bombsAvailable: 0
      })

      const result = await load('player-own')

      expect(mocks.getTokenUsage).toHaveBeenCalledTimes(1)
      expect(mocks.getPersonalTokenAvailability).toHaveBeenCalledWith(
        mocks.getTokenUsage.mock.calls[0]![2],
        'TEST',
        usage('player-own', 4)
      )
      expect(result.personalStats.tokensUsed).toBe(4)
      expect(result.tokenData?.guildRaid.current).toBe(1)
    })

    it('does not attach erased history or ambiguous split rows to a current identity', async () => {
      const own = 'player-own'
      const erased = '[DELETED_USER_1770000000000]'
      mocks.getTokenUsage.mockResolvedValue([
        { ...usage(own, 9), display_name: erased },
        usage(own, 4)
      ])
      mocks.getPersonalTokenAvailability.mockResolvedValue({
        tokensAvailable: 1,
        bombsAvailable: 0
      })
      const current = await load(own)
      expect(current.personalStats.tokensUsed).toBe(4)
      expect(current.tokenData?.guildRaid.current).toBe(1)

      mocks.getTokenUsage.mockResolvedValue([
        usage(own, 4),
        { ...usage(own, 9), display_name: 'Earlier name' }
      ])
      const ambiguous = await load(own)
      expect(ambiguous.personalStats.tokensUsed).toBeNull()
      expect(ambiguous.tokenData).toBeUndefined()
      expect(mocks.getPersonalTokenAvailability).toHaveBeenCalledTimes(1)
    })

    it('does not match rows for a profile with no player ID', async () => {
      mocks.getTokenUsage.mockResolvedValue([usage('', 9)])

      const result = await load('')

      expect(result.personalStats.tokensUsed).toBeNull()
      expect(mocks.getPersonalTokenAvailability).not.toHaveBeenCalled()
      expect(result.tokenData).toBeUndefined()
    })

    it('stay empty when only a namesake has token data', async () => {
      mocks.getTokenUsage.mockResolvedValue([usage('player-other', 9)])

      const result = await load('player-own')

      expect(result.personalStats.tokensUsed).toBeNull()
      expect(mocks.getPersonalTokenAvailability).not.toHaveBeenCalled()
      expect(result.tokenData).toBeUndefined()
    })
  })

  it('keeps unrelated home data and observed boss state when config is missing', async () => {
    const result = await getLandingPageRpcData(
      {
        guild_code: 'TEST',
        user_id: 'u1',
        display_name: 'Player One',
        cluster_code: null,
        api_key_last_verified: null
      } as never,
      '104'
    )

    expect(mocks.getActiveProgressionConfig).toHaveBeenCalledWith('TEST', 104)
    expect(result.guildName).toContain('Test Guild')
    expect(result.currentBoss).toEqual(
      expect.objectContaining({
        name: 'Szarekh',
        levelCode: 'L3',
        maxHp: 1000,
        remainingHp: 0,
        hpPercentage: 0
      })
    )
    expect(mocks.recordCalculationMetric).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'home-rpc.getActiveProgressionConfig',
        success: false
      })
    )
  })
})
