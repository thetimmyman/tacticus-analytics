import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { AuthError } from '@/app/lib/auth'

interface Result {
  data: unknown
  error: { code?: string; message?: string } | null
  count?: number | null
}

interface Chain {
  table: string
  select: ReturnType<typeof vi.fn>
  insert: ReturnType<typeof vi.fn>
  update: ReturnType<typeof vi.fn>
  delete: ReturnType<typeof vi.fn>
  eq: ReturnType<typeof vi.fn>
  order: ReturnType<typeof vi.fn>
  single: ReturnType<typeof vi.fn>
  maybeSingle: ReturnType<typeof vi.fn>
  then: (resolve: (value: Result) => unknown) => Promise<unknown>
}

const ME = 'user-me'
const TEAM_ID = '00000000-0000-4000-8000-0000000000a1'
const OTHER_TEAM_ID = '00000000-0000-4000-8000-0000000000b2'

const TEAM_ROW = {
  id: TEAM_ID,
  side: 'defense',
  name: 'Wall one',
  priority: 1,
  notes: null,
  heroes: [{ unitId: 'alphaOne', role: 'core' }],
  line_position: null,
  updated_at: '2026-01-01T00:00:00Z'
}

describe('/api/guild-war/war-room/personal', () => {
  let route: typeof import('@/app/api/guild-war/war-room/personal/route')
  let lineRoute: typeof import('@/app/api/guild-war/war-room/personal/line/route')
  let chains: Chain[]
  let results: Record<string, Result>
  let rpcResult: Result
  let singleResult: Result | null
  let mockMembership: ReturnType<typeof vi.fn>
  let mockFeature: ReturnType<typeof vi.fn>
  let mockDb: ReturnType<typeof vi.fn>
  let mockRpc: ReturnType<typeof vi.fn>
  let mockLimit: ReturnType<typeof vi.fn>

  function chainFor(table: string): Chain {
    const result = () => results[table] as Result
    const chain = {
      table,
      select: vi.fn(),
      insert: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
      eq: vi.fn(),
      order: vi.fn(),
      single: vi.fn(async () => singleResult ?? result()),
      maybeSingle: vi.fn(async () => result()),
      then: (resolve: (value: Result) => unknown) =>
        Promise.resolve(result()).then(resolve)
    } as Chain
    for (const key of [
      'select',
      'insert',
      'update',
      'delete',
      'eq',
      'order'
    ] as const) {
      chain[key].mockReturnValue(chain)
    }
    chains.push(chain)
    return chain
  }

  const teamChains = () =>
    chains.filter((c) => c.table === 'war_personal_teams')

  beforeEach(async () => {
    vi.resetModules()
    chains = []
    results = {
      hero_mappings: {
        data: [
          { unit_id: 'alphaOne', display_name: 'Alpha One' },
          { unit_id: 'bravoTwo', display_name: 'Bravo Two' },
          { unit_id: 'mowFour', display_name: 'Mow Four', category: 'mow' }
        ],
        error: null
      },
      war_personal_teams: { data: TEAM_ROW, error: null, count: 0 }
    }
    rpcResult = { data: null, error: null }
    singleResult = null
    mockMembership = vi.fn().mockResolvedValue({
      user: { id: ME },
      profile: { guild_code: 'GUILD-A' }
    })
    mockFeature = vi.fn().mockResolvedValue({ has_access: true })
    mockRpc = vi.fn(async () => rpcResult)
    mockDb = vi.fn(async () => ({
      from: (table: string) => chainFor(table),
      rpc: mockRpc
    }))
    mockLimit = vi.fn().mockResolvedValue(null)

    vi.doMock('@/app/lib/auth', () => ({
      AuthError,
      requireActiveMembershipForApi: mockMembership
    }))
    vi.doMock('@/app/lib/db', () => ({ db: mockDb }))
    vi.doMock('@/app/lib/services/feature-release-service', () => ({
      checkFeatureAccess: mockFeature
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

    route = await import('@/app/api/guild-war/war-room/personal/route')
    lineRoute = await import('@/app/api/guild-war/war-room/personal/line/route')
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  const url = 'http://localhost/api/guild-war/war-room/personal'
  const withBody = (method: string, body: unknown, path = url) =>
    new NextRequest(path, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    })

  describe('gates', () => {
    it('stops an unauthenticated caller before the database is opened', async () => {
      mockMembership.mockRejectedValue(
        Object.assign(
          new AuthError('Authentication required', 'UNAUTHENTICATED'),
          {
            status: 401
          }
        )
      )
      const calls = [
        route.GET(new NextRequest(url)),
        route.POST(withBody('POST', {})),
        route.PATCH(withBody('PATCH', {})),
        route.DELETE(
          new NextRequest(`${url}?id=${TEAM_ID}`, { method: 'DELETE' })
        ),
        lineRoute.PUT(withBody('PUT', { teamIds: [] }, `${url}/line`))
      ]
      for (const response of await Promise.all(calls)) {
        expect(response.status).toBe(401)
      }
      expect(mockDb).not.toHaveBeenCalled()
    })

    it('is closed when war tracking is not released to the caller', async () => {
      mockFeature.mockResolvedValue({ has_access: false })
      expect((await route.GET(new NextRequest(url))).status).toBe(403)
      expect(
        (await lineRoute.PUT(withBody('PUT', { teamIds: [] }, `${url}/line`)))
          .status
      ).toBe(403)
      expect(mockDb).not.toHaveBeenCalled()
    })

    it('returns the rate limiter response without touching anything', async () => {
      mockLimit.mockResolvedValue(new Response('slow down', { status: 429 }))
      expect((await route.GET(new NextRequest(url))).status).toBe(429)
      expect(mockMembership).not.toHaveBeenCalled()
      expect(mockDb).not.toHaveBeenCalled()
    })
  })

  describe('GET', () => {
    it("reads only the session user's rows, never request input", async () => {
      results.war_personal_teams = { data: [TEAM_ROW], error: null }
      const response = await route.GET(
        new NextRequest(`${url}?user_id=someone-else&guild=OTHER`)
      )
      expect(response.status).toBe(200)
      const eqs = teamChains()[0]!.eq.mock.calls
      expect(eqs).toEqual([['user_id', ME]])
      const body = await response.json()
      expect(body.teams[0]).toMatchObject({ id: TEAM_ID, linePosition: null })
      expect(JSON.stringify(body)).not.toContain('user_id')
      expect(response.headers.get('Cache-Control')).toBe('private, no-store')
    })

    it('fails, rather than showing no teams, when the read fails', async () => {
      results.war_personal_teams = { data: null, error: { message: 'boom' } }
      expect(
        (await route.GET(new NextRequest(url))).status
      ).toBeGreaterThanOrEqual(500)
    })
  })

  describe('POST', () => {
    const body = {
      side: 'defense',
      name: ' Wall one ',
      priority: 1,
      heroes: [
        { unitId: 'alphaOne', role: 'core' },
        { unitId: 'mowFour', role: 'mow' }
      ]
    }

    it('inserts for the session user and ignores an owner in the body', async () => {
      const response = await route.POST(
        withBody('POST', {
          ...body,
          user_id: 'someone-else',
          guild_code: 'OTHER'
        })
      )
      expect(response.status).toBe(201)
      const insert = teamChains().find((c) => c.insert.mock.calls.length > 0)!
      const row = insert.insert.mock.calls[0]![0]
      expect(row).toMatchObject({
        user_id: ME,
        side: 'defense',
        name: 'Wall one'
      })
      expect(row).not.toHaveProperty('guild_code')
      expect(JSON.stringify(row)).not.toContain('someone-else')
    })

    it('rejects an unknown hero before anything is written', async () => {
      const response = await route.POST(
        withBody('POST', {
          ...body,
          heroes: [{ unitId: 'nobody', role: 'core' }]
        })
      )
      expect(response.status).toBe(400)
      expect(teamChains().some((c) => c.insert.mock.calls.length > 0)).toBe(
        false
      )
    })

    it('stops at the per-side cap', async () => {
      results.war_personal_teams = { data: null, error: null, count: 20 }
      const response = await route.POST(withBody('POST', body))
      expect(response.status).toBe(400)
      expect(teamChains().some((c) => c.insert.mock.calls.length > 0)).toBe(
        false
      )
    })

    it('reports a repeated name as a validation error', async () => {
      singleResult = {
        data: null,
        error: { code: '23505', message: 'duplicate' }
      }
      const response = await route.POST(withBody('POST', body))
      expect(response.status).toBe(400)
    })

    it('rejects invalid JSON', async () => {
      const response = await route.POST(
        new NextRequest(url, { method: 'POST', body: '{nope' })
      )
      expect(response.status).toBe(400)
    })
  })

  describe('PATCH', () => {
    it('scopes the update to the id and the session user', async () => {
      const response = await route.PATCH(
        withBody('PATCH', {
          id: TEAM_ID,
          name: 'Renamed',
          user_id: 'someone-else'
        })
      )
      expect(response.status).toBe(200)
      const update = teamChains().find((c) => c.update.mock.calls.length > 0)!
      expect(update.update.mock.calls[0]![0]).toEqual({ name: 'Renamed' })
      expect(update.eq.mock.calls).toEqual([
        ['id', TEAM_ID],
        ['user_id', ME]
      ])
    })

    it("answers not found for another member's team", async () => {
      results.war_personal_teams = {
        data: null,
        error: { code: 'PGRST116', message: 'no rows' }
      }
      const response = await route.PATCH(
        withBody('PATCH', { id: OTHER_TEAM_ID, name: 'Mine now' })
      )
      expect(response.status).toBe(404)
    })

    it('refuses a side change and a missing id', async () => {
      expect(
        (await route.PATCH(withBody('PATCH', { id: TEAM_ID, side: 'offense' })))
          .status
      ).toBe(400)
      expect((await route.PATCH(withBody('PATCH', { name: 'x' }))).status).toBe(
        400
      )
      expect(teamChains().some((c) => c.update.mock.calls.length > 0)).toBe(
        false
      )
    })
  })

  describe('DELETE', () => {
    it('deletes by id for the session user only', async () => {
      results.war_personal_teams = { data: { id: TEAM_ID }, error: null }
      const response = await route.DELETE(
        new NextRequest(`${url}?id=${TEAM_ID}&user_id=someone-else`, {
          method: 'DELETE'
        })
      )
      expect(response.status).toBe(200)
      const del = teamChains().find((c) => c.delete.mock.calls.length > 0)!
      expect(del.eq.mock.calls).toEqual([
        ['id', TEAM_ID],
        ['user_id', ME]
      ])
    })

    it("answers not found for another member's team", async () => {
      results.war_personal_teams = { data: null, error: null }
      const response = await route.DELETE(
        new NextRequest(`${url}?id=${OTHER_TEAM_ID}`, { method: 'DELETE' })
      )
      expect(response.status).toBe(404)
    })

    it('rejects an id that is not a uuid', async () => {
      const response = await route.DELETE(
        new NextRequest(`${url}?id=1%20or%201=1`, { method: 'DELETE' })
      )
      expect(response.status).toBe(400)
      expect(teamChains().some((c) => c.delete.mock.calls.length > 0)).toBe(
        false
      )
    })
  })

  describe('PUT line', () => {
    const put = (body: unknown) =>
      lineRoute.PUT(withBody('PUT', body, `${url}/line`))

    it('sends the ordered ids to the database function', async () => {
      const response = await put({ teamIds: [TEAM_ID, OTHER_TEAM_ID] })
      expect(response.status).toBe(200)
      expect(mockRpc).toHaveBeenCalledWith('set_war_personal_defence_line', {
        p_team_ids: [TEAM_ID, OTHER_TEAM_ID]
      })
    })

    it("answers not found when a team is not the caller's defence team", async () => {
      rpcResult = { data: null, error: { code: 'P0002', message: 'not found' } }
      expect((await put({ teamIds: [OTHER_TEAM_ID] })).status).toBe(404)
    })

    it('bounds the line before calling the database', async () => {
      const six = Array.from(
        { length: 6 },
        (_, i) => `00000000-0000-4000-8000-00000000000${i}`
      )
      expect((await put({ teamIds: six })).status).toBe(400)
      expect((await put({ teamIds: [TEAM_ID, TEAM_ID] })).status).toBe(400)
      expect((await put({ teamIds: ['nope'] })).status).toBe(400)
      expect(mockRpc).not.toHaveBeenCalled()
    })

    it('fails on a database error', async () => {
      rpcResult = { data: null, error: { code: 'XX000', message: 'boom' } }
      expect((await put({ teamIds: [TEAM_ID] })).status).toBeGreaterThanOrEqual(
        500
      )
    })
  })
})
