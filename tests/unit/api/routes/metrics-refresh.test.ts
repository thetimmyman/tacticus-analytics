import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMockGetRequest } from '@/tests/utils'

const { db, health } = vi.hoisted(() => ({
  db: {
    reads: [] as string[],
    failing: new Set<string>(),
    stalled: null as Promise<void> | null,
    enabledGuilds: 0
  },
  health: vi.fn(async () => ({ healthy: true, checked: true }))
}))

vi.mock('@/app/lib/db', () => {
  const from = (table: string) => {
    let columns = ''
    let filter = ''
    const settle = async () => {
      const name =
        table === 'guild_config'
          ? filter
            ? `guild_config.${filter}`
            : `guild_config.probe:${columns}`
          : table
      db.reads.push(name)
      if (db.stalled && name === 'guild_config.enabled') await db.stalled
      return db.failing.has(name)
        ? { data: null, count: null, error: { message: 'down' } }
        : { data: null, count: db.enabledGuilds, error: null }
    }
    const query = {
      select: (value: string) => ((columns = value), query),
      eq: (column: string) => ((filter ||= column), query),
      not: (column: string) => ((filter ||= column), query),
      order: () => query,
      limit: () => query,
      maybeSingle: settle,
      then: (resolve: (value: unknown) => unknown) => settle().then(resolve)
    }
    return query
  }
  return {
    serviceDb: () => ({
      from,
      rpc: async () => ({ data: null, error: null }),
      auth: {}
    })
  }
})

vi.mock('@/app/lib/health', () => ({
  checkNginxRouting: health,
  checkCloudflaredTunnel: health,
  checkPostgrestSchemaHealth: health
}))

const secret = 'M'.repeat(32)
const previous = process.env.METRICS_SECRET
const probe = 'guild_config.probe:guild_code'
const business = 'guild_config.enabled'
let GET: typeof import('@/app/api/metrics/route').GET

const scrape = async () => {
  const response = await GET(
    createMockGetRequest('/api/metrics', undefined, {
      authorization: `Bearer ${secret}`
    })
  )
  return response.text()
}
const gauge = (text: string, name: string) =>
  Number(text.match(new RegExp(`^${name}\\{[^}]*\\} (\\S+)$`, 'm'))?.[1])
const count = (name: string) => db.reads.filter((read) => read === name).length

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2000-01-01T00:00:00Z'))
  vi.resetModules()
  process.env.METRICS_SECRET = secret
  db.reads = []
  db.failing.clear()
  db.stalled = null
  db.enabledGuilds = 3
  health.mockClear()
  ;({ GET } = await import('@/app/api/metrics/route'))
})

afterEach(() => {
  vi.useRealTimers()
  if (previous === undefined) delete process.env.METRICS_SECRET
  else process.env.METRICS_SECRET = previous
})

describe('metrics business reads', () => {
  it('probes on every scrape and re-reads business numbers after the interval', async () => {
    await scrape()
    db.enabledGuilds = 9
    vi.advanceTimersByTime(30_000)
    const cached = await scrape()

    expect(count(probe)).toBe(2)
    expect(health).toHaveBeenCalledTimes(6)
    expect(count(business)).toBe(1)
    expect(gauge(cached, 'tacticus_active_guilds')).toBe(3)
    expect(gauge(cached, 'tacticus_meta_atlas_last_refresh_timestamp')).toBe(
      Date.now() / 1000
    )

    vi.advanceTimersByTime(5 * 60_000 + 30_000)
    const reread = await scrape()

    expect(count(business)).toBe(2)
    expect(gauge(reread, 'tacticus_active_guilds')).toBe(9)
  })

  it('shares one read between scrapes that overlap', async () => {
    await Promise.all([scrape(), scrape()])

    expect(count(probe)).toBe(2)
    expect(count(business)).toBe(1)
  })

  it('does not make later scrapes wait for a stalled re-read', async () => {
    await scrape()
    let release = () => {}
    db.stalled = new Promise((resolve) => (release = resolve))
    db.enabledGuilds = 9
    vi.advanceTimersByTime(6 * 60_000)
    const stalled = scrape()
    await vi.waitFor(() => expect(count(business)).toBe(2))

    const next = await scrape()
    expect(count(business)).toBe(2)
    expect(gauge(next, 'tacticus_active_guilds')).toBe(3)

    release()
    expect(gauge(await stalled, 'tacticus_active_guilds')).toBe(9)
  })

  it('does not cache a failed read', async () => {
    db.failing.add(business)
    const failed = await scrape()
    expect(gauge(failed, 'tacticus_active_guilds')).toBe(0)

    db.failing.clear()
    vi.advanceTimersByTime(30_000)
    const recovered = await scrape()

    expect(count(business)).toBe(2)
    expect(gauge(recovered, 'tacticus_active_guilds')).toBe(3)
  })

  it('reports a database outage at once and keeps the last business values', async () => {
    await scrape()
    db.failing.add(probe)
    vi.advanceTimersByTime(30_000)
    const text = await scrape()

    expect(gauge(text, 'tacticus_health_check_database_status')).toBe(0)
    expect(gauge(text, 'tacticus_active_guilds')).toBe(3)
  })
})
