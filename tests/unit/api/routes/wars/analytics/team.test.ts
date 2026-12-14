import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { PostgrestClient } from '@supabase/postgrest-js'
import { NextRequest } from 'next/server'
import { AuthError } from '@/app/lib/auth'

let mockGetAuthUser: ReturnType<typeof vi.fn>
let mockCreateServiceClient: ReturnType<typeof vi.fn>

describe('POST /api/wars/analytics/team', () => {
  let POST: (request: NextRequest) => Promise<Response>
  const read = vi.fn<(url: URL) => Response>()
  const heroKeys = ['a', 'b', 'c', 'd', 'e']
  const send = (payload: unknown = { heroKeys }) =>
    POST(
      new NextRequest('http://localhost/api/wars/analytics/team', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      })
    )
  const rows = (items: unknown[], total = items.length) =>
    Response.json(items, { headers: { 'Content-Range': '*/' + total } })
  const guild = () =>
    mockGetAuthUser.mockResolvedValue({ profile: { guild_code: 'ABC' } })

  beforeEach(async () => {
    vi.resetModules()
    mockGetAuthUser = vi.fn()
    mockCreateServiceClient = vi.fn()

    vi.doMock('@/app/lib/auth', () => ({
      AuthError,
      requireActiveMembershipForApi: mockGetAuthUser
    }))

    vi.doMock('@/app/lib/auth/server', () => ({
      createServiceClient: mockCreateServiceClient
    }))

    vi.doMock('@tacticus/app-core/logger', () => ({
      legacyConsoleLogger: {
        error: vi.fn(),
        warn: vi.fn(),
        info: vi.fn(),
        debug: vi.fn()
      }
    }))

    read.mockReset()
    mockCreateServiceClient.mockReturnValue(
      new PostgrestClient('http://localhost/rest/v1', {
        fetch: async (input, init) => {
          expect(init?.method).toBe('GET')
          return read(
            new URL(input instanceof Request ? input.url : input.toString())
          )
        }
      })
    )

    const routeModule = await import('@/app/api/wars/analytics/team/route')
    POST = routeModule.POST
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('returns 401 when user is not authenticated', async () => {
    mockGetAuthUser.mockRejectedValue(
      new AuthError('Authentication required', 'UNAUTHENTICATED')
    )

    const request = new NextRequest(
      'http://localhost/api/wars/analytics/team',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ heroKeys: ['a', 'b', 'c', 'd', 'e'] })
      }
    )

    const response = await POST(request)
    const body = await response.json()

    expect(response.status).toBe(401)
    expect(body.error.message).toBe('Authentication required')
  })

  it('rejects inactive membership before parsing the body or calling analytics', async () => {
    mockGetAuthUser.mockRejectedValue(
      new AuthError('Current guild membership required', 'ONBOARDING_REQUIRED')
    )
    const request = new NextRequest(
      'http://localhost/api/wars/analytics/team',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{not-json'
      }
    )

    const response = await POST(request)

    expect(response.status).toBe(403)
    expect(mockCreateServiceClient).not.toHaveBeenCalled()
    expect(read).not.toHaveBeenCalled()
  })

  it('returns 400 when user has no guild code', async () => {
    mockGetAuthUser.mockResolvedValue({ profile: { guild_code: null } })

    const request = new NextRequest(
      'http://localhost/api/wars/analytics/team',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ heroKeys: ['a', 'b', 'c', 'd', 'e'] })
      }
    )

    const response = await POST(request)
    const body = await response.json()

    expect(response.status).toBe(400)
    expect(body.error.message).toBe('No guild associated with user')
  })

  it('returns 400 when heroKeys are invalid', async () => {
    mockGetAuthUser.mockResolvedValue({ profile: { guild_code: 'ABC' } })

    const request = new NextRequest(
      'http://localhost/api/wars/analytics/team',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ heroKeys: ['a', 'b', 'c'] })
      }
    )

    const response = await POST(request)
    const body = await response.json()

    expect(response.status).toBe(400)
    expect(body.error.message).toContain(
      'heroKeys must be an array of exactly 5 hero IDs'
    )
  })

  it.each([
    { heroKeys: ['a', 'a', 'b', 'c', 'd'] },
    { heroKeys, seasonCount: 0 },
    { heroKeys: ['a', 'b', null, 'd', 'e'] },
    { heroKeys, seasonCount: 1.5 }
  ])('declines invalid team or window %o before lookups', async (body) => {
    guild()
    expect((await send(body)).status).toBe(400)
    expect(read).not.toHaveBeenCalled()
  })

  it('returns a retryable error when the scoped battle query fails', async () => {
    guild()
    read.mockImplementation((url) =>
      url.pathname.endsWith('matches')
        ? rows([{ war_id: 'recent', war_season: 24 }])
        : Response.json({ message: 'interrupted' }, { status: 400 })
    )
    const response = await send()
    expect(response.status).toBe(500)
    expect((await response.json()).error.message).toContain(
      'Failed to analyze team composi'
    )
  })
  it('returns the empty report when no war season has been recorded', async () => {
    guild()
    read.mockImplementation(() => rows([]))
    const response = await send()
    expect(response.status).toBe(200)
    expect((await response.json()).analysis).toMatchObject({
      totalUsed: 0,
      wins: 0,
      losses: 0,
      winRate: 0,
      avgScore: 0,
      matchups: [],
      zoneBreakdown: [],
      debuffBreakdown: []
    })
    expect(read).toHaveBeenCalledTimes(1)
  })
  it('limits both reads to the member guild, counts all pages and exposes only aggregate results with raw zone types', async () => {
    guild()
    const attack = {
      id: 'one',
      attacker_units_json: heroKeys.map((unitId) => ({ unitId })),
      defender_units_json: [{ unitId: 'rival' }],
      attempt_debuff: 2,
      score_earned: 200,
      zone_type: 'ComsStation',
      attempt_result: 'win'
    }
    read.mockImplementation((url) => {
      if (url.pathname.endsWith('matches'))
        return rows([
          { war_id: 'old', war_season: 3 },
          { war_id: 'recent', war_season: 24 },
          { war_id: 'also', war_season: 23 },
          { war_id: 'undated', war_season: null }
        ])
      const params = url.searchParams
      if (params.get('attacker_units_json') !== 'cs.[{"unitId":"a"}]')
        return rows([])
      if (params.get('offset') === '0') return rows([attack], 2)
      return rows(
        [{ ...attack, id: 'two', attempt_result: 'loss', score_earned: 0 }],
        2
      )
    })
    const response = await send({
      heroKeys,
      seasonCount: 2,
      guildCode: 'OTHER'
    })
    expect(response.status).toBe(200)
    const { analysis } = await response.json()
    expect(analysis).toMatchObject({
      totalUsed: 2,
      wins: 1,
      losses: 1,
      winRate: 50,
      avgScore: 100
    })
    expect(analysis.zoneBreakdown).toEqual([
      { zoneType: 'ComsStation', uses: 2, winRate: 50 }
    ])
    expect(analysis.debuffBreakdown).toEqual([
      { debuffLevel: '2', uses: 2, winRate: 50 }
    ])
    expect(analysis.matchups).toEqual([
      { defenderTeam: 'rival', uses: 2, winRate: 50 }
    ])
    const filters = new Set<string | null>()
    for (const [url] of read.mock.calls) {
      const params = url.searchParams
      expect(params.get('guild_code')).toBe('eq.ABC')
      if (url.pathname.endsWith('matches')) continue
      expect(url.pathname.endsWith('guild_war_battles')).toBe(true)
      expect(params.get('is_guild_member')).toBe('eq.true')
      expect(params.get('war_id')).toBe('in.(recent,also)')
      filters.add(params.get('attacker_units_json'))
    }
    expect(filters).toEqual(
      new Set([
        'cs.[{"unitId":"a"}]',
        'cs.[{"heroKey":"a"}]',
        'cs.[{"id":"a"}]'
      ])
    )
  })
})
