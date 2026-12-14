import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'

let mockRequireAuth: ReturnType<typeof vi.fn>
let mockCreateServiceClient: ReturnType<typeof vi.fn>
let GET: (request: NextRequest) => Promise<Response>

describe('GET /api/admin/users/search', () => {
  let mockSupabase: {
    from: ReturnType<typeof vi.fn>
    auth: { admin: { getUserById: ReturnType<typeof vi.fn> } }
  }

  beforeEach(async () => {
    vi.resetModules()

    mockRequireAuth = vi.fn()
    mockCreateServiceClient = vi.fn()

    vi.doMock('@/app/lib/auth', async () => {
      const actual =
        await vi.importActual<typeof import('@/app/lib/auth')>('@/app/lib/auth')
      return {
        ...actual,
        requireAuth: mockRequireAuth,
        requireAuthForApi: mockRequireAuth,
        requireActiveMembershipForApi: mockRequireAuth
      }
    })

    vi.doMock('@/app/lib/auth/server', () => ({
      createServiceClient: mockCreateServiceClient
    }))

    vi.doMock('@tacticus/app-core/logger', () => ({
      legacyConsoleLogger: {
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn()
      }
    }))

    mockSupabase = {
      from: vi.fn(),
      auth: {
        admin: {
          getUserById: vi.fn().mockResolvedValue({
            data: { user: null },
            error: null
          })
        }
      }
    }

    mockCreateServiceClient.mockReturnValue(mockSupabase)

    const routeModule = await import('@/app/api/admin/users/search/route')
    GET = routeModule.GET
  })

  it('returns 403 when user is not admin', async () => {
    mockRequireAuth.mockResolvedValue({
      profile: { is_app_admin: false }
    })

    const request = new NextRequest('http://localhost/api/admin/users/search')
    const response = await GET(request)

    expect(response.status).toBe(403)
  })

  it('returns empty results when no users found', async () => {
    mockRequireAuth.mockResolvedValue({
      profile: { is_app_admin: true }
    })

    mockSupabase.from.mockReturnValue({
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      order: vi.fn().mockReturnThis(),
      range: vi.fn().mockResolvedValue({ data: [], error: null, count: 0 })
    })

    const request = new NextRequest('http://localhost/api/admin/users/search')
    const response = await GET(request)
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.users).toEqual([])
    expect(body.total).toBe(0)
  })

  it('searches users by query parameter', async () => {
    mockRequireAuth.mockResolvedValue({
      profile: { is_app_admin: true }
    })

    const orMock = vi.fn().mockReturnThis()

    mockSupabase.from.mockImplementation((table: string) => {
      if (table === 'player_mapping') {
        return {
          select: vi.fn().mockReturnThis(),
          eq: vi.fn().mockReturnThis(),
          or: orMock,
          order: vi.fn().mockReturnThis(),
          range: vi.fn().mockResolvedValue({
            data: [
              {
                user_id: 'user-1',
                display_name: 'TestUser',
                guild_code: 'GUILD1'
              }
            ],
            error: null,
            count: 1
          })
        }
      }
      if (table === 'auth_user_emails') {
        return {
          select: vi.fn().mockReturnThis(),
          in: vi.fn().mockResolvedValue({
            data: [{ user_id: 'user-1', email: 'test@example.com' }],
            error: null
          })
        }
      }
      if (table === 'feature_access_grants') {
        return {
          select: vi.fn().mockReturnThis(),
          in: vi.fn().mockResolvedValue({ data: [], error: null })
        }
      }
      return { select: vi.fn().mockReturnThis() }
    })

    const request = new NextRequest(
      'http://localhost/api/admin/users/search?q=test'
    )
    const response = await GET(request)
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(orMock).toHaveBeenCalled()
    expect(body.users).toHaveLength(1)
  })

  it('filters by guild_code', async () => {
    mockRequireAuth.mockResolvedValue({
      profile: { is_app_admin: true }
    })

    const eqMock = vi.fn().mockReturnThis()

    mockSupabase.from.mockImplementation((table: string) => {
      if (table === 'player_mapping') {
        return {
          select: vi.fn().mockReturnThis(),
          eq: eqMock,
          order: vi.fn().mockReturnThis(),
          range: vi.fn().mockResolvedValue({ data: [], error: null, count: 0 })
        }
      }
      return { select: vi.fn().mockReturnThis() }
    })

    const request = new NextRequest(
      'http://localhost/api/admin/users/search?guild_code=GUILD1'
    )
    await GET(request)

    expect(eqMock).toHaveBeenCalledWith('guild_code', 'GUILD1')
  })

  it('filters by has_account=true', async () => {
    mockRequireAuth.mockResolvedValue({
      profile: { is_app_admin: true }
    })

    const notMock = vi.fn().mockReturnThis()

    mockSupabase.from.mockImplementation((table: string) => {
      if (table === 'player_mapping') {
        return {
          select: vi.fn().mockReturnThis(),
          eq: vi.fn().mockReturnThis(),
          not: notMock,
          order: vi.fn().mockReturnThis(),
          range: vi.fn().mockResolvedValue({ data: [], error: null, count: 0 })
        }
      }
      return { select: vi.fn().mockReturnThis() }
    })

    const request = new NextRequest(
      'http://localhost/api/admin/users/search?has_account=true'
    )
    await GET(request)

    expect(notMock).toHaveBeenCalledWith('user_id', 'is', null)
  })

  it('respects limit parameter with max of 100', async () => {
    mockRequireAuth.mockResolvedValue({
      profile: { is_app_admin: true }
    })

    const rangeMock = vi
      .fn()
      .mockResolvedValue({ data: [], error: null, count: 0 })

    mockSupabase.from.mockReturnValue({
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      order: vi.fn().mockReturnThis(),
      range: rangeMock
    })

    const request = new NextRequest(
      'http://localhost/api/admin/users/search?limit=200'
    )
    await GET(request)

    expect(rangeMock).toHaveBeenCalledWith(0, 99)
  })

  it('returns 500 on database error', async () => {
    mockRequireAuth.mockResolvedValue({
      profile: { is_app_admin: true }
    })

    mockSupabase.from.mockReturnValue({
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      order: vi.fn().mockReturnThis(),
      range: vi
        .fn()
        .mockResolvedValue({ data: null, error: { message: 'DB error' } })
    })

    const request = new NextRequest('http://localhost/api/admin/users/search')
    const response = await GET(request)

    expect(response.status).toBe(500)
  })

  it('falls back to auth_user_emails when no player_mapping results', async () => {
    mockRequireAuth.mockResolvedValue({
      profile: { is_app_admin: true }
    })

    directory({
      emails: [{ user_id: 'auth-user-1', email: 'test@example.com' }]
    })
    mockSupabase.auth.admin.getUserById.mockResolvedValue({
      data: {
        user: {
          id: 'auth-user-1',
          identities: [
            {
              provider: 'discord',
              identity_data: {
                provider_id: '123456789012345678',
                name: 'auth-only#0'
              }
            }
          ]
        }
      },
      error: null
    })

    const request = new NextRequest(
      'http://localhost/api/admin/users/search?q=test@example.com'
    )
    const response = await GET(request)
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.users[0].source).toBe('auth_only')
    expect(body.users[0].discord_user_id).toBe('123456789012345678')
    expect(body.users[0].discord_username).toBe('auth-only')
  })

  function directory({
    rows = [] as object[],
    count = rows.length,
    emails = [] as object[],
    emailCount = emails.length,
    mapped = [] as object[],
    grants = [] as object[],
    errorTable = ''
  }: {
    rows?: object[]
    count?: number
    emails?: object[]
    emailCount?: number
    mapped?: object[]
    grants?: object[]
    errorTable?: string
  } = {}) {
    mockRequireAuth.mockResolvedValue({
      profile: { is_app_admin: true, user_id: 'sample-user' }
    })
    const players = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      order: vi.fn().mockReturnThis(),
      or: vi.fn().mockReturnThis(),
      is: vi.fn().mockReturnThis(),
      not: vi.fn().mockReturnThis(),
      range: vi.fn().mockResolvedValue({ data: rows, count, error: null }),
      in: vi.fn().mockImplementation(function (this: unknown, field: string) {
        return field === 'role'
          ? this
          : Promise.resolve({ data: mapped, error: null })
      })
    }
    const error = { message: 'Directory dependency unavailable' }
    const addresses = {
      select: vi.fn().mockReturnThis(),
      ilike: vi.fn().mockReturnThis(),
      order: vi.fn().mockReturnThis(),
      not: vi.fn().mockReturnThis(),
      in: vi.fn().mockResolvedValue({
        data: emails,
        error: errorTable === 'email' ? error : null
      }),
      range: vi.fn().mockResolvedValue({
        data: emails,
        count: emailCount,
        error: errorTable === 'email' ? error : null
      })
    }
    const access = {
      select: vi.fn().mockReturnThis(),
      in: vi.fn().mockResolvedValue({
        data: grants,
        error: errorTable === 'grants' ? error : null
      })
    }
    mockSupabase.from.mockImplementation((table: string) => {
      if (table === 'player_mapping') return players
      if (table === 'feature_access_grants') return access
      if (table === 'auth_user_emails') return addresses
      throw Error('Unexpected directory lookup')
    })
    return { players, addresses, access }
  }
  function search(params: string) {
    return GET(
      new NextRequest('http://localhost/api/admin/users/search?' + params)
    )
  }

  it('orders ties by id, keeps mixed-case ranks and bounds each page', async () => {
    const { players } = directory({
      rows: [{ id: 6, display_name: 'Echo' }],
      count: 26
    })
    const response = await search('limit=25&offset=25&role=officer')
    expect(players.order.mock.calls.map(([field]) => field)).toEqual([
      'display_name',
      'id'
    ])
    expect(players.in).toHaveBeenCalledWith('role', ['officer', 'Officer'])
    expect(players.range).toHaveBeenCalledWith(25, 49)
    expect(await response.json()).toMatchObject({ total: 26, hasMore: false })
  })

  it.each([
    'guild_code=SYNTH',
    'cluster_code=SAMPLE',
    'role=member',
    'has_account=false',
    'is_admin=true'
  ])(
    'does not replace scoped results with unrelated email accounts for %s',
    async (scope) => {
      const { addresses } = directory()
      const response = await search('q=echo&' + scope)
      expect(response.status).toBe(200)
      expect(await response.json()).toMatchObject({ users: [], total: 0 })
      expect(addresses.select).not.toHaveBeenCalled()
    }
  )
  it('keeps the real count when a page goes away and never swaps that page for email results', async () => {
    directory({ count: 23 })
    expect(await (await search('q=echo&offset=25')).json()).toMatchObject({
      users: [],
      total: 23,
      hasMore: false
    })
    expect(mockSupabase.from).toHaveBeenCalledTimes(1)
  })

  it('paginates email matches and keeps the current profile and grants when linked', async () => {
    const { addresses, access } = directory({
      emails: [{ user_id: 'sample-user', email: 'echo@example.com' }],
      emailCount: 52,
      mapped: [
        {
          user_id: 'sample-user',
          display_name: 'Beacon',
          id: 71,
          is_app_admin: true
        }
      ],
      grants: [{ user_id: 'sample-user', access_level: 'alpha_tester' }]
    })
    const body = await (await search('q=example.com&offset=25&limit=25')).json()
    expect(addresses.range).toHaveBeenCalledWith(25, 49)
    expect(access.in).toHaveBeenCalledWith('user_id', ['sample-user'])
    expect(mockSupabase.auth.admin.getUserById).not.toHaveBeenCalled()
    expect(body).toMatchObject({
      users: [
        {
          display_name: 'Beacon',
          is_self: true,
          is_app_admin: true,
          is_alpha_tester: true,
          email: 'echo@example.com'
        }
      ],
      total: 52,
      hasMore: true,
      matchedBy: 'email'
    })
  })

  it.each(['grants', 'email'])(
    'reports an unavailable %s read instead of treating it as missing access',
    async (errorTable) => {
      directory({ rows: [{ id: 5, user_id: 'sample-user' }], errorTable })
      expect((await search('')).status).toBe(500)
    }
  )

  it('distinguishes expired grants from active tester access', async () => {
    directory({
      rows: [{ id: 51, user_id: 'sample-user' }],
      grants: [
        {
          user_id: 'sample-user',
          access_level: 'beta_tester',
          expires_at: '2001-02-03T14:20:00Z'
        },
        {
          user_id: 'sample-user',
          access_level: 'alpha_tester',
          expires_at: null
        }
      ]
    })
    expect(await (await search('')).json()).toMatchObject({
      users: [
        {
          is_alpha_tester: true,
          is_beta_tester: false,
          expired: ['beta_tester']
        }
      ]
    })
  })
  it('treats unsupported searches as invalid instead of listing everyone', async () => {
    directory()
    expect((await search('q=%25%25')).status).toBe(400)
    expect(mockSupabase.from).not.toHaveBeenCalled()
  })
})
