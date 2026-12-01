import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { AuthError } from '@/app/lib/auth'

interface QueryResult {
  data: unknown
  error: { message: string } | null
}

interface Chain {
  table: string
  select: ReturnType<typeof vi.fn>
  eq: ReturnType<typeof vi.fn>
  in: ReturnType<typeof vi.fn>
  order: ReturnType<typeof vi.fn>
  range: ReturnType<typeof vi.fn>
  then: (resolve: (v: QueryResult) => unknown) => Promise<unknown>
}

const OWN_ATTACK = (n: number, extra: Record<string, unknown> = {}) => ({
  id: `battle-${n}`,
  war_id: 'war-1',
  zone_type: 'zone-a',
  attempt_end_time: `2026-01-0${n}T10:00:00.000Z`,
  attempt_result: 'win',
  score_earned: 100 + n,
  attacker_units_json: [{ unitId: 'alphaHero', remainingHPAfter: 10 }],
  defender_units_json: [{ unitId: 'betaHero', remainingHPAfter: 0 }],
  attacker_units_lost: 0,
  defender_player_name: 'Rival',
  ...extra
})

describe('GET /api/wars/my-attacks', () => {
  let GET: (request: NextRequest) => Promise<Response>
  let chains: Chain[]
  let results: Record<string, QueryResult>
  let mockMembership: ReturnType<typeof vi.fn>
  let mockFeature: ReturnType<typeof vi.fn>
  let mockDb: ReturnType<typeof vi.fn>

  function chainFor(table: string): Chain {
    const chain = {
      table,
      select: vi.fn(),
      eq: vi.fn(),
      in: vi.fn(),
      order: vi.fn(),
      range: vi.fn(),
      then: (resolve: (v: QueryResult) => unknown) =>
        Promise.resolve(results[table]).then(resolve)
    } as Chain
    for (const key of ['select', 'eq', 'in', 'order', 'range'] as const) {
      chain[key].mockReturnValue(chain)
    }
    chains.push(chain)
    return chain
  }

  beforeEach(async () => {
    vi.resetModules()
    chains = []
    results = {
      guild_war_battles: {
        data: [OWN_ATTACK(2), OWN_ATTACK(1)],
        error: null
      },
      guild_war_matches: {
        data: [{ war_id: 'war-1', opponent_guild_name: 'Opposing Guild' }],
        error: null
      }
    }
    mockMembership = vi.fn().mockResolvedValue({
      user: { id: 'user-1' },
      profile: { guild_code: 'GUILD-A', player_id: 'Player-One ' }
    })
    mockFeature = vi.fn().mockResolvedValue({ has_access: true })
    mockDb = vi.fn(async () => ({ from: (table: string) => chainFor(table) }))

    vi.doMock('@/app/lib/auth', () => ({
      AuthError,
      requireActiveMembershipForApi: mockMembership
    }))
    vi.doMock('@/app/lib/db', () => ({ db: mockDb }))
    vi.doMock('@/app/lib/services/feature-release-service', () => ({
      checkFeatureAccess: mockFeature
    }))
    vi.doMock('@/app/lib/middleware/api-security-middleware', () => ({
      apiSecurityMiddleware: vi.fn().mockResolvedValue(null)
    }))
    vi.doMock('@/app/lib/logging', () => ({
      createComponentLogger: () => ({
        debug: vi.fn(),
        error: vi.fn(),
        info: vi.fn(),
        warn: vi.fn()
      })
    }))
    const { withErrorHandlerMock } =
      await import('@/tests/helpers/mock-error-handler')
    vi.doMock('@/app/lib/middleware/errorHandler', () => withErrorHandlerMock)

    GET = (await import('@/app/api/wars/my-attacks/route')).GET
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  const call = (query = '') =>
    GET(new NextRequest(`http://localhost/api/wars/my-attacks${query}`))

  it('requires an authenticated member before reading anything', async () => {
    mockMembership.mockRejectedValue(
      Object.assign(
        new AuthError('Authentication required', 'UNAUTHENTICATED'),
        {
          status: 401
        }
      )
    )
    const response = await call()
    expect(response.status).toBe(401)
    expect(mockDb).not.toHaveBeenCalled()
  })

  it('scopes the read to the caller guild and player, never request input', async () => {
    const response = await call(
      '?guild=OTHER&player=someone-else&attacker_player_id=x'
    )
    expect(response.status).toBe(200)
    const battles = chains.find((c) => c.table === 'guild_war_battles')!
    const eqs = battles.eq.mock.calls
    expect(eqs).toContainEqual(['guild_code', 'GUILD-A'])
    expect(eqs).toContainEqual(['attacker_player_id', 'player-one'])
    expect(eqs).toContainEqual(['is_guild_member', true])
    expect(JSON.stringify(eqs)).not.toContain('OTHER')
    expect(JSON.stringify(eqs)).not.toContain('someone-else')
    const matches = chains.find((c) => c.table === 'guild_war_matches')!
    expect(matches.eq.mock.calls).toContainEqual(['guild_code', 'GUILD-A'])
  })

  it('returns newest first with a stable tiebreak and a page window', async () => {
    await call('?offset=20&limit=10')
    const battles = chains.find((c) => c.table === 'guild_war_battles')!
    expect(battles.order.mock.calls[0]).toEqual([
      'attempt_end_time',
      { ascending: false, nullsFirst: false }
    ])
    expect(battles.order.mock.calls[1]).toEqual(['id', { ascending: false }])
    // One extra row is requested to learn whether another page exists.
    expect(battles.range).toHaveBeenCalledWith(20, 30)
  })

  it('maps rows with the opponent name and reports there is no next page', async () => {
    const body = await (await call()).json()
    expect(body.linked).toBe(true)
    expect(body.hasMore).toBe(false)
    expect(body.attacks.map((a: { id: string }) => a.id)).toEqual([
      'battle-2',
      'battle-1'
    ])
    expect(body.attacks[0]).toMatchObject({
      warId: 'war-1',
      opponentGuildName: 'Opposing Guild',
      outcome: 'win',
      score: 102
    })
    expect(body.attacks[0]).not.toHaveProperty('raw_loki_data')
  })

  it('trims the lookahead row and reports another page', async () => {
    results.guild_war_battles = {
      data: [OWN_ATTACK(3), OWN_ATTACK(2), OWN_ATTACK(1)],
      error: null
    }
    const body = await (await call('?limit=2')).json()
    expect(body.attacks).toHaveLength(2)
    expect(body.hasMore).toBe(true)
  })

  it('clamps hostile paging input', async () => {
    await call('?offset=-5&limit=9999')
    const battles = chains.find((c) => c.table === 'guild_war_battles')!
    expect(battles.range).toHaveBeenCalledWith(0, 50)
  })

  it('reports an unlinked caller without querying war tables', async () => {
    mockMembership.mockResolvedValue({
      user: { id: 'user-1' },
      profile: { guild_code: 'GUILD-A', player_id: null }
    })
    const body = await (await call()).json()
    expect(body).toEqual({ linked: false, attacks: [], hasMore: false })
    expect(mockDb).not.toHaveBeenCalled()
  })

  it('is closed when war tracking is not released to the caller', async () => {
    mockFeature.mockResolvedValue({ has_access: false })
    const response = await call()
    expect(response.status).toBe(403)
    expect(mockDb).not.toHaveBeenCalled()
  })

  it('fails with a server error, not an empty list, when the read fails', async () => {
    results.guild_war_battles = { data: null, error: { message: 'boom' } }
    const response = await call()
    expect(response.status).toBeGreaterThanOrEqual(500)
  })

  it('treats a failed opponent lookup as unavailable, not as no attacks', async () => {
    results.guild_war_matches = { data: null, error: { message: 'boom' } }
    const response = await call()
    expect(response.status).toBeGreaterThanOrEqual(500)
  })

  it('classifies a recorded win that left a defender standing as a loss', async () => {
    results.guild_war_battles = {
      data: [
        OWN_ATTACK(1, {
          defender_units_json: [{ unitId: 'betaHero', remainingHPAfter: 40 }]
        })
      ],
      error: null
    }
    const body = await (await call()).json()
    expect(body.attacks[0].outcome).toBe('loss')
  })
})
