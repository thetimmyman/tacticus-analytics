import { describe, it, expect, vi, beforeEach } from 'vitest'
import { atlasRow } from '@/tests/unit/meta/atlas-rows'

let mockCreateServiceClient: ReturnType<typeof vi.fn>
let mockCreateClient: ReturnType<typeof vi.fn>
let mockCheckFeatureAccess: ReturnType<typeof vi.fn>

describe('POST /api/meta/boss-recommendations-batch', () => {
  let POST: (request: Request) => Promise<Response>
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

    vi.doMock('@/app/lib/auth/server', () => ({
      createServiceClient: mockCreateServiceClient,
      createClient: mockCreateClient
    }))

    vi.doMock('@/app/lib/services/feature-release-service', () => ({
      checkFeatureAccess: mockCheckFeatureAccess
    }))

    vi.doMock('@/app/lib/meta/dag-progression', () => ({
      resolveDagProgression: vi
        .fn()
        .mockResolvedValue({ error: 'Not implemented' })
    }))

    vi.doMock('@/app/lib/meta/roster-input', () => ({
      parseRosterPayload: vi.fn().mockReturnValue({ roster: null })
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

    const routeModule =
      await import('@/app/api/meta/boss-recommendations-batch/route')
    POST = routeModule.POST
  })

  describe('authentication', () => {
    it('returns 401 when user is not authenticated', async () => {
      mockAuthSupabase.auth.getUser.mockResolvedValue({ data: { user: null } })

      const request = new Request(
        'http://localhost/api/meta/boss-recommendations-batch',
        {
          method: 'POST',
          body: JSON.stringify({ boss_types: ['Hive_Tyrant'] })
        }
      )

      const response = await POST(request)
      const body = await response.json()

      expect(response.status).toBe(401)
      expect(body.error.message).toBe('Authentication required')
    })
  })

  describe('feature access', () => {
    beforeEach(() => {
      mockAuthSupabase.auth.getUser.mockResolvedValue({
        data: { user: { id: 'user-123' } }
      })
    })

    it('returns 403 when user lacks meta_atlas access', async () => {
      mockCheckFeatureAccess.mockResolvedValue({
        has_access: false,
        stage: 'beta',
        reason: 'Feature in beta'
      })

      const request = new Request(
        'http://localhost/api/meta/boss-recommendations-batch',
        {
          method: 'POST',
          body: JSON.stringify({ boss_types: ['Hive_Tyrant'] })
        }
      )

      const response = await POST(request)
      const body = await response.json()

      expect(response.status).toBe(403)
      expect(body.error.message).toContain('Meta Atlas feature access requ')
      expect(body.error.metadata?.stage).toBe('beta')
    })
  })

  describe('validation', () => {
    beforeEach(() => {
      mockAuthSupabase.auth.getUser.mockResolvedValue({
        data: { user: { id: 'user-123' } }
      })
      mockCheckFeatureAccess.mockResolvedValue({ has_access: true })
    })

    it('returns 400 when boss_types is missing', async () => {
      const request = new Request(
        'http://localhost/api/meta/boss-recommendations-batch',
        {
          method: 'POST',
          body: JSON.stringify({})
        }
      )

      const response = await POST(request)
      const body = await response.json()

      expect(response.status).toBe(400)
      expect(body.error.message).toBe('boss_types array is required')
    })

    it('returns 400 when boss_types is not an array', async () => {
      const request = new Request(
        'http://localhost/api/meta/boss-recommendations-batch',
        {
          method: 'POST',
          body: JSON.stringify({ boss_types: 'Hive_Tyrant' })
        }
      )

      const response = await POST(request)
      const body = await response.json()

      expect(response.status).toBe(400)
      expect(body.error.message).toBe('boss_types array is required')
    })

    it('returns 400 when boss_types is empty', async () => {
      const request = new Request(
        'http://localhost/api/meta/boss-recommendations-batch',
        {
          method: 'POST',
          body: JSON.stringify({ boss_types: [] })
        }
      )

      const response = await POST(request)
      const body = await response.json()

      expect(response.status).toBe(400)
      expect(body.error.message).toBe('boss_types array is required')
    })

    it('returns 400 when boss_types exceeds 50', async () => {
      const manyBossTypes = Array(51).fill('Hive_Tyrant')

      const request = new Request(
        'http://localhost/api/meta/boss-recommendations-batch',
        {
          method: 'POST',
          body: JSON.stringify({ boss_types: manyBossTypes })
        }
      )

      const response = await POST(request)
      const body = await response.json()

      expect(response.status).toBe(400)
      expect(body.error.message).toContain('Maximum 50 boss types per requ')
    })

    it('returns 400 for invalid roster payload', async () => {
      const { parseRosterPayload } = await import('@/app/lib/meta/roster-input')
      vi.mocked(parseRosterPayload).mockReturnValue({
        roster: null,
        error: 'Invalid roster'
      })

      const request = new Request(
        'http://localhost/api/meta/boss-recommendations-batch',
        {
          method: 'POST',
          body: JSON.stringify({ boss_types: ['Hive_Tyrant'], roster: 'bad' })
        }
      )

      const response = await POST(request)
      const body = await response.json()

      expect(response.status).toBe(400)
      expect(body.error.message).toBe('Invalid roster')
    })
  })

  describe('successful queries', () => {
    const mockMetaAtlasData = [
      atlasRow({
        team_hash: 'abc123',
        team_composition: 'Hero1, Hero2, Hero3',
        meta_team: 'Ultramarines',
        rarity_set: 'L3',
        sub_boss_name: 'Main',
        boss_type: 'Hive_Tyrant',
        encounter_index: 0,
        typical_damage: 350000,
        season: '45'
      }),
      atlasRow({
        team_hash: 'few',
        rarity_set: 'L3',
        boss_type: 'Hive_Tyrant',
        encounter_index: 0,
        players: 3,
        guilds: 1,
        run_median: 800000,
        season: '45'
      })
    ]

    const mockBossMappings = [
      { boss_type: 'Hive_Tyrant', boss_name: 'Hive Tyrant', encounter_index: 0 }
    ]

    const createChainableQueryMock = (
      resolveData: Record<string, unknown>[],
      trackers?: { or?: ReturnType<typeof vi.fn> }
    ) => {
      const result = { data: resolveData, error: null }
      const chainable: Record<string, unknown> = {}
      chainable.select = vi.fn().mockReturnValue(chainable)
      chainable.in = vi.fn().mockReturnValue(chainable)
      chainable.or = (trackers?.or || vi.fn()).mockReturnValue(chainable)
      chainable.not = vi.fn().mockReturnValue(chainable)
      chainable.order = vi.fn().mockReturnValue(chainable)
      chainable.limit = vi.fn().mockReturnValue(chainable)
      chainable.range = vi.fn().mockReturnValue(chainable)
      chainable.like = vi.fn().mockReturnValue(chainable)
      chainable.maybeSingle = vi
        .fn()
        .mockResolvedValue({ data: resolveData[0] ?? null, error: null })
      chainable.then = (
        onFulfilled?: (value: typeof result) => unknown,
        onRejected?: (reason: unknown) => unknown
      ) => {
        return Promise.resolve(result).then(onFulfilled, onRejected)
      }
      return chainable
    }

    const createBossMappingMock = (resolveData: Record<string, unknown>[]) => {
      const result = { data: resolveData, error: null }
      const chainable: Record<string, unknown> = {}
      chainable.select = vi.fn().mockReturnValue(chainable)
      chainable.in = vi.fn().mockReturnValue(chainable)
      chainable.then = (
        onFulfilled?: (value: typeof result) => unknown,
        onRejected?: (reason: unknown) => unknown
      ) => {
        return Promise.resolve(result).then(onFulfilled, onRejected)
      }
      return chainable
    }

    beforeEach(() => {
      mockAuthSupabase.auth.getUser.mockResolvedValue({
        data: { user: { id: 'user-123' } }
      })
      mockCheckFeatureAccess.mockResolvedValue({ has_access: true })

      mockSupabase.from.mockImplementation((table: string) => {
        if (table === 'meta_atlas_data') {
          return createChainableQueryMock(mockMetaAtlasData)
        }
        if (table === 'boss_mapping') {
          return createBossMappingMock(mockBossMappings)
        }
        return { select: vi.fn().mockReturnThis() }
      })
    })

    it('identifies a failed plan by stage and encounter', async () => {
      const { parseRosterPayload } = await import('@/app/lib/meta/roster-input')
      vi.mocked(parseRosterPayload).mockReturnValueOnce({ roster: ['Hero1'] })
      const response = await POST(
        new Request('http://localhost/api/meta/boss-recommendations-batch', {
          method: 'POST',
          body: JSON.stringify({
            boss_types: ['Hive_Tyrant'],
            roster: ['Hero1'],
            season: '45'
          })
        })
      )
      const body = await response.json()
      expect(response.status).toBe(200)
      expect(body.results.Hive_Tyrant.unavailable_progressions).toEqual([
        'L3|0'
      ])
    })

    it('takes season 117 over 99 when none is asked for', async () => {
      const season = { value: '' }
      mockSupabase.from.mockImplementation((table: string) => {
        if (table !== 'meta_atlas_data')
          return createBossMappingMock(mockBossMappings)
        const query = createChainableQueryMock(mockMetaAtlasData)
        query.like = vi.fn((_column: string, pattern: string) => {
          season.value = pattern === '___' ? '117' : '99'
          return query
        })
        query.maybeSingle = vi.fn(async () => ({
          data: { season: season.value },
          error: null
        }))
        return query
      })
      const response = await POST(
        new Request('http://localhost/api/meta/boss-recommendations-batch', {
          method: 'POST',
          body: JSON.stringify({ boss_types: ['Hive_Tyrant'] })
        })
      )
      expect((await response.json()).filters.season).toBe('117')
    })

    it('returns batch recommendations for multiple boss types', async () => {
      const request = new Request(
        'http://localhost/api/meta/boss-recommendations-batch',
        {
          method: 'POST',
          body: JSON.stringify({
            boss_types: ['Hive_Tyrant', 'Screamer_Killer'],
            season: '45',
            min_attacks: 20,
            limit: 10
          })
        }
      )

      const response = await POST(request)
      const body = await response.json()

      expect(response.status).toBe(200)
      expect(body.results).toBeDefined()
      expect(body.filters).toBeDefined()
      expect(body.count).toBeDefined()
    })

    it('includes boss display names from mapping', async () => {
      const request = new Request(
        'http://localhost/api/meta/boss-recommendations-batch',
        {
          method: 'POST',
          body: JSON.stringify({ boss_types: ['Hive_Tyrant'] })
        }
      )

      const response = await POST(request)
      const body = await response.json()

      expect(response.status).toBe(200)
      expect(body.results.Hive_Tyrant).toBeDefined()
      expect(body.results.Hive_Tyrant.boss_name).toBe('Hive Tyrant')
    })

    const ask = async (body: Record<string, unknown>) => {
      const response = await POST(
        new Request('http://localhost/api/meta/boss-recommendations-batch', {
          method: 'POST',
          body: JSON.stringify({ boss_types: ['Hive_Tyrant'], ...body })
        })
      )
      return (await response.json()).results.Hive_Tyrant
    }

    it('reads only the asked season and bosses', async () => {
      const or = vi.fn()
      mockSupabase.from.mockImplementation((table: string) =>
        table === 'meta_atlas_data'
          ? createChainableQueryMock(mockMetaAtlasData, { or })
          : createBossMappingMock(mockBossMappings)
      )
      await ask({ season: '45' })
      expect(or).toHaveBeenCalledExactlyOnceWith(
        'and(season.eq."45",boss_type.in.("Hive_Tyrant"))'
      )
    })

    it('ranks on evidence and hides the exact size of small groups', async () => {
      const result = await ask({ season: '45' })
      expect(
        result.recommendations.map(
          (team: { team_hash: string; evidence: Record<string, unknown> }) => [
            team.team_hash,
            team.evidence.standing,
            team.evidence.players,
            team.evidence.guilds
          ]
        )
      ).toEqual([
        ['abc123', 'best', 20, 4],
        ['few', 'few', null, null]
      ])
      expect(result.fights['L3|0']).toMatchObject({
        seasons: ['45'],
        map: null,
        ranked_count: 1,
        even_count: 0
      })
    })

    it('leaves out a fight without enough battles', async () => {
      const result = await ask({ season: '45', min_attacks: 41 })
      expect(result.recommendations).toEqual([])
      expect(result.fights).toEqual({})
    })
  })

  describe('error handling', () => {
    beforeEach(() => {
      mockAuthSupabase.auth.getUser.mockResolvedValue({
        data: { user: { id: 'user-123' } }
      })
      mockCheckFeatureAccess.mockResolvedValue({ has_access: true })
    })

    it('returns 500 when meta_atlas_data query fails', async () => {
      mockSupabase.from.mockReturnValue({
        select: vi.fn().mockReturnThis(),
        in: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        gte: vi.fn().mockReturnThis(),
        order: vi
          .fn()
          .mockResolvedValue({ data: null, error: { message: 'Query failed' } })
      })

      const request = new Request(
        'http://localhost/api/meta/boss-recommendations-batch',
        {
          method: 'POST',
          body: JSON.stringify({ boss_types: ['Hive_Tyrant'] })
        }
      )

      const response = await POST(request)
      const body = await response.json()

      expect(response.status).toBe(500)
      expect(body.error.message).toContain('Failed to fetch recommendation')
    })

    it('returns 500 when exception is thrown', async () => {
      mockSupabase.from.mockImplementation(() => {
        throw new Error('Connection failed')
      })

      const request = new Request(
        'http://localhost/api/meta/boss-recommendations-batch',
        {
          method: 'POST',
          body: JSON.stringify({ boss_types: ['Hive_Tyrant'] })
        }
      )

      const response = await POST(request)
      const body = await response.json()

      expect(response.status).toBe(500)
      expect(body.error.message).toContain('Failed to fetch recommendation')
    })
  })
})
