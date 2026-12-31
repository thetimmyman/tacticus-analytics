import { describe, it, expect, vi, beforeEach } from 'vitest'

let mockCreateServiceClient: ReturnType<typeof vi.fn>
let mockCreateClient: ReturnType<typeof vi.fn>
let mockCheckFeatureAccess: ReturnType<typeof vi.fn>
let mockGetUserAccessLevels: ReturnType<typeof vi.fn>

describe('GET /api/meta/performance-gaps', () => {
  let GET: (request: Request) => Promise<Response>
  let mockSupabase: {
    from: ReturnType<typeof vi.fn>
    rpc: ReturnType<typeof vi.fn>
  }
  let mockAuthSupabase: {
    auth: { getUser: ReturnType<typeof vi.fn> }
  }

  beforeEach(async () => {
    vi.resetModules()

    mockCreateServiceClient = vi.fn()
    mockCreateClient = vi.fn()
    mockCheckFeatureAccess = vi.fn()
    mockGetUserAccessLevels = vi.fn()

    vi.doMock('@/app/lib/auth/server', () => ({
      createServiceClient: mockCreateServiceClient,
      createClient: mockCreateClient
    }))

    vi.doMock('@/app/lib/services/feature-release-service', () => ({
      checkFeatureAccess: mockCheckFeatureAccess,
      getUserAccessLevels: mockGetUserAccessLevels
    }))

    vi.doMock('@tacticus/app-core/logger', () => ({
      legacyConsoleLogger: {
        error: vi.fn(),
        info: vi.fn(),
        debug: vi.fn(),
        warn: vi.fn()
      }
    }))

    mockSupabase = {
      from: vi.fn(),
      rpc: vi.fn()
    }

    mockAuthSupabase = {
      auth: { getUser: vi.fn() }
    }

    mockCreateServiceClient.mockReturnValue(mockSupabase)
    mockCreateClient.mockResolvedValue(mockAuthSupabase)

    const routeModule = await import('@/app/api/meta/performance-gaps/route')
    GET = routeModule.GET
  })

  describe('validation', () => {
    it('returns 400 when player_name is missing', async () => {
      const request = new Request(
        'http://localhost/api/meta/performance-gaps?guild_code=TEST&season=45'
      )

      const response = await GET(request)
      const body = await response.json()

      expect(response.status).toBe(400)
      expect(body.error.message).toContain('player_name and guild_code are')
    })

    it('returns 400 when guild_code is missing', async () => {
      const request = new Request(
        'http://localhost/api/meta/performance-gaps?player_name=TestPlayer'
      )

      const response = await GET(request)
      const body = await response.json()

      expect(response.status).toBe(400)
      expect(body.error.message).toContain('player_name and guild_code are')
    })
  })

  describe('authentication', () => {
    it('returns 401 when user is not authenticated', async () => {
      mockAuthSupabase.auth.getUser.mockResolvedValue({ data: { user: null } })

      const request = new Request(
        'http://localhost/api/meta/performance-gaps?player_name=TestPlayer&guild_code=TEST&season=45'
      )

      const response = await GET(request)
      const body = await response.json()

      expect(response.status).toBe(401)
      expect(body.error.message).toBe('Authentication required')
    })
  })

  describe('guild access', () => {
    beforeEach(() => {
      mockAuthSupabase.auth.getUser.mockResolvedValue({
        data: { user: { id: 'user-123' } }
      })
    })

    it('returns 403 when user tries to view another guild', async () => {
      mockGetUserAccessLevels.mockResolvedValue({
        guild_code: 'OTHER',
        is_app_admin: false
      })

      const request = new Request(
        'http://localhost/api/meta/performance-gaps?player_name=TestPlayer&guild_code=TEST&season=45'
      )

      const response = await GET(request)
      const body = await response.json()

      expect(response.status).toBe(403)
      expect(body.error.message).toContain('You can only view performance ')
    })

    it('allows app admin to view any guild', async () => {
      mockGetUserAccessLevels.mockResolvedValue({
        guild_code: 'OTHER',
        is_app_admin: true
      })
      mockCheckFeatureAccess.mockResolvedValue({ has_access: true })
      mockSupabase.rpc.mockResolvedValue({ data: [], error: null })

      const request = new Request(
        'http://localhost/api/meta/performance-gaps?player_name=TestPlayer&guild_code=TEST&season=45'
      )

      const response = await GET(request)

      expect(response.status).toBe(200)
    })
  })

  describe('feature access', () => {
    beforeEach(() => {
      mockAuthSupabase.auth.getUser.mockResolvedValue({
        data: { user: { id: 'user-123' } }
      })
      mockGetUserAccessLevels.mockResolvedValue({
        guild_code: 'TEST',
        is_app_admin: false
      })
    })

    it('returns 403 when user lacks meta_atlas access', async () => {
      mockCheckFeatureAccess.mockResolvedValue({
        has_access: false,
        stage: 'beta',
        reason: 'Feature in beta'
      })

      const request = new Request(
        'http://localhost/api/meta/performance-gaps?player_name=TestPlayer&guild_code=TEST&season=45'
      )

      const response = await GET(request)
      const body = await response.json()

      expect(response.status).toBe(403)
      expect(body.error.message).toContain('Meta Atlas feature access requ')
      expect(body.error.metadata?.stage).toBe('beta')
    })
  })

  describe('successful queries', () => {
    const mockPlayerTeams = [
      {
        boss_type: 'Hive_Tyrant',
        rarity: 'Legendary',
        set_num: 2,
        rarity_set: 'L2',
        encounter_index: 0,
        team_hash: 'abc123',
        team_composition: 'Hero1, Hero2, Hero3, Hero4, Hero5',
        attack_count: 10,
        boss_name: 'Hive Tyrant',
        meta_team: 'Other',
        avg_damage: 300000
      }
    ]

    const mockMetaData = [
      {
        team_hash: 'abc123',
        boss_type: 'Hive_Tyrant',
        rarity: 'Legendary',
        set_num: 2,
        rarity_set: 'L2',
        encounter_index: 0,
        season: '45',
        damage_avg: 400000,
        damage_p75: 450000,
        damage_p90: 500000,
        attack_count: 100
      }
    ]

    beforeEach(() => {
      mockAuthSupabase.auth.getUser.mockResolvedValue({
        data: { user: { id: 'user-123' } }
      })
      mockGetUserAccessLevels.mockResolvedValue({
        guild_code: 'TEST',
        is_app_admin: false
      })
      mockCheckFeatureAccess.mockResolvedValue({ has_access: true })
    })

    function readBenchmarks(data: unknown[], error: unknown = null) {
      const query = {
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        in: vi.fn().mockReturnThis(),
        gte: vi.fn().mockReturnThis(),
        order: vi.fn().mockReturnThis(),
        range: vi.fn().mockResolvedValue({ data, count: data.length, error })
      }
      mockSupabase.from.mockReturnValue(query)
      return query
    }

    const requestFor = (options = '') =>
      new Request(
        'http://localhost/api/meta/performance-gaps?player_name=TestPlayer&guild_code=TEST' +
          options
      )

    it('resolves the current season once and matches the same boss, stage and encounter', async () => {
      mockSupabase.rpc
        .mockResolvedValueOnce({ data: '45', error: null })
        .mockResolvedValueOnce({ data: mockPlayerTeams, error: null })
      const query = readBenchmarks([
        ...mockMetaData,
        { ...mockMetaData[0], set_num: 3, damage_avg: 650000 },
        { ...mockMetaData[0], encounter_index: 1, damage_avg: 700000 },
        { ...mockMetaData[0], boss_type: 'Magnus', damage_avg: 800000 }
      ])
      const response = await GET(requestFor())
      expect(response.status).toBe(200)
      expect(mockSupabase.rpc).toHaveBeenNthCalledWith(1, 'get_current_season')
      expect(mockSupabase.rpc).toHaveBeenNthCalledWith(
        2,
        'get_player_team_usage',
        { p_player_name: 'TestPlayer', p_guild_code: 'TEST', p_season: '45' }
      )
      expect(query.eq).toHaveBeenCalledWith('season', '45')
      expect(query.gte).toHaveBeenCalledWith('attack_count', 20)
      expect(query.in).toHaveBeenCalledWith('team_hash', ['abc123'])
      expect(await response.json()).toMatchObject({
        season: '45',
        summary: { teams_with_meta_data: 1, gaps_found: 1 },
        all_teams: [
          {
            meta_avg_damage: 400000,
            meta_attack_count: 100,
            is_gap: true,
            vs_average_pct: -25,
            encounter_index: 0,
            rarity_set: 'L2'
          }
        ],
        gaps: [{ gap_percentage: 25, improvement_potential: 100000 }]
      })
    })

    it('skips the benchmark read if no lineup meets the minimum and keeps the selected season', async () => {
      mockSupabase.rpc.mockResolvedValue({ data: mockPlayerTeams, error: null })
      const response = await GET(requestFor('&season=42&min_attacks=11'))
      expect(response.status).toBe(200)
      expect(mockSupabase.rpc).toHaveBeenCalledTimes(1)
      expect(mockSupabase.from).not.toHaveBeenCalled()
      expect(await response.json()).toMatchObject({
        season: '42',
        summary: {
          teams_analyzed: 1,
          teams_skipped_low_attacks: 1,
          teams_with_meta_data: 0
        }
      })
    })

    it('fails clearly if the current season cannot be read', async () => {
      mockSupabase.rpc.mockResolvedValue({ data: null, error: null })
      const response = await GET(requestFor())
      expect(response.status).toBe(500)
      expect(mockSupabase.rpc).toHaveBeenCalledTimes(1)
      expect(mockSupabase.from).not.toHaveBeenCalled()
    })

    it('does not report a clean result if a benchmark read fails', async () => {
      mockSupabase.rpc.mockResolvedValue({ data: mockPlayerTeams, error: null })
      readBenchmarks([], { message: 'Unavailable' })
      const response = await GET(requestFor('&season=45'))
      expect(response.status).toBe(500)
    })

    it('collects a shortened server page before matching the lineup', async () => {
      mockSupabase.rpc.mockResolvedValue({ data: mockPlayerTeams, error: null })
      const query = readBenchmarks([])
      query.range
        .mockResolvedValueOnce({
          data: [{ ...mockMetaData[0], set_num: 1 }],
          count: 2,
          error: null
        })
        .mockResolvedValueOnce({ data: mockMetaData, count: 2, error: null })
      const response = await GET(requestFor('&season=45'))
      expect(response.status).toBe(200)
      expect(query.range).toHaveBeenNthCalledWith(2, 1, 1000)
      expect(await response.json()).toMatchObject({
        summary: { teams_with_meta_data: 1 }
      })
    })
    it.each(['limit=-1', 'min_gap_pct=NaN', 'min_attacks=1.5'])(
      'validates the filter %s before making a query',
      async (option) => {
        const response = await GET(requestFor('&' + option))
        expect(response.status).toBe(400)
        expect(mockSupabase.rpc).not.toHaveBeenCalled()
      }
    )
    it('splits a long list of unique team hashes into bounded reads without losing lineups', async () => {
      const hashes = Array.from({ length: 205 }, (_, index) => 'team-' + index)
      mockSupabase.rpc.mockResolvedValue({
        data: hashes.map((team_hash) => ({ ...mockPlayerTeams[0], team_hash })),
        error: null
      })
      const query = readBenchmarks([])
      const response = await GET(requestFor('&season=45'))
      expect(response.status).toBe(200)
      const batches = query.in.mock.calls.map(([, batch]) => batch as string[])
      expect(batches.flat()).toEqual(hashes)
      expect(batches.every((batch) => batch.length <= 100)).toBe(true)
      expect(query.eq).toHaveBeenCalledTimes(batches.length)
      expect(await response.json()).toMatchObject({
        summary: { teams_analyzed: 205, teams_no_meta_match: 205 }
      })
    })

    it('returns empty gaps when no player data found', async () => {
      mockSupabase.rpc.mockResolvedValue({ data: [], error: null })

      const request = new Request(
        'http://localhost/api/meta/performance-gaps?player_name=TestPlayer&guild_code=TEST&season=45'
      )

      const response = await GET(request)
      const body = await response.json()

      expect(response.status).toBe(200)
      expect(body.player_name).toBe('TestPlayer')
      expect(body.guild_code).toBe('TEST')
      expect(body.gaps).toEqual([])
      expect(body.message).toBe('No battle data found for this player')
    })

    it('returns performance gaps for player', async () => {
      mockSupabase.rpc.mockResolvedValue({ data: mockPlayerTeams, error: null })
      readBenchmarks(mockMetaData)

      const request = new Request(
        'http://localhost/api/meta/performance-gaps?player_name=TestPlayer&guild_code=TEST&season=45'
      )

      const response = await GET(request)
      const body = await response.json()

      expect(response.status).toBe(200)
      expect(body.player_name).toBe('TestPlayer')
      expect(body.gaps).toBeDefined()
      expect(body.all_teams).toBeDefined()
      expect(body.summary).toBeDefined()
    })

    it('includes tier distribution in summary', async () => {
      mockSupabase.rpc.mockResolvedValue({ data: mockPlayerTeams, error: null })
      readBenchmarks(mockMetaData)

      const request = new Request(
        'http://localhost/api/meta/performance-gaps?player_name=TestPlayer&guild_code=TEST&season=45'
      )

      const response = await GET(request)
      const body = await response.json()

      expect(response.status).toBe(200)
      expect(body.summary.tier_distribution).toBeDefined()
      expect(body.summary.tier_distribution).toHaveProperty('elite')
      expect(body.summary.tier_distribution).toHaveProperty('excellent')
      expect(body.summary.tier_distribution).toHaveProperty('above_average')
      expect(body.summary.tier_distribution).toHaveProperty('average')
      expect(body.summary.tier_distribution).toHaveProperty('below_average')
      expect(body.summary.tier_distribution).toHaveProperty('needs_improvement')
    })

    it('applies min_attacks filter', async () => {
      mockSupabase.rpc.mockResolvedValue({
        data: [
          ...mockPlayerTeams,
          { ...mockPlayerTeams[0], encounter_index: 1, attack_count: 4 }
        ],
        error: null
      })
      readBenchmarks(mockMetaData)

      const request = new Request(
        'http://localhost/api/meta/performance-gaps?player_name=TestPlayer&guild_code=TEST&season=45&min_attacks=5'
      )

      const response = await GET(request)
      const body = await response.json()

      expect(response.status).toBe(200)
      expect(body.summary).toMatchObject({
        teams_analyzed: 2,
        teams_with_meta_data: 1,
        teams_skipped_low_attacks: 1
      })
      expect(body.all_teams).toMatchObject([{ attack_count: 10 }])
    })

    it('applies min_gap_pct filter', async () => {
      // 25% and 12.5% below the 400000 average; the default threshold keeps both.
      mockSupabase.rpc.mockResolvedValue({
        data: [
          ...mockPlayerTeams,
          { ...mockPlayerTeams[0], encounter_index: 1, avg_damage: 350000 }
        ],
        error: null
      })
      readBenchmarks([
        ...mockMetaData,
        { ...mockMetaData[0], encounter_index: 1 }
      ])

      const request = new Request(
        'http://localhost/api/meta/performance-gaps?player_name=TestPlayer&guild_code=TEST&season=45&min_gap_pct=15'
      )

      const response = await GET(request)
      const body = await response.json()

      expect(response.status).toBe(200)
      expect(body.summary).toMatchObject({
        teams_with_meta_data: 2,
        gaps_found: 1
      })
      expect(body.gaps).toMatchObject([{ gap_percentage: 25 }])
    })

    it('applies limit parameter', async () => {
      mockSupabase.rpc.mockResolvedValue({
        data: [
          { ...mockPlayerTeams[0], encounter_index: 1, avg_damage: 350000 },
          ...mockPlayerTeams
        ],
        error: null
      })
      readBenchmarks([
        ...mockMetaData,
        { ...mockMetaData[0], encounter_index: 1 }
      ])

      const request = new Request(
        'http://localhost/api/meta/performance-gaps?player_name=TestPlayer&guild_code=TEST&season=45&limit=1'
      )

      const response = await GET(request)
      const body = await response.json()

      expect(response.status).toBe(200)
      expect(body.summary.gaps_found).toBe(2)
      expect(body.gaps).toMatchObject([{ gap_percentage: 25 }])
    })

    it('includes top_performers and watch_list in summary', async () => {
      mockSupabase.rpc.mockResolvedValue({ data: mockPlayerTeams, error: null })
      readBenchmarks(mockMetaData)

      const request = new Request(
        'http://localhost/api/meta/performance-gaps?player_name=TestPlayer&guild_code=TEST&season=45'
      )

      const response = await GET(request)
      const body = await response.json()

      expect(response.status).toBe(200)
      expect(body.summary.top_performers).toBeDefined()
      expect(body.summary.watch_list).toBeDefined()
    })
  })

  describe('error handling', () => {
    beforeEach(() => {
      mockAuthSupabase.auth.getUser.mockResolvedValue({
        data: { user: { id: 'user-123' } }
      })
      mockGetUserAccessLevels.mockResolvedValue({
        guild_code: 'TEST',
        is_app_admin: false
      })
      mockCheckFeatureAccess.mockResolvedValue({ has_access: true })
    })

    it('returns 500 when RPC fails', async () => {
      mockSupabase.rpc.mockResolvedValue({
        data: null,
        error: { message: 'RPC failed' }
      })

      const request = new Request(
        'http://localhost/api/meta/performance-gaps?player_name=TestPlayer&guild_code=TEST&season=45'
      )

      const response = await GET(request)
      const body = await response.json()

      expect(response.status).toBe(500)
      expect(body.error.message).toContain('Failed to fetch player team us')
    })

    it('returns 500 when exception is thrown', async () => {
      mockSupabase.rpc.mockImplementation(() => {
        throw new Error('Connection failed')
      })

      const request = new Request(
        'http://localhost/api/meta/performance-gaps?player_name=TestPlayer&guild_code=TEST&season=45'
      )

      const response = await GET(request)
      const body = await response.json()

      expect(response.status).toBe(500)
      expect(body.error.message).toContain('Failed to analyze performance ')
    })
  })
})
