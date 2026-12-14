import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'

let mockRequireAuth: ReturnType<typeof vi.fn>
let mockCreateServiceClient: ReturnType<typeof vi.fn>
let GET: (request: NextRequest) => Promise<Response>

describe('GET /api/admin/users/guilds', () => {
  let mockSupabase: {
    from: ReturnType<typeof vi.fn>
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

    mockSupabase = {
      from: vi.fn()
    }

    mockCreateServiceClient.mockReturnValue(mockSupabase)

    const routeModule = await import('@/app/api/admin/users/guilds/route')
    GET = routeModule.GET
  })

  it('returns 403 when user is not admin', async () => {
    mockRequireAuth.mockResolvedValue({
      profile: { is_app_admin: false }
    })

    const response = await GET(
      new NextRequest('http://localhost/api/admin/users-guilds')
    )
    expect(response.status).toBe(403)
  })

  it('returns empty guilds array when no guilds', async () => {
    mockRequireAuth.mockResolvedValue({
      profile: { is_app_admin: true }
    })

    mockSupabase.from.mockImplementation((table: string) => {
      if (table === 'guild_config') {
        return {
          select: vi.fn().mockReturnThis(),
          eq: vi.fn().mockReturnThis(),
          order: vi.fn().mockResolvedValue({ data: [], error: null })
        }
      }
      if (table === 'player_mapping') {
        return {
          select: vi.fn().mockReturnThis(),
          in: vi.fn().mockReturnThis(),
          eq: vi.fn().mockReturnThis(),
          not: vi.fn().mockResolvedValue({ data: [], error: null })
        }
      }
      return { select: vi.fn().mockReturnThis() }
    })

    const response = await GET(
      new NextRequest('http://localhost/api/admin/users-guilds')
    )
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.guilds).toEqual([])
  })

  it.each([true, false])(
    'counts current accounts across short pages, or leaves counts unknown on failure (available %s)',
    async (available) => {
      mockRequireAuth.mockResolvedValue({ profile: { is_app_admin: true } })
      const range = vi
        .fn()
        .mockResolvedValueOnce({
          count: 2,
          data: [{ id: 1, guild_code: 'GUILD1', user_id: 'example-user' }],
          error: null
        })
        .mockResolvedValueOnce(
          available
            ? {
                count: 2,
                data: [{ id: 2, guild_code: 'GUILD1', user_id: null }],
                error: null
              }
            : { data: null, count: null, error: { message: 'read failed' } }
        )
      mockSupabase.from.mockImplementation((table: string) => {
        if (table === 'guild_config')
          return {
            select: vi.fn().mockReturnThis(),
            eq: vi.fn().mockReturnThis(),
            order: vi.fn().mockResolvedValue({
              data: [
                {
                  guild_code: 'GUILD1',
                  display_name: 'Guild One',
                  cluster_code: null
                },
                {
                  guild_code: 'GUILD2',
                  display_name: 'Guild Two',
                  cluster_code: null
                }
              ],
              error: null
            })
          }
        return {
          select: vi.fn().mockReturnThis(),
          in: vi.fn().mockReturnThis(),
          eq: vi.fn().mockReturnThis(),
          not: vi.fn().mockReturnThis(),
          order: vi.fn().mockReturnThis(),
          range
        }
      })
      const response = await GET(
        new NextRequest('http://localhost/api/admin/users/guilds')
      )
      const body = await response.json()
      expect(response.status).toBe(200)
      expect(body.guilds).toEqual([
        {
          guild_code: 'GUILD1',
          guild_name: 'Guild One',
          cluster_code: null,
          member_count: available ? 2 : null,
          accounts_count: available ? 1 : null
        },
        {
          guild_code: 'GUILD2',
          guild_name: 'Guild Two',
          cluster_code: null,
          member_count: available ? 0 : null,
          accounts_count: available ? 0 : null
        }
      ])
      expect(range).toHaveBeenNthCalledWith(2, 1, 1000)
    }
  )

  it('returns 500 on database error', async () => {
    mockRequireAuth.mockResolvedValue({
      profile: { is_app_admin: true }
    })

    mockSupabase.from.mockReturnValue({
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      order: vi
        .fn()
        .mockResolvedValue({ data: null, error: { message: 'DB error' } })
    })

    const response = await GET(
      new NextRequest('http://localhost/api/admin/users-guilds')
    )
    expect(response.status).toBe(500)
  })

  it('returns a generic 500 without raw database text on failure', async () => {
    mockRequireAuth.mockResolvedValue({
      profile: { is_app_admin: true }
    })

    mockSupabase.from.mockReturnValue({
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      order: vi.fn().mockResolvedValue({
        data: null,
        error: { message: 'permission denied for table guild_config' }
      })
    })

    const response = await GET(
      new NextRequest('http://localhost/api/admin/users-guilds')
    )
    const body = await response.json()

    expect(response.status).toBe(500)
    expect(JSON.stringify(body)).not.toContain('permission denied')
  })
})
