import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { NextRequest } from 'next/server'
import { AuthError } from '@/app/lib/auth'

let mockRequireRole: ReturnType<typeof vi.fn>
let mockDb: ReturnType<typeof vi.fn>

describe('GET /api/guild-war/export', () => {
  let GET: (request: NextRequest) => Promise<Response>

  interface PageFixture {
    data: unknown
    error: unknown
    pageSize?: number
    failFrom?: number
  }
  function makeChain(result: PageFixture) {
    const rows = Array.isArray(result.data) ? result.data : []
    function page(start: number, end: number) {
      if (result.failFrom !== undefined && start >= result.failFrom) {
        return { data: null, count: null, error: new Error('Read interrupted') }
      }
      return {
        ...result,
        count: rows.length,
        data: result.error
          ? null
          : rows.slice(start, Math.min(end + 1, start + (result.pageSize ?? 2)))
      }
    }
    const chain: Record<string, unknown> = {
      select: vi.fn(() => chain),
      eq: vi.fn(() => chain),
      in: vi.fn(() => chain),
      order: vi.fn(() => chain),
      limit: vi.fn(() => chain),
      range: vi.fn((start: number, end: number) =>
        Promise.resolve(page(start, end))
      ),
      then: (resolve: (value: { data: unknown; error: unknown }) => unknown) =>
        Promise.resolve(page(0, 1)).then(resolve)
    }
    return chain
  }

  const matchRow = {
    war_id: 'war-1',
    opponent_guild_name: 'Enemy Guild',
    opponent_guild_code: null,
    war_status: 'completed',
    war_result: 'win',
    guild_score: 100,
    opponent_score: 80,
    war_start_date: '2026-09-01',
    war_end_date: '2026-09-02',
    war_season: 12,
    battlefield_level: 3
  }

  const zoneRow = {
    id: 'zone-1',
    war_id: 'war-1',
    zone_number: 1,
    zone_type: 'attack',
    zone_status: 'completed',
    zone_name: null,
    assigned_players: null
  }

  const attemptRow = {
    id: 'attempt-one',
    zone_id: 'zone-1',
    event_id: 'e1e1e1e1-0000-4000-8000-000000000001',
    player_id: 'p1',
    player_name: 'Player1',
    attempt_number: 1,
    attempt_status: 'completed',
    attempt_result: 'win',
    damage_dealt: 1000,
    score_earned: 50,
    attacker_units_json: null,
    attempt_start_time: null,
    attempt_end_time: null
  }

  let tableResults: Record<string, PageFixture>

  beforeEach(async () => {
    vi.resetModules()

    mockRequireRole = vi.fn().mockResolvedValue({
      profile: { role: 'officer', guild_code: 'TEST' }
    })

    tableResults = {
      guild_war_matches: { data: [matchRow], error: null },
      guild_war_zones: { data: [zoneRow], error: null },
      guild_war_participation: { data: [], error: null },
      guild_war_player_attempts: { data: [attemptRow], error: null }
    }

    const mockSupabase = {
      from: vi.fn((table: string) => {
        const result = tableResults[table]
        if (!result) throw new Error('Unexpected table')
        return makeChain(result)
      })
    }
    mockDb = vi.fn().mockResolvedValue(mockSupabase)

    vi.doMock('@/app/lib/auth', () => ({
      AuthError,
      requireRoleForApi: mockRequireRole
    }))

    vi.doMock('@/app/lib/db', () => ({
      db: mockDb
    }))

    const { withErrorHandlerMock } =
      await import('@/tests/helpers/mock-error-handler')
    vi.doMock('@/app/lib/middleware/errorHandler', () => withErrorHandlerMock)

    vi.doMock('@/app/lib/errors/AppError', () => ({
      Errors: {
        fromResponse: (status: number, body: unknown) => {
          const err = new Error(JSON.stringify(body)) as any
          err.status = status
          err.body = body
          return err
        }
      },
      rethrowIfAppError: (error: unknown) => {
        if ((error as any)?.status) throw error
      }
    }))

    const mod = await import('@/app/api/guild-war/export/route')
    GET = mod.GET
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  function makeRequest(qs = '') {
    return new NextRequest(`http://localhost/api/guild-war/export${qs}`)
  }

  it('returns 401 when not authenticated', async () => {
    mockRequireRole.mockRejectedValue(
      Object.assign(
        new AuthError('Authentication required', 'UNAUTHENTICATED'),
        { status: 401 }
      )
    )
    const res = await GET(makeRequest())
    expect(res.status).toBe(401)
  })

  it('exports every attempt and participant across shorter server pages', async () => {
    const zones = Array.from({ length: 5 }, (_, index) => ({
      ...zoneRow,
      id: 'zone-' + index,
      zone_number: index + 1
    }))
    const attempts = zones.flatMap((zone) =>
      Array.from({ length: 3 }, (_, i) => ({
        ...attemptRow,
        id: zone.id + '-example-' + i,
        zone_id: zone.id,
        attempt_number: i + 1
      }))
    )
    const members = Array.from({ length: 4 }, (_, i) => ({
      id: 'example-' + i,
      user_id: 'example-' + i,
      war_id: matchRow.war_id
    }))
    tableResults.guild_war_zones = { data: zones, error: null }
    tableResults.guild_war_player_attempts = { data: attempts, error: null }
    tableResults.guild_war_participation = { data: members, error: null }
    const res = await GET(makeRequest())
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.wars[0].zones).toHaveLength(5)
    for (const zone of body.wars[0].zones) expect(zone.attempts).toHaveLength(3)
    expect(body.wars[0].participation).toHaveLength(4)
  })
  it.each([
    'guild_war_zones',
    'guild_war_participation',
    'guild_war_player_attempts'
  ])(
    'does not download a partial file when %s is unavailable',
    async (table) => {
      tableResults[table] = {
        data: null,
        error: new Error('Example interrupted')
      }
      const res = await GET(makeRequest())
      expect(res.status).toBe(500)
      expect(await res.json()).not.toHaveProperty('wars')
    }
  )
  it('does not duplicate a row if data changes during export', async () => {
    tableResults.guild_war_player_attempts = {
      data: [attemptRow, { ...attemptRow, id: 'second' }, attemptRow],
      error: null
    }
    const res = await GET(makeRequest())
    expect(res.status).toBe(500)
  })

  it('includes attempts beyond ten thousand rows', async () => {
    tableResults.guild_war_player_attempts = {
      data: Array.from({ length: 10001 }, (_, index) => ({
        ...attemptRow,
        id: 'example-' + index,
        attempt_number: index + 1
      })),
      pageSize: 10000,
      error: null
    }
    const res = await GET(makeRequest())
    expect(res.status).toBe(200)
    const attempts = (await res.json()).wars[0].zones[0].attempts
    expect(attempts).toHaveLength(10001)
    expect(attempts[10000].attempt_number).toBe(10001)
  })
  it('does not offer a file when a later page fails', async () => {
    tableResults.guild_war_player_attempts = {
      data: [attemptRow, { ...attemptRow, id: 'second' }],
      pageSize: 1,
      failFrom: 1,
      error: null
    }
    expect((await GET(makeRequest())).status).toBe(500)
  })
  it('fails if an attempt arrived after the zone list was read', async () => {
    tableResults.guild_war_zones = { data: [], error: null }
    expect((await GET(makeRequest())).status).toBe(500)
  })

  it('emits event_id for every exported attempt', async () => {
    const res = await GET(makeRequest())
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.wars).toHaveLength(1)
    const attempts = body.wars[0].zones[0].attempts
    expect(attempts).toHaveLength(1)
    expect(attempts[0].event_id).toBe('e1e1e1e1-0000-4000-8000-000000000001')
  })

  it('omits event_id (as undefined, not null) when the stored row has none', async () => {
    tableResults.guild_war_player_attempts = {
      data: [{ ...attemptRow, event_id: null }],
      error: null
    }
    const res = await GET(makeRequest())
    const body = await res.json()
    const attempt = body.wars[0].zones[0].attempts[0]
    expect('event_id' in attempt ? attempt.event_id : undefined).toBeUndefined()
  })
})
