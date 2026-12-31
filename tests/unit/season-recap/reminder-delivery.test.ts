import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { TypedSupabaseClient } from '@tacticus/app-core/types'

// The real sender and its safety stop; only the network and the database are
// replaced. The delivery log would reach a configured database without this.
const logged = vi.hoisted(() => vi.fn(async () => ({ error: null })))
vi.mock('@/app/lib/db', () => ({
  serviceDb: () => ({ from: () => ({ insert: logged }) })
}))
vi.mock('@/app/lib/webhooks/webhook-url-lookup', () => ({
  loadWebhookUrlById: async (id: string) =>
    'https://discord.com/api/webhooks/' + id + '/example'
}))

const fetchMock = vi.fn()
function sweep(guilds: number) {
  const claims = Array.from({ length: guilds }, (_, i) => ({
    season_id: 42,
    guild_code: 'EXAMPLE-' + i,
    webhook_id: String(1000 + i),
    ends_at: new Date(Date.UTC(2099, 0, 1)).toISOString(),
    role_id: null,
    thread_id: null
  }))
  const reopened: string[] = []
  const query = {
    update: () => query,
    eq: (column: string, value: string) => {
      if (column === 'guild_code') reopened.push(value)
      return query
    }
  }
  const db = {
    rpc: async () => ({ data: claims.splice(0, 1) }),
    from: () => query
  } as unknown as TypedSupabaseClient
  return { db, reopened }
}

beforeEach(() => {
  // A fresh sender for every test, because its safety stop remembers failures.
  vi.resetModules()
  vi.stubGlobal('fetch', fetchMock.mockReset())
  logged.mockClear()
})
afterEach(() => vi.unstubAllGlobals())

it.each([
  { status: 200, retried: false },
  { status: 404, retried: true },
  { status: 429, retried: true },
  { status: 500, retried: true },
  { status: 503, retried: true },
  { status: 504, retried: false }
])('answer $status: tried again $retried', async ({ status, retried }) => {
  const { sendSeasonReminders } =
    await import('@/app/lib/season-recap/reminders')
  fetchMock.mockImplementation(async () => new Response('{}', { status }))
  const { db, reopened } = sweep(1)
  await sendSeasonReminders(db)
  expect(fetchMock).toHaveBeenCalledTimes(1)
  expect(logged).toHaveBeenCalledTimes(1)
  expect(reopened).toHaveLength(retried ? 1 : 0)
})

it('does not repeat a reminder when no answer came back', async () => {
  const { sendSeasonReminders } =
    await import('@/app/lib/season-recap/reminders')
  fetchMock.mockRejectedValue(new Error('socket closed'))
  const { db, reopened } = sweep(1)
  expect(await sendSeasonReminders(db)).toEqual({ posted: 0, failed: 1 })
  expect(reopened).toEqual([])
})

it('keeps every reminder for the next sweep while Discord is down', async () => {
  const { sendSeasonReminders } =
    await import('@/app/lib/season-recap/reminders')
  fetchMock.mockImplementation(async () => new Response('', { status: 503 }))
  const { db, reopened } = sweep(40)
  expect(await sendSeasonReminders(db)).toEqual({ posted: 0, failed: 40 })
  expect(fetchMock.mock.calls.length).toBeLessThan(40)
  expect(new Set(reopened).size).toBe(40)
})
