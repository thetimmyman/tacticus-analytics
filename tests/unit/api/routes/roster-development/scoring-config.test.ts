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
      data: { guild_code: 'TEST', role },
      error: null
    })
  })
})

const createServiceClient = () => ({
  rpc: vi.fn().mockResolvedValue({
    data: [{ rarity_set: 'M1' }, { rarity_set: 'L5' }],
    error: null
  }),
  from: vi.fn().mockReturnValue({
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    maybeSingle: vi.fn().mockResolvedValue({
      data: {
        primary_source: 'playbook',
        strength_target_rarity_set: 'M1',
        tier_optimal_pct: 100,
        tier_strong_pct: 80,
        tier_suitable_pct: 60
      },
      error: null
    }),
    upsert: vi.fn().mockResolvedValue({ error: null })
  })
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

  return import('@/app/api/roster-development/scoring-config/route')
}

describe('/api/roster-development/scoring-config', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it.each(['officer', 'leader', 'admin'])(
    'marks %s role as editable',
    async (role) => {
      const { GET } = await loadRoute(role)

      const response = await GET(
        new NextRequest(
          'http://localhost/api/roster-development/scoring-config'
        )
      )
      const body = await response.json()

      expect(response.status).toBe(200)
      expect(body.can_edit).toBe(true)
    }
  )

  it('marks member role as read-only', async () => {
    const { GET } = await loadRoute('member')

    const response = await GET(
      new NextRequest('http://localhost/api/roster-development/scoring-config')
    )
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.can_edit).toBe(false)
  })

  const version = '2026-03-01T01:02:03.000Z'
  const config = {
    primary_source: 'playbook',
    strength_target_rarity_set: 'M1',
    tier_optimal_pct: 100,
    tier_strong_pct: 80,
    tier_suitable_pct: 60
  }
  function request(
    expected: string | null,
    values: Partial<typeof config> = {}
  ) {
    return new NextRequest(
      'http://localhost/api/roster-development/scoring-config',
      {
        method: 'PUT',
        body: JSON.stringify({
          ...config,
          ...values,
          expected_updated_at: expected
        })
      }
    )
  }
  function mockRow(
    saved: object | null,
    error: { code: string } | null = null
  ) {
    const write = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({ data: saved, error })
    }
    const query = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({
        data: { ...config, updated_at: version },
        error: null
      }),
      update: vi.fn().mockReturnValue(write),
      insert: vi.fn().mockReturnValue(write),
      upsert: vi.fn().mockResolvedValue({ error: null })
    }
    mockServiceDb.mockReturnValue({
      ...createServiceClient(),
      from: vi.fn().mockReturnValue(query)
    })
    return { write, query }
  }
  it('reads the scoring version and fails closed on a failed settings read', async () => {
    const { GET } = await loadRoute('officer')
    const { query } = mockRow(null)
    const read = () =>
      GET(
        new NextRequest(
          'http://localhost/api/roster-development/scoring-config'
        )
      )
    expect((await (await read()).json()).updated_at).toBe(version)
    query.maybeSingle.mockResolvedValue({
      data: null,
      error: { message: 'Unavailable' }
    })
    expect((await read()).status).toBe(503)
  })
  it('updates only the expected guild and revision, returning the saved row', async () => {
    const { PUT } = await loadRoute('officer')
    const updated = '2026-03-01T01:02:05.000Z'
    const { write, query } = mockRow({
      ...config,
      tier_strong_pct: 75,
      updated_at: updated
    })
    const response = await PUT(request(version, { tier_strong_pct: 75 }))
    expect(response.status).toBe(200)
    expect(query.update).toHaveBeenCalledTimes(1)
    expect(write.eq).toHaveBeenCalledWith('guild_code', 'TEST')
    expect(write.eq).toHaveBeenCalledWith('updated_at', version)
    expect(await response.json()).toMatchObject({
      updated_at: updated,
      config: { tier_strong_pct: 75 }
    })
  })
  it('never overwrites a concurrent update or insert', async () => {
    const { PUT } = await loadRoute('leader')
    const update = mockRow(null)
    expect((await PUT(request(version))).status).toBe(409)
    expect(update.query.upsert).not.toHaveBeenCalled()
    const insert = mockRow(null, { code: '23505' })
    expect((await PUT(request(null))).status).toBe(409)
    expect(insert.query.insert).toHaveBeenCalledTimes(1)
    expect(insert.query.upsert).not.toHaveBeenCalled()
  })
  it('rejects invalid tiers and stale stage choices without writing', async () => {
    const { PUT } = await loadRoute('officer')
    const { query } = mockRow(null)
    for (const invalid of [
      { tier_strong_pct: 102 },
      { tier_strong_pct: 78.3 },
      { tier_optimal_pct: 67 },
      { strength_target_rarity_set: 'M8' }
    ]) {
      const response = await PUT(request(version, invalid))
      expect(response.status).toBe(400)
    }
    expect(query.update).not.toHaveBeenCalled()
    expect(query.upsert).not.toHaveBeenCalled()
  })
  it('rejects member writes', async () => {
    const { PUT } = await loadRoute('member')

    const response = await PUT(
      new NextRequest(
        'http://localhost/api/roster-development/scoring-config',
        {
          method: 'PUT',
          body: JSON.stringify({
            primary_source: 'playbook',
            tier_optimal_pct: 100,
            tier_strong_pct: 80,
            tier_suitable_pct: 60
          })
        }
      )
    )

    expect(response.status).toBe(403)
  })
})
