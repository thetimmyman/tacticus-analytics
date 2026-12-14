import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

let mockDb: ReturnType<typeof vi.fn>
let mockServiceDb: ReturnType<typeof vi.fn>
let mockCheckFeatureAccess: ReturnType<typeof vi.fn>

const createSupabase = (role: string) => ({
  auth: {
    getUser: vi.fn().mockResolvedValue({
      data: { user: { id: 'user-1' } },
      error: null
    })
  },
  from: vi.fn().mockReturnValue({
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    single: vi.fn().mockResolvedValue({
      data: { guild_code: 'TEST', cluster_code: 'DEMO', role },
      error: null
    })
  })
})

const createQuery = (table: string) => {
  const query = {
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    in: vi.fn().mockReturnThis(),
    or: vi.fn().mockReturnThis(),
    not: vi.fn().mockReturnThis(),
    gte: vi.fn().mockReturnThis(),
    order: vi.fn().mockReturnThis(),
    maybeSingle: vi.fn()
  }

  if (table === 'guild_roster_scoring_config') {
    query.maybeSingle.mockResolvedValue({
      data: {
        primary_source: 'playbook',
        strength_target_rarity_set: 'M1',
        tier_optimal_pct: 100,
        tier_strong_pct: 80,
        tier_suitable_pct: 60
      },
      error: null
    })
  }

  if (table === 'boss_playbook_team_requirements') {
    query.or.mockResolvedValue({ data: [], error: null })
  }

  if (table === 'player_mapping') {
    query.order.mockResolvedValue({ data: [], error: null })
  }

  return query
}

const createServiceClient = () => ({
  rpc: vi.fn().mockImplementation(async (name: string) => ({
    data: name === 'get_latest_season' ? '119' : [{ rarity_set: 'M1' }],
    error: null
  })),
  from: vi.fn((table: string) => createQuery(table))
})

async function loadRoute(role: string) {
  vi.resetModules()

  mockDb = vi.fn().mockResolvedValue(createSupabase(role))
  mockServiceDb = vi.fn().mockReturnValue(createServiceClient())
  mockCheckFeatureAccess = vi.fn().mockResolvedValue({ has_access: true })

  vi.doMock('@/app/lib/db', () => ({
    db: mockDb,
    serviceDb: mockServiceDb
  }))

  vi.doMock('@/app/lib/services/feature-release-service', () => ({
    checkFeatureAccess: mockCheckFeatureAccess
  }))

  vi.doMock('@tacticus/app-core/api-key-helper', () => ({
    getPlayerApiKey: vi.fn()
  }))

  vi.doMock('@/app/lib/api/tacticus-client', () => ({
    tacticusAPI: { getPlayer: vi.fn() },
    resolveMachinesOfWar: (player: { machines_of_war?: object[] }) =>
      player.machines_of_war ?? []
  }))

  vi.doMock('@/app/lib/services/strength-precedence', () => ({
    fetchPlaybookRequirements: vi.fn(),
    scoreRosterAgainstPlaybook: vi.fn(),
    fetchGlobalThresholds: vi.fn().mockResolvedValue([])
  }))

  vi.doMock('@/app/lib/data/boss-performance', () => ({
    getBossPerformance: vi.fn().mockResolvedValue(null)
  }))

  vi.doMock('@/app/lib/logging', () => ({
    logger: {
      error: vi.fn(),
      warn: vi.fn(),
      info: vi.fn(),
      debug: vi.fn()
    },
    createComponentLogger: vi.fn(() => ({
      error: vi.fn(),
      warn: vi.fn(),
      info: vi.fn(),
      debug: vi.fn()
    })),
    generateRequestId: vi.fn(() => 'test-request-id'),
    logError: vi.fn()
  }))

  return import('@/app/api/roster-development/member-gaps/route')
}

describe('/api/roster-development/member-gaps', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it.each(['officer', 'leader', 'admin'])(
    'allows %s role through the member-gaps gate',
    async (role) => {
      const { GET } = await loadRoute(role)

      const response = await GET(
        new NextRequest('http://localhost/api/roster-development/member-gaps')
      )
      const body = await response.json()

      expect(response.status).toBe(200)
      expect(body.guild_code).toBe('TEST')
      expect(body.members).toEqual([])
    }
  )

  it('does not assume a season when the lookup fails', async () => {
    const { GET } = await loadRoute('officer')
    const client = createServiceClient()
    client.rpc.mockResolvedValue({
      data: null,
      error: { message: 'Unavailable' }
    })
    mockServiceDb.mockReturnValue(client)
    const response = await GET(
      new NextRequest('http://localhost/api/roster-development/member-gaps')
    )
    expect(response.status).toBe(503)
    expect(client.from).not.toHaveBeenCalled()
  })
  it('uses complete main encounters, resolves machines and keeps absent comparisons separate', async () => {
    const { GET } = await loadRoute('officer')
    const { getPlayerApiKey } =
      await import('@tacticus/app-core/api-key-helper')
    const { tacticusAPI } = await import('@/app/lib/api/tacticus-client')
    const { getBossPerformance } =
      await import('@/app/lib/data/boss-performance')
    const { fetchGlobalThresholds } =
      await import('@/app/lib/services/strength-precedence')
    vi.mocked(fetchGlobalThresholds).mockResolvedValue([
      {
        rarity: 'Mythic',
        strength_level: 'Strong',
        min_rank: 'Diamond',
        min_rank_index: 20,
        min_ability_active: 40,
        min_ability_passive: 40
      }
    ])
    vi.mocked(getPlayerApiKey).mockResolvedValue('sample')
    const levels = [
      { id: 'one', level: 40 },
      { id: 'two', level: 40 }
    ]
    vi.mocked(tacticusAPI.getPlayer).mockResolvedValue({
      units: [
        { id: 'unit1', name: 'Example Hero', rank: 21, abilities: levels }
      ],
      machines_of_war: [
        { id: 'engine', name: 'Example Machine', abilities: levels }
      ]
    } as never)
    const client = createServiceClient()
    const team = {
      boss_type: 'Magnus',
      rarity: 'Mythic',
      rarity_set: 'M1',
      set_num: 1,
      team_composition: 'Example Hero + Example Machine',
      damage_p90: 5900,
      attack_count: 36,
      encounter_index: 0
    }
    const range = vi
      .fn()
      .mockResolvedValueOnce({
        data: [{ ...team, team_hash: 'one' }],
        count: 2,
        error: null
      })
      .mockResolvedValueOnce({
        data: [{ ...team, team_hash: 'two', boss_type: 'Riptide' }],
        count: 2,
        error: null
      })
    const main = createQuery('meta_atlas_data')
    client.from.mockImplementation((table) => {
      const q = createQuery(table)
      if (table === 'player_mapping')
        q.order.mockResolvedValue({
          data: [
            {
              display_name: 'Sample',
              player_id: 'sample-one',
              tacticus_api_key_encrypted: 'example',
              api_key_is_valid: true
            }
          ],
          error: null
        })
      if (table === 'hero_mappings')
        q.select.mockResolvedValue({ data: [], error: null })
      if (table === 'meta_atlas_data') return Object.assign(main, { range })
      return q
    })
    mockServiceDb.mockReturnValue(client)
    const response = await GET(
      new NextRequest(
        'http://localhost/api/roster-development/member-gaps?season=118'
      )
    )
    const body = await response.json()
    expect(response.status).toBe(200)
    expect(main.eq).toHaveBeenCalledWith('season', '118')
    expect(main.or).toHaveBeenCalledWith(
      'encounter_index.is.null,encounter_index.eq.0'
    )
    expect(range).toHaveBeenCalledTimes(2)
    expect(body.active_source).toBe('global_thresholds')
    expect(body.members[0]).toMatchObject({
      overall_score: 100,
      status: 'optimal',
      performance_vs_guild_avg: null,
      machine_count: 1,
      roster_count: 1
    })
    expect(body.members[0].target_scores).toHaveLength(2)
    expect(getBossPerformance).toHaveBeenCalledWith('TEST', '118', {
      measuredOnly: true
    })
  })
  it('rejects member role before service work', async () => {
    const { GET } = await loadRoute('member')

    const response = await GET(
      new NextRequest('http://localhost/api/roster-development/member-gaps')
    )
    const body = await response.json()

    expect(response.status).toBe(403)
    expect(body.error.message).toBe('Insufficient permissions')
    expect(mockServiceDb).not.toHaveBeenCalled()
  })
})
