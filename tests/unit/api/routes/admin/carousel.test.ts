import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'

let mockRequireAuth: ReturnType<typeof vi.fn>
let mockCreateClient: ReturnType<typeof vi.fn>
let GET: (request: NextRequest) => Promise<Response>
let POST: (request: NextRequest) => Promise<Response>

describe('/api/admin/carousel', () => {
  let mockSupabase: {
    from: ReturnType<typeof vi.fn>
  }

  const makeGetRequest = () =>
    new NextRequest('http://localhost/api/admin/carousel')

  beforeEach(async () => {
    vi.resetModules()

    mockRequireAuth = vi.fn()
    mockCreateClient = vi.fn()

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
      createClient: mockCreateClient
    }))

    mockSupabase = {
      from: vi.fn()
    }

    mockCreateClient.mockResolvedValue(mockSupabase)

    const routeModule = await import('@/app/api/admin/carousel/route')
    GET = routeModule.GET
    POST = routeModule.POST
  })

  describe('GET /api/admin/carousel', () => {
    it('returns 403 when user is not admin', async () => {
      mockRequireAuth.mockResolvedValue({
        profile: { is_app_admin: false }
      })

      const response = await GET(makeGetRequest())
      expect(response.status).toBe(403)
    })

    it('returns empty items when no announcements exist', async () => {
      mockRequireAuth.mockResolvedValue({ profile: { is_app_admin: true } })
      mockSupabase.from.mockReturnValue({
        select: vi.fn().mockReturnThis(),
        order: vi.fn().mockReturnThis(),
        range: vi.fn().mockResolvedValue({ data: [], count: 0, error: null })
      })
      const response = await GET(makeGetRequest())
      expect(response.status).toBe(200)
      expect((await response.json()).items).toEqual([])
    })
    it('loads all pages in briefing order including tied creation dates', async () => {
      mockRequireAuth.mockResolvedValue({ profile: { is_app_admin: true } })
      const rows = [
        { id: 'one', title: 'First', priority: 10 },
        { id: 'two', title: 'Second', priority: 5 }
      ]
      const query = {
        select: vi.fn().mockReturnThis(),
        order: vi.fn().mockReturnThis(),
        range: vi
          .fn()
          .mockResolvedValueOnce({
            data: rows.slice(0, 1),
            count: 2,
            error: null
          })
          .mockResolvedValueOnce({ data: rows.slice(1), count: 2, error: null })
      }
      mockSupabase.from.mockReturnValue(query)
      const response = await GET(makeGetRequest())
      expect(response.status).toBe(200)
      expect((await response.json()).items).toEqual(rows)
      expect(query.order.mock.calls).toEqual([
        ['priority', { ascending: false }],
        ['created_at', { ascending: false }],
        ['id', { ascending: true }],
        ['priority', { ascending: false }],
        ['created_at', { ascending: false }],
        ['id', { ascending: true }]
      ])
      expect(query.range).toHaveBeenNthCalledWith(2, 1, 1000)
    })
    it.each([
      {
        data: null,
        count: null,
        error: { message: 'permission denied for table carousel_items' }
      },
      { data: [], count: 2, error: null }
    ])(
      'returns a generic 500 when the read fails or the list is incomplete',
      async (result) => {
        mockRequireAuth.mockResolvedValue({ profile: { is_app_admin: true } })
        mockSupabase.from.mockReturnValue({
          select: vi.fn().mockReturnThis(),
          order: vi.fn().mockReturnThis(),
          range: vi.fn().mockResolvedValue(result)
        })
        const response = await GET(makeGetRequest())
        expect(response.status).toBe(500)
        expect(await response.text()).not.toContain('permission denied')
      }
    )
  })

  describe('POST /api/admin/carousel', () => {
    it('returns 403 when user is not admin', async () => {
      mockRequireAuth.mockResolvedValue({
        profile: { is_app_admin: false },
        user: { id: 'user-1' }
      })

      const request = new NextRequest('http://localhost/api/admin/carousel', {
        method: 'POST',
        body: JSON.stringify({ title: 'New Item' })
      })

      const response = await POST(request)
      expect(response.status).toBe(403)
    })

    it('creates carousel item with defaults', async () => {
      mockRequireAuth.mockResolvedValue({
        profile: { is_app_admin: true },
        user: { id: 'user-1' }
      })

      const insertMock = vi.fn().mockReturnValue({
        select: vi.fn().mockReturnValue({
          single: vi.fn().mockResolvedValue({
            data: { id: 1, title: 'New Item', link_text: 'Learn More' },
            error: null
          })
        })
      })

      mockSupabase.from.mockReturnValue({
        insert: insertMock
      })

      const request = new NextRequest('http://localhost/api/admin/carousel', {
        method: 'POST',
        body: JSON.stringify({
          title: 'New Item',
          description: 'Test description'
        })
      })

      const response = await POST(request)
      const body = await response.json()

      expect(response.status).toBe(200)
      expect(body.item.title).toBe('New Item')
      expect(insertMock).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'New Item',
          link_text: 'Learn More',
          created_by: 'user-1'
        })
      )
    })

    it('creates carousel item with custom values', async () => {
      mockRequireAuth.mockResolvedValue({
        profile: { is_app_admin: true },
        user: { id: 'user-1' }
      })

      const insertMock = vi.fn().mockReturnValue({
        select: vi.fn().mockReturnValue({
          single: vi.fn().mockResolvedValue({
            data: { id: 1, title: 'Promo', promo_code: 'SAVE20' },
            error: null
          })
        })
      })

      mockSupabase.from.mockReturnValue({
        insert: insertMock
      })

      const request = new NextRequest('http://localhost/api/admin/carousel', {
        method: 'POST',
        body: JSON.stringify({
          title: 'Promo',
          item_type: 'promo',
          promo_code: 'SAVE20',
          priority: 100
        })
      })

      const response = await POST(request)
      const body = await response.json()

      expect(response.status).toBe(200)
      expect(insertMock).toHaveBeenCalledWith(
        expect.objectContaining({
          item_type: 'promo',
          promo_code: 'SAVE20',
          priority: 100
        })
      )
    })

    it('returns 500 on database error', async () => {
      mockRequireAuth.mockResolvedValue({
        profile: { is_app_admin: true },
        user: { id: 'user-1' }
      })

      mockSupabase.from.mockReturnValue({
        insert: vi.fn().mockReturnValue({
          select: vi.fn().mockReturnValue({
            single: vi.fn().mockResolvedValue({
              data: null,
              error: { message: 'Insert failed' }
            })
          })
        })
      })

      const request = new NextRequest('http://localhost/api/admin/carousel', {
        method: 'POST',
        body: JSON.stringify({ title: 'New Item' })
      })

      const response = await POST(request)
      expect(response.status).toBe(500)
    })

    it('returns a generic 500 without raw database text on insert failure', async () => {
      mockRequireAuth.mockResolvedValue({
        profile: { is_app_admin: true },
        user: { id: 'user-1' }
      })

      mockSupabase.from.mockReturnValue({
        insert: vi.fn().mockReturnValue({
          select: vi.fn().mockReturnValue({
            single: vi.fn().mockResolvedValue({
              data: null,
              error: {
                message: 'insert violates check constraint carousel_items_check'
              }
            })
          })
        })
      })

      const request = new NextRequest('http://localhost/api/admin/carousel', {
        method: 'POST',
        body: JSON.stringify({ title: 'New Item' })
      })

      const response = await POST(request)
      const body = await response.json()

      expect(response.status).toBe(500)
      expect(JSON.stringify(body)).not.toContain('carousel_items_check')
    })
  })
})
