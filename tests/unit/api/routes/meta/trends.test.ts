import { describe, it, expect, vi, beforeEach } from 'vitest'

let mockCreateServiceClient: ReturnType<typeof vi.fn>

describe('GET /api/meta/trends', () => {
  let GET: (request: Request) => Promise<Response>
  let mockSupabase: {
    from: ReturnType<typeof vi.fn>
    rpc: ReturnType<typeof vi.fn>
  }

  beforeEach(async () => {
    vi.resetModules()

    mockCreateServiceClient = vi.fn()

    vi.doMock('@/app/lib/auth/server', () => ({
      createServiceClient: mockCreateServiceClient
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

    mockCreateServiceClient.mockReturnValue(mockSupabase)

    const routeModule = await import('@/app/api/meta/trends/route')
    GET = routeModule.GET
  })

  describe('validation', () => {
    it('returns 400 when current_season is missing', async () => {
      const request = new Request(
        'http://localhost/api/meta/trends?previous_season=44'
      )

      const response = await GET(request)
      const body = await response.json()

      expect(response.status).toBe(400)
      expect(body.error.message).toContain('current_season and previous_se')
    })

    it('returns 400 when previous_season is missing', async () => {
      const request = new Request(
        'http://localhost/api/meta/trends?current_season=45'
      )

      const response = await GET(request)
      const body = await response.json()

      expect(response.status).toBe(400)
      expect(body.error.message).toContain('current_season and previous_se')
    })
  })

  describe('successful queries', () => {
    const mockMetaData = [
      { meta_team: 'Ultramarines', damage_p90: 500000, attack_count: 100 },
      { meta_team: 'Ultramarines', damage_p90: 480000, attack_count: 80 },
      { meta_team: 'Black Templars', damage_p90: 450000, attack_count: 60 }
    ]

    beforeEach(() => {
      mockSupabase.from.mockReturnValue({
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        gte: vi.fn().mockReturnThis(),
        not: vi.fn().mockReturnThis(),
        lt: vi.fn().mockReturnThis(),
        order: vi.fn().mockReturnThis(),
        limit: vi.fn().mockResolvedValue({ data: [], error: null })
      })
      mockSupabase.rpc.mockResolvedValue({ data: [], error: null })
    })

    it('batches both seasons once and falls back on a malformed result', async () => {
      const batch = vi.fn(() => new Float64Array(1))
      vi.doMock('@/app/lib/boss-assignments/init-node-solver', () => ({
        initNodeSolver: async () => true
      }))
      vi.doMock('@/packages/solver-core/src/wasmLoader', () => ({
        plannerBatch: () => batch
      }))
      vi.resetModules()
      try {
        const route = await import('@/app/api/meta/trends/route')
        for (const damage of [150, 100]) {
          mockSupabase.from.mockReturnValueOnce({
            select: vi.fn().mockReturnThis(),
            eq: vi.fn().mockReturnThis(),
            gte: vi.fn().mockReturnThis(),
            not: async () => ({
              data: Array(512).fill({
                meta_team: 'Alpha',
                damage_p90: damage,
                attack_count: 30
              })
            })
          })
        }
        const response = await route.GET(
          new Request(
            'http://localhost/api/meta/trends?current_season=45&previous_season=44'
          )
        )
        expect((await response.json()).rising_stars).toMatchObject([
          { meta_team: 'Alpha', damage_delta_pct: 50, current_lineups: 512 }
        ])
        expect(batch).toHaveBeenCalledOnce()
      } finally {
        vi.doUnmock('@/app/lib/boss-assignments/init-node-solver')
        vi.doUnmock('@/packages/solver-core/src/wasmLoader')
      }
    })

    it('returns trends for valid seasons', async () => {
      mockSupabase.from.mockImplementation((table: string) => {
        if (table === 'meta_atlas_data') {
          return {
            select: vi.fn().mockReturnThis(),
            eq: vi.fn().mockReturnThis(),
            gte: vi.fn().mockReturnThis(),
            not: vi.fn().mockReturnThis(),
            lt: vi.fn().mockReturnThis(),
            order: vi.fn().mockReturnThis(),
            limit: vi.fn().mockResolvedValue({ data: [], error: null })
          }
        }
        return { select: vi.fn().mockReturnThis() }
      })

      const request = new Request(
        'http://localhost/api/meta/trends?current_season=45&previous_season=44'
      )

      const response = await GET(request)
      const body = await response.json()

      expect(response.status).toBe(200)
      expect(body.current_season).toBe('45')
      expect(body.previous_season).toBe('44')
      expect(body.trends).toBeDefined()
      expect(body.rising_stars).toBeDefined()
      expect(body.falling_off).toBeDefined()
      expect(body.off_meta_gems).toBeDefined()
    })

    it('applies rarity filter when provided', async () => {
      const eqMock = vi.fn().mockReturnThis()
      mockSupabase.from.mockReturnValue({
        select: vi.fn().mockReturnThis(),
        eq: eqMock,
        gte: vi.fn().mockReturnThis(),
        not: vi.fn().mockReturnThis(),
        lt: vi.fn().mockReturnThis(),
        order: vi.fn().mockReturnThis(),
        limit: vi.fn().mockResolvedValue({ data: [], error: null })
      })

      const request = new Request(
        'http://localhost/api/meta/trends?current_season=45&previous_season=44&rarity=Legendary'
      )

      await GET(request)

      expect(eqMock).toHaveBeenCalled()
    })

    it('applies rarity_set filter when provided', async () => {
      const eqMock = vi.fn().mockReturnThis()
      mockSupabase.from.mockReturnValue({
        select: vi.fn().mockReturnThis(),
        eq: eqMock,
        gte: vi.fn().mockReturnThis(),
        not: vi.fn().mockReturnThis(),
        lt: vi.fn().mockReturnThis(),
        order: vi.fn().mockReturnThis(),
        limit: vi.fn().mockResolvedValue({ data: [], error: null })
      })

      const request = new Request(
        'http://localhost/api/meta/trends?current_season=45&previous_season=44&rarity_set=L3'
      )

      await GET(request)

      expect(eqMock).toHaveBeenCalledWith('rarity_set', 'L3')
    })

    it('uses min_attacks parameter', async () => {
      const gteMock = vi.fn().mockReturnThis()
      mockSupabase.from.mockReturnValue({
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        gte: gteMock,
        not: vi.fn().mockReturnThis(),
        lt: vi.fn().mockReturnThis(),
        order: vi.fn().mockReturnThis(),
        limit: vi.fn().mockResolvedValue({ data: [], error: null })
      })

      const request = new Request(
        'http://localhost/api/meta/trends?current_season=45&previous_season=44&min_attacks=50'
      )

      await GET(request)

      expect(gteMock).toHaveBeenCalledWith('attack_count', 50)
    })

    it('calculates rising trends correctly', async () => {
      mockSupabase.from.mockImplementation((table: string) => {
        return {
          select: vi.fn().mockReturnThis(),
          eq: vi.fn().mockImplementation((col, val) => {
            if (col === 'season') {
              if (val === '45') {
                return {
                  gte: vi.fn().mockReturnThis(),
                  not: vi.fn().mockResolvedValue({
                    data: [
                      {
                        meta_team: 'Team1',
                        damage_p90: 600000,
                        attack_count: 100
                      }
                    ],
                    error: null
                  }),
                  lt: vi.fn().mockReturnThis(),
                  order: vi.fn().mockReturnThis(),
                  limit: vi.fn().mockResolvedValue({ data: [], error: null })
                }
              }
              if (val === '44') {
                return {
                  gte: vi.fn().mockReturnThis(),
                  not: vi.fn().mockResolvedValue({
                    data: [
                      {
                        meta_team: 'Team1',
                        damage_p90: 400000,
                        attack_count: 80
                      }
                    ],
                    error: null
                  }),
                  lt: vi.fn().mockReturnThis(),
                  order: vi.fn().mockReturnThis(),
                  limit: vi.fn().mockResolvedValue({ data: [], error: null })
                }
              }
            }
            return {
              gte: vi.fn().mockReturnThis(),
              not: vi.fn().mockReturnThis(),
              lt: vi.fn().mockReturnThis(),
              order: vi.fn().mockReturnThis(),
              limit: vi.fn().mockResolvedValue({ data: [], error: null })
            }
          }),
          gte: vi.fn().mockReturnThis(),
          not: vi.fn().mockReturnThis(),
          lt: vi.fn().mockReturnThis(),
          order: vi.fn().mockReturnThis(),
          limit: vi.fn().mockResolvedValue({ data: [], error: null })
        }
      })

      const request = new Request(
        'http://localhost/api/meta/trends?current_season=45&previous_season=44'
      )

      const response = await GET(request)
      const body = await response.json()

      expect(response.status).toBe(200)
    })

    it('identifies the encounter and counts the observations in each category', async () => {
      const query = {
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        gte: vi.fn().mockReturnThis(),
        not: vi.fn().mockResolvedValue({ data: mockMetaData, error: null }),
        lt: vi.fn().mockReturnThis(),
        order: vi.fn().mockReturnThis(),
        limit: vi.fn().mockResolvedValue({
          data: [
            {
              team_hash: 'example',
              team_composition: 'One, Two',
              meta_team: 'Custom',
              boss_type: 'Magnus',
              rarity: 'Mythic',
              rarity_set: 'M3',
              encounter_index: 2,
              sub_boss_name: 'Prime example',
              damage_p90: 307000,
              attack_count: 28
            }
          ],
          error: null
        })
      }
      mockSupabase.from.mockReturnValue(query)
      const response = await GET(
        new Request(
          'http://localhost/api/meta/trends?current_season=45&previous_season=44'
        )
      )
      const data = await response.json()
      expect(data.trends).toContainEqual(
        expect.objectContaining({
          meta_team: 'Ultramarines',
          current_avg_p90: 490000,
          current_usage: 180,
          current_lineups: 2,
          previous_lineups: 2
        })
      )
      expect(data.off_meta_gems[0]).toMatchObject({
        rarity_set: 'M3',
        encounter_index: 2,
        sub_boss_name: 'Prime example'
      })
      expect(data.off_meta_unavailable).toBe(false)
    })

    it('keeps the trend comparison when the smaller samples are unavailable', async () => {
      mockSupabase.from.mockReturnValue({
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        gte: vi.fn().mockReturnThis(),
        not: vi.fn().mockResolvedValue({ data: mockMetaData, error: null }),
        lt: vi.fn().mockReturnThis(),
        order: vi.fn().mockReturnThis(),
        limit: vi
          .fn()
          .mockResolvedValue({ data: null, error: { message: 'read failed' } })
      })
      const response = await GET(
        new Request(
          'http://localhost/api/meta/trends?current_season=45&previous_season=44'
        )
      )
      expect(response.status).toBe(200)
      const data = await response.json()
      expect(data.off_meta_unavailable).toBe(true)
      expect(data.trends).toHaveLength(2)
    })

    it('distinguishes a failed fallback from an empty comparison', async () => {
      mockSupabase.from.mockReturnValue({
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        gte: vi.fn().mockReturnThis(),
        not: vi.fn().mockResolvedValue({ data: [], error: null }),
        lt: vi.fn().mockReturnThis(),
        order: vi.fn().mockReturnThis(),
        limit: vi.fn().mockResolvedValue({ data: [], error: null })
      })
      mockSupabase.rpc.mockResolvedValue({
        data: null,
        error: { message: 'fallback unavailable' }
      })
      const response = await GET(
        new Request(
          'http://localhost/api/meta/trends?current_season=45&previous_season=44'
        )
      )
      expect(response.status).toBe(500)
    })

    it('falls back to RPC when materialized view returns empty', async () => {
      mockSupabase.from.mockReturnValue({
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        gte: vi.fn().mockReturnThis(),
        not: vi.fn().mockResolvedValue({ data: [], error: null }),
        lt: vi.fn().mockReturnThis(),
        order: vi.fn().mockReturnThis(),
        limit: vi.fn().mockResolvedValue({ data: [], error: null })
      })
      mockSupabase.rpc.mockResolvedValue({
        data: mockMetaData,
        error: null
      })

      const request = new Request(
        'http://localhost/api/meta/trends?current_season=45&previous_season=44'
      )

      const response = await GET(request)

      expect(response.status).toBe(200)
    })
  })

  describe('error handling', () => {
    it('returns 500 when database query throws', async () => {
      mockSupabase.from.mockImplementation(() => {
        throw new Error('Connection failed')
      })

      const request = new Request(
        'http://localhost/api/meta/trends?current_season=45&previous_season=44'
      )

      const response = await GET(request)
      const body = await response.json()

      expect(response.status).toBe(500)
      expect(body.error.message).toBe('Failed to fetch meta trends')
    })
  })
})
