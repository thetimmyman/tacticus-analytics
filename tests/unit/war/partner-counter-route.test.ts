import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { GET } from '@/app/api/wars/partner/v1/counters/route'

const { rpc, cache } = vi.hoisted(() => ({
  rpc: vi.fn(),
  cache: { get: vi.fn(), set: vi.fn(), setNx: vi.fn() }
}))
vi.mock('@/app/lib/db', () => ({ serviceDb: () => ({ rpc }) }))
vi.mock('@tacticus/app-core/app-cache', () => ({ appCache: cache }))

const valid = 'defenders=E,D,C,B,A&battlefield_level=3'
const key = 'fake-counter-key'
const get = (query = valid, auth: string | null = key) =>
  GET(
    new NextRequest('http://localhost/api/wars/partner/v1/counters?' + query, {
      headers: auth === null ? {} : { authorization: 'Bearer ' + auth }
    })
  )
const empty = {
  status: 'insufficient_evidence',
  queryContext: { seasons: [29], scope: 'all_history' },
  corpusAsOf: null,
  exactBoard: [],
  exactDefensePooled: [],
  relatedDefense4: [],
  relatedDefense3: [],
  excludedCounts: null,
  limitations: ['Synthetic fixture']
}

describe('Analytics partner counters', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.stubEnv('PARTNER_WAR_META_API_KEY', key)
    cache.get.mockResolvedValue(null)
    cache.setNx.mockResolvedValue(true)
    rpc.mockResolvedValue({ data: empty, error: null })
  })
  afterEach(() => vi.unstubAllEnvs())

  it('rejects unauthenticated and invalid credentials before touching data or cache', async () => {
    expect((await get(valid, null)).status).toBe(401)
    expect((await get(valid, 'bad')).status).toBe(401)
    expect(cache.get).not.toHaveBeenCalled()
    expect(rpc).not.toHaveBeenCalled()
  })

  it('fails closed when unconfigured', async () => {
    vi.stubEnv('PARTNER_WAR_META_API_KEY', '')
    expect((await get()).status).toBe(500)
    expect(rpc).not.toHaveBeenCalled()
  })

  it.each([
    'defenders=A,B,C,D,D&battlefield_level=3',
    'defenders=A,B,C,D,E,E&battlefield_level=3',
    'defenders=A,B,C,D,E&battlefield_level=6',
    'defenders=A,B,C,D,E&battlefield_level=3&limit=11',
    'defenders=A,B,C,D,E&battlefield_level=3&board_id=a-b'
  ])('rejects malformed requests: %s', async (query) => {
    expect((await get(query)).status).toBe(400)
    expect(rpc).not.toHaveBeenCalled()
  })

  it('validates and canonicalizes filters, strips unlisted data and prevents client caching', async () => {
    rpc.mockResolvedValue({
      data: {
        ...empty,
        recordedAttack: { private: true },
        playerId: 'fixture',
        queryContext: { ...empty.queryContext, guildName: 'fixture' }
      },
      error: null
    })
    const res = await get(
      valid + '&board_id=boardA&defender_mow=machineA&limit=5'
    )
    expect(res.status).toBe(200)
    expect(res.headers.get('cache-control')).toBe('private, no-store')
    expect(rpc).toHaveBeenCalledWith('get_partner_war_counter_evidence', {
      p_defender_heroes: ['A', 'B', 'C', 'D', 'E'],
      p_battlefield_level: 3,
      p_board_id: 'boardA',
      p_defender_mow_id: 'machineA',
      p_limit: 5
    })
    expect((await res.json()).counters).toEqual({
      ...empty,
      lowSupportExactBoard: [],
      lowSupportExactDefensePooled: []
    })
  })

  it('returns validation or upstream failures as retryable, never as empty evidence', async () => {
    rpc.mockResolvedValueOnce({
      data: { ...empty, corpusAsOf: '2026-12-01T00:00:00Z' },
      error: null
    })
    const res = await get()
    expect(res.status).toBe(503)
    expect(res.headers.get('retry-after')).toBe('120')
    expect(cache.set).not.toHaveBeenCalled()
    rpc.mockResolvedValueOnce({ data: null, error: { message: 'fixture' } })
    expect((await get()).status).toBe(503)
  })

  it('reuses only validated cache and refuses to duplicate a concurrent database scan', async () => {
    cache.get.mockResolvedValueOnce(empty)
    expect((await get()).status).toBe(200)
    cache.setNx.mockResolvedValueOnce(false)
    expect((await get()).status).toBe(503)
    expect(rpc).not.toHaveBeenCalled()
  })
})
