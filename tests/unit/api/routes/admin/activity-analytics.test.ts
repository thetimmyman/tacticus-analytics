import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
vi.mock('@/app/lib/player-mapping-relations', () => ({
  CURRENT_USER_PLAYER_MAPPING: 'player_mapping'
}))
import { NextRequest } from 'next/server'

let mockCreateClient: ReturnType<typeof vi.fn>

const dayMs = 24 * 60 * 60 * 1000

const createAdminProfileQuery = (isAdmin = true) => ({
  select: vi.fn().mockReturnThis(),
  eq: vi.fn().mockReturnThis(),
  single: vi.fn().mockResolvedValue({ data: { is_app_admin: isAdmin } })
})

describe('/api/admin/activity-analytics', () => {
  let GET: (request: NextRequest) => Promise<Response>
  let mockSupabase: {
    auth: { getUser: ReturnType<typeof vi.fn> }
    from: ReturnType<typeof vi.fn<(table: string) => unknown>>
  }

  beforeEach(async () => {
    vi.resetModules()

    mockCreateClient = vi.fn()

    vi.doMock('@/app/lib/auth/server', () => ({
      createClient: mockCreateClient,
      createServiceClient: vi.fn(() => mockSupabase)
    }))

    mockSupabase = {
      auth: { getUser: vi.fn() },
      from: vi.fn()
    }

    mockCreateClient.mockResolvedValue(mockSupabase)

    const routeModule = await import('@/app/api/admin/activity-analytics/route')
    GET = routeModule.GET
  })

  describe('GET /api/admin/activity-analytics', () => {
    it('returns 401 when not authenticated', async () => {
      mockSupabase.auth.getUser.mockResolvedValue({ data: { user: null } })

      const request = new NextRequest(
        'http://localhost/api/admin/activity-analytics'
      )
      const response = await GET(request)
      const body = await response.json()

      expect(response.status).toBe(401)
      expect(body.error.message).toBe('Unauthorized')
      expect(body.error.metadata.error).toBe('Unauthorized')
      expect(mockSupabase.from).not.toHaveBeenCalled()
    })

    it('returns 403 when user is not admin', async () => {
      mockSupabase.auth.getUser.mockResolvedValue({
        data: { user: { id: 'user-1' } }
      })
      mockSupabase.from.mockReturnValue(createAdminProfileQuery(false))

      const request = new NextRequest(
        'http://localhost/api/admin/activity-analytics'
      )
      const response = await GET(request)
      const body = await response.json()

      expect(response.status).toBe(403)
      expect(body.error.message).toBe('Forbidden')
      expect(body.error.metadata.error).toBe('Forbidden')
      expect(mockSupabase.from).toHaveBeenCalledTimes(1)
      expect(mockSupabase.from).toHaveBeenCalledWith('player_mapping')
    })

    const now = Date.parse('2026-07-04T15:42:00Z')
    const guilds = [
      { guild_code: 'GUILD1', display_name: 'Guild One', cluster_code: 'CL1' },
      { guild_code: 'GUILD2', display_name: 'Guild Two', cluster_code: 'CL1' },
      { guild_code: 'GUILD3', display_name: 'Guild Three', cluster_code: 'CL2' }
    ]
    const member = (
      id: number,
      seen: number | null,
      guild: string | null = 'GUILD1',
      role: string | null = 'member'
    ) => ({
      id,
      guild_code: guild,
      role,
      last_active_at: seen === null ? null : new Date(seen).toISOString()
    })

    function table(rows: unknown[]) {
      return {
        select: vi.fn().mockReturnThis(),
        order: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        not: vi.fn().mockReturnThis(),
        in: vi.fn().mockReturnThis(),
        range: vi.fn(async (from: number) => ({
          data: rows.slice(from, from + 2),
          error: null as null | { message: string },
          count: rows.length
        }))
      }
    }
    function setup(
      users: ReturnType<typeof member>[] = [],
      visibleGuilds = guilds
    ) {
      vi.spyOn(Date, 'now').mockReturnValue(now)
      mockSupabase.auth.getUser.mockResolvedValue({
        data: { user: { id: 'user-1' } }
      })
      const players = table(users)
      const configs = table(guilds)
      const visible = table(visibleGuilds)
      const names = table([
        { cluster_code: 'CL1', display_name: 'First cluster' }
      ])
      mockSupabase.from
        .mockReturnValueOnce(createAdminProfileQuery(true))
        .mockImplementation((name: string) => {
          if (name === 'player_mapping') return players
          if (name === 'clusters') return names
          return configs
        })
      mockCreateClient.mockResolvedValue({
        auth: mockSupabase.auth,
        from: (name: string) =>
          name === 'guild_config' ? visible : mockSupabase.from(name)
      })
      return { players, configs, visible, names }
    }
    afterEach(() => vi.restoreAllMocks())
    const report = (params = 'days_back=7') =>
      GET(
        new NextRequest(
          'http://localhost/api/admin/activity-analytics?' + params
        )
      )

    it('returns aggregated activity and filter labels with no player details', async () => {
      const { players } = setup([
        member(1, now, 'GUILD1', 'leader'),
        member(2, now - 10 * dayMs, 'GUILD2'),
        member(3, now - dayMs, null, null),
        member(4, null, 'GUILD1', 'officer')
      ])
      const response = await report()
      expect(response.status).toBe(200)
      const body = await response.json()
      expect(body.summary).toMatchObject({
        totalClaimedUsers: 4,
        activeCount: 2,
        inactiveCount: 2,
        activityRate: 50,
        daysBack: 7,
        unrecordedCount: 1
      })
      expect(body.dailyActivity).toHaveLength(7)
      expect(body.filters.guilds).toEqual(guilds)
      expect(body.filters.clusters).toEqual(['CL1', 'CL2'])
      expect(body.guildActivity).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            guild_code: 'GUILD1',
            guild_name: 'Guild One',
            active: 1,
            total: 2
          }),
          expect.objectContaining({
            guild_code: 'Unknown',
            guild_name: 'Unknown',
            active: 1,
            total: 1
          })
        ])
      )
      expect(body.clusterActivity).toContainEqual(
        expect.objectContaining({
          cluster: 'CL1',
          name: 'First cluster',
          total: 3
        })
      )
      expect(body.roleActivity).toContainEqual(
        expect.objectContaining({ role: 'Unknown', total: 1 })
      )
      expect(players.range).toHaveBeenNthCalledWith(2, 2, 1001)
      expect(players.eq).toHaveBeenCalledWith('is_current', true)
      expect(players.not).toHaveBeenCalledWith('user_id', 'is', null)
      expect(players.select).toHaveBeenCalledWith(
        'id,guild_code,role,last_active_at',
        { count: 'exact' }
      )
      expect(JSON.stringify(body)).not.toContain('last_active_at')
    })
    it('includes both boundary instants and counts each recently seen profile once', async () => {
      const cutoff = now - 7 * dayMs
      setup([
        member(1, cutoff),
        member(2, cutoff - 1),
        member(3, cutoff + dayMs),
        member(4, now),
        member(5, now + 1000),
        member(6, null)
      ])
      const body = await (await report()).json()
      expect(body.summary.activeCount).toBe(3)
      expect(body.summary.unrecordedCount).toBe(2)
      expect(
        body.dailyActivity.map((day: { count: number }) => day.count)
      ).toEqual([1, 1, 0, 0, 0, 0, 1])
      expect(body.dailyActivity[0].from).toBe(new Date(cutoff).toISOString())
      expect(body.dailyActivity[6].until).toBe(new Date(now).toISOString())
    })
    it('applies guild, cluster and role selection to the actual query', async () => {
      const { players } = setup()
      expect(
        (await report('guild_code=GUILD1&cluster_code=CL1&role=leader')).status
      ).toBe(200)
      expect(players.eq).toHaveBeenCalledWith('guild_code', 'GUILD1')
      expect(players.eq).toHaveBeenCalledWith('role', 'leader')
      expect(players.in).toHaveBeenCalledWith('guild_code', [
        'GUILD1',
        'GUILD2'
      ])
    })
    it('never expands a missing cluster to all guilds', async () => {
      const { players } = setup([member(1, now)])
      const body = await (await report('cluster_code=unavailable')).json()
      expect(body.summary.totalClaimedUsers).toBe(0)
      expect(body.guildActivity).toEqual([])
      expect(players.range).not.toHaveBeenCalled()
    })
    it('retains the member-visible scope of selectors', async () => {
      setup([], guilds.slice(0, 1))
      const body = await (await report()).json()
      expect(body.filters.guilds).toEqual(guilds.slice(0, 1))
      expect(body.filters.clusters).toEqual(['CL1'])
    })

    it.each([
      ['99999', 365],
      ['366', 365],
      ['0', 1],
      ['-25', 1],
      ['not-a-number', 30]
    ])('clamps days_back=%s to %d', async (rawDaysBack, expectedDaysBack) => {
      setup()
      const response = await report('days_back=' + rawDaysBack)
      const body = await response.json()
      expect(response.status).toBe(200)
      expect(body.summary.daysBack).toBe(expectedDaysBack)
      expect(body.dailyActivity).toHaveLength(expectedDaysBack)
    })
    it.each(['players', 'configs', 'visible'] as const)(
      'returns no partial numbers if %s fails',
      async (table) => {
        const db = setup([member(1, now)])
        db[table].range.mockResolvedValueOnce({
          data: [],
          count: 0,
          error: { message: 'DB error' }
        })
        const response = await report()
        expect(response.status).toBe(500)
        expect(await response.text()).not.toContain('DB error')
      }
    )
  })
})
