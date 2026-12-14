import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { AuthError } from '@/app/lib/auth'

interface Result {
  data: unknown
  error: { code?: string; message?: string; details?: string } | null
}

interface Chain {
  table: string
  select: ReturnType<typeof vi.fn>
  insert: ReturnType<typeof vi.fn>
  delete: ReturnType<typeof vi.fn>
  eq: ReturnType<typeof vi.fn>
  order: ReturnType<typeof vi.fn>
  limit: ReturnType<typeof vi.fn>
  maybeSingle: ReturnType<typeof vi.fn>
  then: (resolve: (value: Result) => unknown) => Promise<unknown>
}

const ME = 'user-me'
const url = 'http://localhost/api/guild-raid/season-start'

const lineup = {
  season: 114,
  configId: 'sample',
  configVersion: 'sample',
  capturedAt: '2026-01-01T00:00:00.000Z',
  encounters: [
    {
      rarityIndex: 3,
      set: 0,
      encounterIndex: 0,
      encounterType: 'Boss',
      bossType: 'SampleBoss',
      unitId: null,
      boardId: null
    },
    {
      rarityIndex: 1,
      set: 1,
      encounterIndex: 0,
      encounterType: 'Boss',
      bossType: 'SampleOther',
      unitId: null,
      boardId: null
    }
  ]
}

describe('/api/guild-raid/season-start', () => {
  let route: typeof import('@/app/api/guild-raid/season-start/route')
  let chains: Chain[]
  let results: Record<string, Result>
  let mappingByCall: Result[]
  let mockMembership: ReturnType<typeof vi.fn>
  let mockDb: ReturnType<typeof vi.fn>
  let mockLimit: ReturnType<typeof vi.fn>

  function chainFor(table: string): Chain {
    const next = (): Result =>
      table === 'player_mapping' && mappingByCall.length > 0
        ? (mappingByCall.shift() as Result)
        : (results[table] as Result)
    const chain = {
      table,
      select: vi.fn(),
      insert: vi.fn(),
      delete: vi.fn(),
      eq: vi.fn(),
      order: vi.fn(),
      limit: vi.fn(),
      maybeSingle: vi.fn(async () => next()),
      then: (resolve: (value: Result) => unknown) =>
        Promise.resolve(next()).then(resolve)
    } as Chain
    for (const key of [
      'select',
      'insert',
      'delete',
      'eq',
      'order',
      'limit'
    ] as const) {
      chain[key].mockReturnValue(chain)
    }
    chains.push(chain)
    return chain
  }

  const claimChains = () =>
    chains.filter((c) => c.table === 'season_start_claims')

  const memberMapping = (role: string): Result => ({
    data: { player_id: 'p-me', role },
    error: null
  })

  beforeEach(async () => {
    vi.resetModules()
    chains = []
    mappingByCall = [memberMapping('member')]
    results = {
      player_mapping: {
        data: [
          { player_id: 'p-me', display_name: 'Me Sample', user_id: ME },
          { player_id: 'p-peer', display_name: 'Peer Sample', user_id: 'u2' }
        ],
        error: null
      },
      season_start_claims: { data: [], error: null }
    }
    mockMembership = vi.fn().mockResolvedValue({
      user: { id: ME },
      profile: { guild_code: 'GUILD-A' }
    })
    mockDb = vi.fn(async () => ({ from: (table: string) => chainFor(table) }))
    mockLimit = vi.fn().mockResolvedValue(null)

    vi.doMock('@/app/lib/auth', () => ({
      AuthError,
      requireActiveMembershipForApi: mockMembership
    }))
    vi.doMock('@/app/lib/db', () => ({ db: mockDb }))
    vi.doMock('@/app/lib/data/get-latest-season', () => ({
      getLatestSeason: vi.fn().mockResolvedValue('114')
    }))
    vi.doMock('@/app/lib/loki/season-configs', () => ({
      getSeasonLineup: (season: number) => (season === 114 ? lineup : null)
    }))
    vi.doMock('@/app/lib/middleware/api-security-middleware', () => ({
      apiSecurityMiddleware: mockLimit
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

    route = await import('@/app/api/guild-raid/season-start/route')
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  const withBody = (method: string, body: unknown) =>
    new NextRequest(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    })
  const del = (query: string) =>
    new NextRequest(`${url}?${query}`, { method: 'DELETE' })

  describe('gates', () => {
    it('stops an unauthenticated caller before the database is opened', async () => {
      mockMembership.mockRejectedValue(
        Object.assign(
          new AuthError('Authentication required', 'UNAUTHENTICATED'),
          { status: 401 }
        )
      )
      for (const response of await Promise.all([
        route.GET(new NextRequest(url)),
        route.POST(withBody('POST', {})),
        route.DELETE(del('season=114'))
      ])) {
        expect(response.status).toBe(401)
      }
      expect(mockDb).not.toHaveBeenCalled()
    })

    it('returns the rate limiter response without touching anything', async () => {
      mockLimit.mockResolvedValue(new Response('slow down', { status: 429 }))
      expect((await route.GET(new NextRequest(url))).status).toBe(429)
      expect(mockMembership).not.toHaveBeenCalled()
    })

    it('needs a guild', async () => {
      mockMembership.mockResolvedValue({
        user: { id: ME },
        profile: { guild_code: null }
      })
      expect((await route.GET(new NextRequest(url))).status).toBe(403)
      expect(mockDb).not.toHaveBeenCalled()
    })
  })

  describe('GET', () => {
    it("reads only the session's guild and sends no member ids", async () => {
      results.season_start_claims = {
        data: [
          { tier: 3, set_index: 0, player_id: 'p-peer', claimed_by: 'u2' }
        ],
        error: null
      }
      const response = await route.GET(
        new NextRequest(`${url}?guild_code=OTHER`)
      )
      expect(response.status).toBe(200)
      expect(claimChains()[0]!.eq.mock.calls).toEqual([
        ['guild_code', 'GUILD-A'],
        ['season', 114]
      ])
      const { board } = await response.json()
      expect(board.season).toBe(114)
      expect(board.slots).toHaveLength(2)
      expect(board.claims).toEqual([
        {
          tier: 3,
          set: 0,
          playerId: 'p-peer',
          playerName: 'Peer Sample',
          assigned: false
        }
      ])
      expect(board.me).toBe('p-me')
      expect(board.canManage).toBe(false)
      expect(board.roster).toEqual([])
      expect(JSON.stringify(board)).not.toContain('user_id')
      expect(response.headers.get('Cache-Control')).toBe('private, no-store')
    })

    it('sends the roster to an officer only', async () => {
      mappingByCall = [memberMapping('Officer')]
      const { board } = await (await route.GET(new NextRequest(url))).json()
      expect(board.canManage).toBe(true)
      expect(board.roster).toHaveLength(2)
    })

    it('fails, rather than showing an empty board, when a read fails', async () => {
      results.season_start_claims = { data: null, error: { message: 'boom' } }
      expect(
        (await route.GET(new NextRequest(url))).status
      ).toBeGreaterThanOrEqual(500)
    })

    it('rejects a malformed season', async () => {
      expect(
        (await route.GET(new NextRequest(`${url}?season=abc`))).status
      ).toBe(400)
    })
  })

  describe('POST', () => {
    const body = { season: 114, tier: 3, set: 0 }

    it('claims for the session member and ignores guild and author in the body', async () => {
      const response = await route.POST(
        withBody('POST', { ...body, guild_code: 'OTHER', claimed_by: 'x' })
      )
      expect(response.status).toBe(201)
      expect(claimChains()[0]!.insert.mock.calls[0]![0]).toEqual({
        guild_code: 'GUILD-A',
        season: 114,
        tier: 3,
        set_index: 0,
        encounter_index: 0,
        player_id: 'p-me',
        claimed_by: ME
      })
    })

    it('refuses a member claiming for someone else', async () => {
      const response = await route.POST(
        withBody('POST', { ...body, playerId: 'p-peer' })
      )
      expect(response.status).toBe(403)
      expect(claimChains()).toHaveLength(0)
    })

    it('lets an officer assign a current guild member', async () => {
      mappingByCall = [
        memberMapping('leader'),
        { data: { player_id: 'p-peer' }, error: null }
      ]
      const response = await route.POST(
        withBody('POST', { ...body, playerId: 'p-peer' })
      )
      expect(response.status).toBe(201)
      expect(claimChains()[0]!.insert.mock.calls[0]![0]).toMatchObject({
        player_id: 'p-peer',
        claimed_by: ME
      })
    })

    it('answers not found when an officer names someone outside the guild', async () => {
      mappingByCall = [memberMapping('officer'), { data: null, error: null }]
      const response = await route.POST(
        withBody('POST', { ...body, playerId: 'p-stranger' })
      )
      expect(response.status).toBe(404)
      expect(claimChains()).toHaveLength(0)
    })

    it('refuses a boss that is not in the season lineup', async () => {
      expect(
        (await route.POST(withBody('POST', { ...body, set: 3 }))).status
      ).toBe(400)
      mappingByCall = [memberMapping('member')]
      expect(
        (await route.POST(withBody('POST', { ...body, season: 5 }))).status
      ).toBe(400)
      expect(claimChains()).toHaveLength(0)
    })

    it('has no claim path for a caller without a player id', async () => {
      mappingByCall = [{ data: null, error: null }]
      expect((await route.POST(withBody('POST', body))).status).toBe(403)
      expect(claimChains()).toHaveLength(0)
    })

    it('reports a taken slot and a member who already holds one', async () => {
      results.season_start_claims = {
        data: null,
        error: {
          code: '23505',
          message:
            'duplicate key value violates unique constraint "season_start_claims_slot_key"'
        }
      }
      const taken = await route.POST(withBody('POST', body))
      expect(taken.status).toBe(409)
      expect(JSON.stringify(await taken.json())).toContain('already claimed')

      mappingByCall = [memberMapping('member')]
      results.season_start_claims = {
        data: null,
        error: {
          code: '23505',
          message:
            'duplicate key value violates unique constraint "season_start_claims_player_key"'
        }
      }
      const holds = await route.POST(withBody('POST', body))
      expect(holds.status).toBe(409)
      expect(JSON.stringify(await holds.json())).toContain('release it first')
    })

    it('rejects invalid JSON', async () => {
      const response = await route.POST(
        new NextRequest(url, { method: 'POST', body: '{nope' })
      )
      expect(response.status).toBe(400)
    })
  })

  describe('DELETE', () => {
    it("releases the session member's claim, scoped to guild and season", async () => {
      results.season_start_claims = { data: { tier: 3 }, error: null }
      const response = await route.DELETE(del('season=114'))
      expect(response.status).toBe(200)
      expect(claimChains()[0]!.eq.mock.calls).toEqual([
        ['guild_code', 'GUILD-A'],
        ['season', 114],
        ['player_id', 'p-me']
      ])
    })

    it("refuses a member clearing someone else's claim", async () => {
      expect(
        (await route.DELETE(del('season=114&playerId=p-peer'))).status
      ).toBe(403)
      expect(claimChains()).toHaveLength(0)
    })

    it("lets an officer clear a member's claim", async () => {
      mappingByCall = [memberMapping('officer')]
      results.season_start_claims = { data: { tier: 1 }, error: null }
      expect(
        (await route.DELETE(del('season=114&playerId=p-peer'))).status
      ).toBe(200)
      expect(claimChains()[0]!.eq.mock.calls[2]).toEqual([
        'player_id',
        'p-peer'
      ])
    })

    it('scopes a reviewed release to the exact opening boss, including set zero', async () => {
      mappingByCall = [memberMapping('officer')]
      results.season_start_claims = { data: { tier: 2 }, error: null }
      expect(
        (await route.DELETE(del('season=114&playerId=p-peer&tier=2&set=0')))
          .status
      ).toBe(200)
      expect(claimChains()[0]!.eq.mock.calls).toEqual([
        ['guild_code', 'GUILD-A'],
        ['season', 114],
        ['player_id', 'p-peer'],
        ['tier', 2],
        ['set_index', 0]
      ])
    })
    it.each([
      'tier=1',
      'set=1',
      'tier=0&set=0',
      'tier=2&set=5',
      'tier=2&set=',
      'tier=3&set=1.5'
    ])('rejects an ambiguous release target %s', async (query) => {
      expect((await route.DELETE(del('season=114&' + query))).status).toBe(400)
      expect(claimChains()).toHaveLength(0)
    })
    it('reports when the reviewed claim has changed before release', async () => {
      results.season_start_claims = { data: null, error: null }
      expect((await route.DELETE(del('season=114&tier=1&set=3'))).status).toBe(
        409
      )
    })

    it('answers not found when there was nothing to release', async () => {
      results.season_start_claims = { data: null, error: null }
      expect((await route.DELETE(del('season=114'))).status).toBe(404)
    })

    it('needs a valid season', async () => {
      expect((await route.DELETE(del(''))).status).toBe(400)
    })
  })
})
