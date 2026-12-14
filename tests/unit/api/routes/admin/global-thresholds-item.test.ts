import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'

let mockRequireAuth: ReturnType<typeof vi.fn>
let mockCreateServiceClient: ReturnType<typeof vi.fn>

describe('PUT /api/admin/global-thresholds/[id]', () => {
  let PUT: (
    request: NextRequest,
    context: { params: Promise<{ id: string }> }
  ) => Promise<Response>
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

    const routeModule =
      await import('@/app/api/admin/global-thresholds/[id]/route')
    PUT = routeModule.PUT
  })

  it('returns 403 when user is not admin', async () => {
    mockRequireAuth.mockResolvedValue({
      profile: { is_app_admin: false }
    })

    const request = new NextRequest(
      'http://localhost/api/admin/global-thresholds/1',
      {
        method: 'PUT',
        body: JSON.stringify({ min_rank: 'gold', min_rank_index: 5 })
      }
    )

    const response = await PUT(request, {
      params: Promise.resolve({ id: '1' })
    })
    expect(response.status).toBe(403)
  })

  it('returns 400 when required fields are missing', async () => {
    mockRequireAuth.mockResolvedValue({
      profile: { is_app_admin: true }
    })

    const request = new NextRequest(
      'http://localhost/api/admin/global-thresholds/1',
      {
        method: 'PUT',
        body: JSON.stringify({})
      }
    )

    const response = await PUT(request, {
      params: Promise.resolve({ id: '1' })
    })
    expect(response.status).toBe(400)
  })

  it('returns 400 when min_rank_index is out of range', async () => {
    mockRequireAuth.mockResolvedValue({
      profile: { is_app_admin: true }
    })

    const request = new NextRequest(
      'http://localhost/api/admin/global-thresholds/1',
      {
        method: 'PUT',
        body: JSON.stringify({ min_rank: 'gold', min_rank_index: 99 })
      }
    )

    const response = await PUT(request, {
      params: Promise.resolve({ id: '1' })
    })
    expect(response.status).toBe(400)
  })

  const valid = { min_rank: 'Gold I', min_rank_index: 12 }
  const version = '2026-03-01T12:00:00.123456+00:00'
  function save(body: unknown = valid, revision?: string) {
    mockRequireAuth.mockResolvedValue({ profile: { is_app_admin: true } })
    return PUT(
      new NextRequest('http://localhost/api/admin/global-thresholds/1', {
        method: 'PUT',
        headers: revision ? { 'If-Match': revision } : {},
        body: JSON.stringify(body)
      }),
      { params: Promise.resolve({ id: '1' }) }
    )
  }
  function row() {
    const change = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      is: vi.fn().mockReturnThis(),
      update: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({
        data: { ...valid, id: '1', updated_at: version },
        error: null
      })
    }
    mockSupabase.from.mockReturnValue(change)
    return change
  }
  it.each([
    { min_rank: 'Iron I' },
    { min_rank_index: '12' },
    { min_rank_index: 12.5 },
    { min_ability_active: -1 },
    { min_ability_passive: 60.1 },
    { min_ability_active: 32.7 },
    { min_ability_passive: 61 },
    { min_ability_active: '40' },
    { notes: 3 }
  ])('rejects contradictory or invalid values %o', async (overrides) => {
    const response = await save(
      { ...valid, ...overrides },
      JSON.stringify(version)
    )
    expect(response.status).toBe(400)
    expect(mockSupabase.from).not.toHaveBeenCalled()
  })
  it('rejects malformed revisions rather than dropping the check', async () => {
    const response = await save(valid, '"unknown"')
    expect(response.status).toBe(400)
    expect(mockSupabase.from).not.toHaveBeenCalled()
  })
  it('returns 500 on a database error without reflecting internal messages', async () => {
    const change = row()
    change.maybeSingle.mockResolvedValueOnce({
      data: null,
      error: { message: 'DB error' }
    })
    const response = await save(valid, JSON.stringify(version))
    expect(response.status).toBe(500)
    expect(await response.text()).not.toContain('DB error')
  })
  it('returns 404 when an older client edits a missing row', async () => {
    const change = row()
    change.maybeSingle.mockResolvedValueOnce({ data: null, error: null })
    const response = await save()
    expect(response.status).toBe(404)
    expect(change.update).not.toHaveBeenCalled()
  })
  it('reads the current revision for older clients and saves against that exact revision', async () => {
    const change = row()
    const response = await save()
    expect(response.status).toBe(200)
    expect((await response.json()).threshold.id).toBe('1')
    expect(change.maybeSingle).toHaveBeenCalledTimes(2)
    expect(change.eq).toHaveBeenCalledWith('updated_at', version)
    expect(change.update).toHaveBeenCalledWith({
      ...valid,
      min_ability_active: null,
      min_ability_passive: null,
      notes: null,
      updated_at: expect.any(String)
    })
  })
  it('includes the original revision with id in the write and preserves zero and null', async () => {
    const change = row()
    const values = {
      ...valid,
      min_ability_active: 0,
      min_ability_passive: null,
      notes: 'Example'
    }
    const response = await save(values, JSON.stringify(version))
    expect(response.status).toBe(200)
    expect(change.eq).toHaveBeenCalledWith('id', '1')
    expect(change.eq).toHaveBeenCalledWith('updated_at', version)
    expect(change.maybeSingle).toHaveBeenCalledTimes(1)
    expect(change.update).toHaveBeenCalledWith({
      ...values,
      updated_at: expect.any(String)
    })
  })
  it('guards a missing original timestamp explicitly', async () => {
    const change = row()
    const response = await save(
      { ...valid, min_ability_passive: 60 },
      '"initial"'
    )
    expect(response.status).toBe(200)
    expect(change.is).toHaveBeenCalledWith('updated_at', null)
  })
  it('reports a newer revision as a conflict without a second attempt', async () => {
    const change = row()
    change.maybeSingle.mockResolvedValueOnce({ data: null, error: null })
    const response = await save(valid, JSON.stringify(version))
    expect(response.status).toBe(409)
    expect(change.update).toHaveBeenCalledTimes(1)
  })
})
