import { afterEach, beforeEach, describe, it, vi, expect } from 'vitest'
import { NextRequest } from 'next/server'
import { GET } from '@/app/api/player/achievements/route'
import {
  ACHIEVEMENT_CATALOG,
  type AchievementStats,
  isAchievementUnlocked
} from '@/app/lib/achievements/catalog'

const { evaluate, lookup, history, session } = vi.hoisted(() => ({
  evaluate: vi.fn(),
  lookup: vi.fn(),
  history: vi.fn(),
  session: vi.fn()
}))
vi.mock('@/app/lib/db', () => ({
  db: async () => ({}),
  serviceDb: () => ({
    from: (source: string) => {
      const query = {
        select: () => query,
        eq: () => (source === 'player_achievements' ? history() : query),
        maybeSingle: lookup
      }
      return query
    }
  })
}))
vi.mock('@/app/lib/api/session-user', () => ({ requireSessionUser: session }))
vi.mock('@/app/lib/achievements/evaluate', () => ({
  getAchievementEvaluation: evaluate
}))
vi.mock('@/app/lib/middleware/errorHandler', () => ({
  withErrorHandler: (handler: unknown) => handler
}))

const profile = {
  player_id: 'demo-player',
  user_id: 'demo-viewer',
  display_name: 'Demo player',
  role: 'member',
  guild_code: 'EXAMPLE'
}
const stats: AchievementStats = {
  seasonCount: 8,
  totalDamage: 15_000_000,
  rosterUnitCount: 35
}
const read = (params = 'view=collection') =>
  GET(
    new NextRequest('https://example.invalid/api/player/achievements?' + params)
  )

describe('achievement collection view', () => {
  beforeEach(() => {
    session.mockResolvedValue({ id: 'demo-viewer' })
    lookup.mockResolvedValue({ data: profile })
    evaluate.mockResolvedValue({
      stats,
      unlocked: ACHIEVEMENT_CATALOG.filter((def) =>
        isAchievementUnlocked(def, stats)
      ).map((def) => ({ achievement_key: def.key }))
    })
    history.mockResolvedValue({
      data: [
        {
          achievement_key: 'prime_slayer',
          unlocked_at: '2025-07-05T02:00:00Z',
          value: { note: 'test detail' }
        }
      ]
    })
  })
  afterEach(() => vi.resetAllMocks())
  it('matches the default totals and dates without duplicate tiers and extra context', async () => {
    const initial = await (await read('')).json()
    const compact = await (await read()).json()
    expect(initial.achievements).toHaveLength(ACHIEVEMENT_CATALOG.length)
    expect(initial.stats.totalDamage).toEqual(stats.totalDamage)
    expect(initial.summary).toMatchObject(compact.summary)
    expect(compact.targetPlayer).toEqual({
      playerId: 'demo-player',
      displayName: 'Demo player',
      isSelf: true
    })
    expect(
      compact.series.flatMap(
        (series: { tiers: { key: string }[] }) => series.tiers
      )
    ).toContainEqual(
      expect.objectContaining({
        key: 'prime_slayer',
        unlocked: true,
        unlockedAt: '2025-07-05T02:00:00Z'
      })
    )
    expect(JSON.stringify(compact)).not.toContain('test detail')
    expect(JSON.stringify(compact).length).toBeLessThan(
      JSON.stringify(initial).length / 3
    )
    expect(evaluate.mock.calls[1]?.[3]).toMatchObject({ strict: true })
  })
  it('distinguishes an unlinked account, a lookup failure and unavailable recorded dates', async () => {
    lookup.mockResolvedValueOnce({ data: null })
    expect((await (await read()).json()).targetPlayer).toBeNull()
    expect(evaluate).not.toHaveBeenCalled()
    lookup.mockResolvedValueOnce({
      data: null,
      error: { message: 'read failed' }
    })
    await expect(read()).rejects.toThrow()
    history.mockResolvedValueOnce({
      data: null,
      error: { message: 'read failed' }
    })
    const partial = await (await read()).json()
    expect(partial.historyUnavailable).toBe(true)
    expect(partial.summary.unlocked).toBeGreaterThan(0)
  })
  it('applies the same player selection rules and rejects failed live evaluations', async () => {
    await expect(read('view=collection&playerId=another')).rejects.toThrow()
    expect(evaluate).not.toHaveBeenCalled()
    evaluate.mockRejectedValueOnce(new Error('Activity unavailable'))
    await expect(read()).rejects.toThrow('Activity unavailable')
    lookup
      .mockResolvedValueOnce({ data: { ...profile, role: 'officer' } })
      .mockResolvedValueOnce({
        data: { ...profile, player_id: 'another', guild_code: 'ELSEWHERE' }
      })
    await expect(read('view=collection&playerId=another')).rejects.toThrow()
    expect(evaluate).toHaveBeenCalledTimes(1)
  })
})
