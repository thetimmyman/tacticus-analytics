import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { NextRequest } from 'next/server'

// GET /api/wars/partner/v1/*: routes that serve a caller without a session. Every one must fail closed on the partner key and may only hand
// back the calculated aggregates.

const KEY = 'partner-key-for-tests'
const BASE = 'http://localhost/api/wars/partner/v1'

type Handler = (req: NextRequest) => Promise<Response>

describe('partner war meta routes', () => {
  let rpc: ReturnType<typeof vi.fn>
  let lineups: Handler
  let cores: Handler

  beforeEach(async () => {
    vi.resetModules()
    rpc = vi.fn(async (name: string) =>
      name === 'get_global_war_meta_filters'
        ? { data: { seasons: [29], battlefieldLevels: [3] }, error: null }
        : { data: [{ lineup_id: 'abc', uses: 9, wins: 7 }], error: null }
    )

    vi.doMock('@/app/lib/db', () => ({ serviceDb: () => ({ rpc }) }))
    const logger = {
      info: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
      debug: vi.fn()
    }
    vi.doMock('@/app/lib/logging', async (importOriginal) => ({
      ...(await importOriginal<typeof import('@/app/lib/logging')>()),
      createComponentLogger: () => logger
    }))
    vi.stubEnv('PARTNER_WAR_META_API_KEY', KEY)

    lineups = (await import('@/app/api/wars/partner/v1/lineups/route')).GET
    cores = (await import('@/app/api/wars/partner/v1/cores/route')).GET
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllEnvs()
  })

  const get = (path: string, auth: string | null = `Bearer ${KEY}`) =>
    new NextRequest(`${BASE}${path}`, {
      headers: auth ? { authorization: auth } : {}
    })

  const routes = (): Array<[string, Handler, string]> => [
    ['lineups', lineups, '/lineups'],
    ['cores', cores, '/cores']
  ]

  it('rejects a request with no key, and reads nothing', async () => {
    for (const [, handler, path] of routes()) {
      expect((await handler(get(path, null))).status).toBe(401)
    }
    expect(rpc).not.toHaveBeenCalled()
  })

  it('rejects a wrong key', async () => {
    for (const [, handler, path] of routes()) {
      expect((await handler(get(path, 'Bearer nope'))).status).toBe(401)
    }
    expect(rpc).not.toHaveBeenCalled()
  })

  it('refuses every request while the key is not configured', async () => {
    vi.stubEnv('PARTNER_WAR_META_API_KEY', '')
    for (const [, handler, path] of routes()) {
      expect((await handler(get(path, 'Bearer '))).status).toBe(500)
    }
    expect(rpc).not.toHaveBeenCalled()
  })

  it('returns lineups for the requested side, uncached', async () => {
    const res = await lineups(
      get('/lineups?side=defense&seasons=29&battlefield_levels=3')
    )
    expect(res.status).toBe(200)
    expect(res.headers.get('cache-control')).toBe('private, no-store')
    expect(rpc).toHaveBeenCalledWith(
      'get_global_war_lineup_stats',
      expect.objectContaining({
        p_side: 'defense',
        p_seasons: [29],
        p_battlefield_levels: [3],
        p_limit: 100
      })
    )
    const body = await res.json()
    expect(body.side).toBe('defense')
    expect(body.lineups).toEqual([{ lineup_id: 'abc', uses: 9, wins: 7 }])
    expect(body.filters).toEqual({ seasons: [29], battlefieldLevels: [3] })
  })

  it('caps the page size a caller can ask for', async () => {
    await lineups(get('/lineups?limit=100000'))
    await cores(get('/cores?limit=100000'))
    for (const [, args] of rpc.mock.calls.filter(
      ([name]) => name !== 'get_global_war_meta_filters'
    )) {
      expect(args.p_limit).toBe(500)
    }
  })

  it('returns cores at the requested size and rejects an invalid size', async () => {
    const res = await cores(get('/cores?core_size=4'))
    expect(res.status).toBe(200)
    expect(rpc).toHaveBeenCalledWith(
      'get_global_war_core_compositions',
      expect.objectContaining({ p_side: 'offense', p_core_size: 4 })
    )
    expect((await cores(get('/cores?core_size=9'))).status).toBe(400)
  })

  it('reports a failed query as an error, never as an empty result', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'boom' } })
    expect((await lineups(get('/lineups'))).status).toBe(500)
    expect((await cores(get('/cores'))).status).toBe(500)
  })
})
