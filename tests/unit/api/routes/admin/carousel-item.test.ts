import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'

let mockRequireAuth: ReturnType<typeof vi.fn>
let mockCreateClient: ReturnType<typeof vi.fn>
let PUT: (
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) => Promise<Response>
let DELETE: (
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) => Promise<Response>

describe('/api/admin/carousel/[id]', () => {
  let mockSupabase: {
    from: ReturnType<typeof vi.fn>
  }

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

    const routeModule = await import('@/app/api/admin/carousel/[id]/route')
    PUT = routeModule.PUT
    DELETE = routeModule.DELETE
  })

  const endpoint = 'http://localhost/api/admin/carousel/example'
  const revision = '2026-02-19T17:40:31.831002+00:00'
  const invoke = (method: 'PUT' | 'DELETE', version?: string) => {
    const request = new NextRequest(endpoint, {
      method,
      headers: version ? { 'If-Match': version } : {},
      body:
        method === 'PUT'
          ? JSON.stringify({
              title: 'Updated Title',
              description: 'New description',
              is_active: true
            })
          : undefined
    })
    return (method === 'PUT' ? PUT : DELETE)(request, {
      params: Promise.resolve({ id: 'example' })
    })
  }
  function client(
    data: Record<string, unknown> | null,
    error?: { message: string }
  ) {
    const query = {
      select: vi.fn().mockReturnThis(),
      update: vi.fn().mockReturnThis(),
      delete: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      is: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({ data, error: error ?? null })
    }
    mockSupabase.from.mockReturnValue(query)
    mockRequireAuth.mockResolvedValue({ profile: { is_app_admin: true } })
    return query
  }
  describe.each(['PUT', 'DELETE'] as const)('%s a homepage item', (method) => {
    it('returns 403 to a non-admin', async () => {
      mockRequireAuth.mockResolvedValue({ profile: { is_app_admin: false } })
      expect((await invoke(method)).status).toBe(403)
      expect(mockSupabase.from).not.toHaveBeenCalled()
    })
    it('accepts a current revision, preserving the precision of the condition', async () => {
      const query = client({ id: 'example', title: 'Updated Title' })
      const response = await invoke(method, JSON.stringify(revision))
      expect(response.status).toBe(200)
      const body = await response.json()
      if (method === 'PUT') {
        expect(body.item.title).toBe('Updated Title')
        expect(query.update).toHaveBeenCalledWith(
          expect.objectContaining({
            title: 'Updated Title',
            description: 'New description',
            is_active: true,
            updated_at: expect.any(String)
          })
        )
      } else {
        expect(body.success).toBe(true)
        expect(query.delete).toHaveBeenCalledTimes(1)
      }
      expect(query.eq).toHaveBeenCalledWith('id', 'example')
      expect(query.eq).toHaveBeenCalledWith('updated_at', revision)
      expect(query.maybeSingle).toHaveBeenCalledTimes(1)
    })
    it('keeps an older caller working with the version read on arrival', async () => {
      const query = client({ id: 'example', title: 'Updated Title' })
      query.maybeSingle.mockResolvedValueOnce({
        data: { updated_at: revision },
        error: null
      })
      expect((await invoke(method)).status).toBe(200)
      expect(query.eq).toHaveBeenCalledWith('updated_at', revision)
    })
    it('checks null timestamps as null', async () => {
      const query = client({ id: 'example' })
      expect((await invoke(method, '"initial"')).status).toBe(200)
      expect(query.is).toHaveBeenCalledWith('updated_at', null)
    })
    it('reports a conflict when the item was changed or removed', async () => {
      client(null)
      expect((await invoke(method, JSON.stringify(revision))).status).toBe(409)
    })
    it('does not write an invalid revision', async () => {
      const query = client(null)
      expect((await invoke(method, '"unknown"')).status).toBe(400)
      expect(query.update).not.toHaveBeenCalled()
      expect(query.delete).not.toHaveBeenCalled()
    })
    it('returns a generic 500 on database error', async () => {
      client(null, { message: 'example database failure' })
      const response = await invoke(method, JSON.stringify(revision))
      expect(response.status).toBe(500)
      expect(await response.text()).not.toContain('example database failure')
    })
  })
})
