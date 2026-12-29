import { afterEach, describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'
import { registerWasmSolver } from '@tacticus/solver-core/wasmLoader'

const { query, init, from } = vi.hoisted(() => ({
  query: vi.fn(),
  init: vi.fn(async () => true),
  from: vi.fn()
}))

vi.mock('@/app/lib/auth', async () => {
  const actual =
    await vi.importActual<typeof import('@/app/lib/auth')>('@/app/lib/auth')
  return { ...actual, requireActiveMembershipForApi: vi.fn() }
})

vi.mock('@/app/lib/db', () => ({
  db: async () => ({ from }),
  serviceDb: vi.fn()
}))
vi.mock('@/app/lib/data/battle-rows', () => ({ buildBattleRowsQuery: query }))
vi.mock('@/app/lib/boss-assignments/init-node-solver', () => ({
  initNodeSolver: init
}))
vi.mock('@/app/lib/loki/season-configs', () => ({
  SEASON_ROTATION: ['synthetic'],
  getSeasonConfigIdForOffset: () => ({ seasonNumber: 81 }),
  getSeasonConfigForSeasonNumber: () => ({
    bosses: [
      { boss_type: 'Alpha', rarity: 'Legendary', set: 0, encounter_id: 0 }
    ]
  })
}))

vi.mock('@/app/lib/data/boss-hp', () => ({
  getAllBossHp: async () => ({ byBossName: { Alpha_L1: 500 } })
}))

vi.mock('@/app/lib/utils/season', () => ({
  getLatestSeason: vi.fn().mockResolvedValue('81')
}))

import { POST } from '@/app/api/boss-assignments/target-tokens/seed/route'
import { AuthError, requireActiveMembershipForApi } from '@/app/lib/auth'

const requireAuthForApiMock = vi.mocked(requireActiveMembershipForApi)

const makeRequest = () =>
  new NextRequest('http://localhost/api/boss-assignments/target-tokens/seed', {
    method: 'POST'
  })

beforeEach(() => {
  vi.clearAllMocks()
})
afterEach(() => registerWasmSolver(null))

describe('POST /api/boss-assignments/target-tokens/seed', () => {
  it('maps AuthError UNAUTHENTICATED to 401 with { code } metadata (not 500)', async () => {
    requireAuthForApiMock.mockRejectedValue(
      new AuthError('Authentication required', 'UNAUTHENTICATED')
    )

    const res = await POST(makeRequest())
    const body = await res.json()

    expect(res.status).toBe(401)
    expect(body.error.message).toBe('Authentication required')
    expect(body.error.metadata).toEqual({ code: 'UNAUTHENTICATED' })
    expect(body.error.statusCode).toBe(401)
  })

  it('maps AuthError INSUFFICIENT_ROLE to 403 with { code } metadata', async () => {
    requireAuthForApiMock.mockRejectedValue(
      new AuthError('Insufficient role', 'INSUFFICIENT_ROLE')
    )

    const res = await POST(makeRequest())
    const body = await res.json()

    expect(res.status).toBe(403)
    expect(body.error.metadata).toEqual({ code: 'INSUFFICIENT_ROLE' })
  })

  it('returns the user-facing 403 body when the caller is not an app admin', async () => {
    requireAuthForApiMock.mockResolvedValue({
      user: { id: 'user-1' },
      profile: { guild_code: 'TEST', role: 'leader', is_app_admin: false }
    } as never)

    const res = await POST(makeRequest())
    const body = await res.json()

    expect(res.status).toBe(403)
    expect(body.error.metadata).toEqual({
      error: 'Boss assignments are restricted to app administrators',
      code: 'ACCESS_DENIED',
      version: expect.any(String),
      supportMessage: expect.any(String)
    })
    expect(body.error.message).toBe(
      'Boss assignments are restricted to app administrators'
    )
    expect(query).not.toHaveBeenCalled()
    expect(init).not.toHaveBeenCalled()
  })

  it.each([
    [1023, 0],
    [1024, 1],
    [10000, 1],
    [10001, 0]
  ])(
    'keeps the guild and manual season scope with %i history rows',
    async (size, calls) => {
      requireAuthForApiMock.mockResolvedValue({
        user: { id: 'fixture' },
        profile: { guild_code: 'TEST', is_app_admin: true }
      } as never)
      query.mockResolvedValueOnce({
        data: Array.from({ length: size }, () => ({
          Name: 'Alpha',
          rarity: 'Legendary',
          set: 0,
          encounterId: 0,
          Season: '81',
          damageDealt: 25,
          remainingHp: 5,
          maxHp: 500
        }))
      })
      const manual = {
        boss_name: 'Alpha',
        rarity: 'Legendary',
        set: 1,
        encounter_id: 0,
        source: 'officer_manual'
      }
      const season = vi.fn(async () => ({ data: [manual] }))
      const guild = vi.fn(() => ({ eq: season }))
      from.mockReturnValueOnce({ select: () => ({ eq: guild }) })
      const target_token_history = vi.fn(() => {
        const result = new Float64Array(32)
        result.set([size, 25, 20])
        return result
      })
      registerWasmSolver({
        solve_raid_assignments_json: String,
        target_token_history
      })

      const res = await POST(makeRequest())
      expect(await res.json()).toEqual({
        rows_written: 0,
        rows_preserved: 1,
        note: 'All rows already officer-manual'
      })
      expect(query).toHaveBeenCalledExactlyOnceWith(
        { from },
        expect.objectContaining({
          scope: { guild: 'TEST' },
          seasons: Array.from({ length: 20 }, (_, i) => String(81 - i)),
          rarities: ['Legendary', 'Mythic'],
          encounters: 'main-and-primes'
        })
      )
      expect(from).toHaveBeenCalledExactlyOnceWith('boss_target_tokens')
      expect(guild).toHaveBeenCalledExactlyOnceWith('guild_code', 'TEST')
      expect(season).toHaveBeenCalledExactlyOnceWith('season_number', '81')
      expect(init).toHaveBeenCalledTimes(calls)
      expect(target_token_history).toHaveBeenCalledTimes(calls)
    }
  )
})
