import { afterEach, beforeEach, expect, it, vi } from 'vitest'
const mocks = vi.hoisted(() => ({
  query: vi.fn(),
  invoke: vi.fn(),
  mutate: vi.fn(),
  sharedFetch: vi.fn(),
  globalFetch: vi.fn(),
  ensureSession: vi.fn(),
  database: vi.fn(),
  sentry: vi.fn()
}))
vi.mock('@/app/lib/network/direct-supabase', () => ({
  createDirectClient: () => ({
    query: mocks.query,
    invoke: mocks.invoke,
    mutate: mocks.mutate
  })
}))
vi.mock('@/app/lib/network/undici-agent', () => ({
  getSharedFetch: () => mocks.sharedFetch
}))
vi.mock('@/app/lib/loki/batch-session-refresh', () => ({
  ensureSharedLokiSession: mocks.ensureSession,
  createRestSharedSessionStore: () => ({})
}))
vi.mock('@/app/lib/services/season-timing-service', () => ({
  getSeasonTiming: async (season?: number) => ({
    seasonNumber: season ?? 100,
    hasEnded: season === 99
  })
}))
vi.mock('@/app/lib/herald/from-db', () => ({ runHeraldFromDb: vi.fn() }))
vi.mock('@/app/lib/monitoring/sentry', () => ({
  captureSentryException: mocks.sentry
}))
vi.mock('@/app/lib/db', () => ({ serviceDb: mocks.database }))
vi.mock('@tacticus/app-core/encryption', () => ({
  resolveStoredSecret: async () => 'synthetic-key'
}))
import { __internal as batchSync } from '@/app/lib/jobs/guild-batch-sync'
import { __internal as backfill } from '@/app/lib/jobs/guild-historical-backfill'
import { __internal as guildSync } from '@/app/lib/jobs/guild-sync'
import { __internal as ranks } from '@/app/lib/jobs/reconcile-guild-ranks'
import { __internal as seasons } from '@/app/lib/jobs/season-transition-monitor'
import { ProviderResetWindowError } from '@/supabase/functions/_shared/provider-admission'
import { providerRefusalResponse } from '@/supabase/functions/_shared/response-helpers'

vi.unmock('@/supabase/functions/_shared/provider-reset-window')

const context = { jobId: 1, workerId: 'synthetic-worker', attempts: 1 }
const MIDNIGHT = '2026-12-23T00:00:00Z'
/** The last moment a request without its own limit may start. */
const LAST_START = '2026-12-22T23:54:59.999Z'
const refusal = { code: 'PROVIDER_ADMISSION_REFUSED', localBackPressure: true }
/** What an edge function's marked answer becomes when the pause stopped it. */
const edgeRefusal = new ProviderResetWindowError(
  new Date('2026-12-23T00:05:00Z'),
  330
)

const guildCodes = (count: number) =>
  Array.from({ length: count }, (_, index) => ({
    guild_code: `SYNTH${index}`,
    auto_sync_enabled: true,
    consecutive_sync_failures: 0,
    last_successful_sync: null
  }))

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(MIDNIGHT)
  vi.stubEnv('PROVIDER_RESET_WINDOW_UTC', '')
  vi.stubEnv('SUPABASE_URL', 'http://database.example.invalid')
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'synthetic-anon')
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'synthetic-service')
  vi.stubGlobal('fetch', mocks.globalFetch)
  for (const mock of Object.values(mocks)) mock.mockReset()
  mocks.query.mockResolvedValue({ data: [], error: null })
  mocks.mutate.mockResolvedValue({ data: null, error: null })
  mocks.invoke.mockResolvedValue({
    data: { success: true, stats: { totalInserted: 0 } },
    error: null
  })
  mocks.ensureSession.mockResolvedValue({
    sessionId: null,
    userId: null,
    connected: false,
    reused: false,
    durationMs: 1
  })
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

it('skips the every-minute guild sync, so nothing piles up for 00:05', async () => {
  expect(await guildSync.guildSyncHandler({}, context)).toEqual({
    message: 'Skipped: paused around the daily server reset'
  })
  expect(mocks.query).not.toHaveBeenCalled()
  expect(mocks.ensureSession).not.toHaveBeenCalled()
  expect(mocks.invoke).not.toHaveBeenCalled()

  vi.setSystemTime('2026-12-23T00:05:00Z')
  await guildSync.guildSyncHandler({}, context)
  expect(mocks.query).toHaveBeenCalledTimes(1)
})

it('skips the realtime batch and puts the hourly batch back in the queue', async () => {
  expect(
    await batchSync.guildBatchSyncHandler({ realtimeOnly: true }, context)
  ).toEqual({ message: 'Skipped: paused around the daily server reset' })
  await expect(
    batchSync.guildBatchSyncHandler({}, context)
  ).rejects.toMatchObject(refusal)
  expect(mocks.sharedFetch).not.toHaveBeenCalled()
  expect(mocks.ensureSession).not.toHaveBeenCalled()
  expect(mocks.sentry).not.toHaveBeenCalled()
})

it('ends a batch early instead of asking for guilds the edge would refuse', async () => {
  vi.setSystemTime(LAST_START)
  const synced: string[] = []
  mocks.sharedFetch.mockImplementation(
    async (url: string, init?: { body?: string }) => {
      if (!url.includes('/functions/v1/')) return Response.json(guildCodes(9))
      synced.push(JSON.parse(init?.body ?? '{}').guild_code)
      return Response.json({ success: true, stats: { finalValidEntries: 1 } })
    }
  )
  const pending = batchSync.guildBatchSyncHandler({}, context)
  await vi.runAllTimersAsync()
  expect(await pending).toMatchObject({
    guildsProcessed: 8,
    failed: 0,
    guildsDeferred: 1
  })
  expect(synced).toHaveLength(8)
})

it('counts guilds the edge held back as deferred, not failed, and asks for no more', async () => {
  vi.setSystemTime('2026-12-22T23:54:30Z')
  const asked: string[] = []
  mocks.sharedFetch.mockImplementation(
    async (url: string, init?: { body?: string }) => {
      if (!url.includes('/functions/v1/')) return Response.json(guildCodes(20))
      asked.push(JSON.parse(init?.body ?? '{}').guild_code)
      return asked.length === 1
        ? Response.json({ success: true, stats: { finalValidEntries: 1 } })
        : providerRefusalResponse(edgeRefusal)
    }
  )
  const pending = batchSync.guildBatchSyncHandler({}, context)
  await vi.runAllTimersAsync()
  expect(await pending).toMatchObject({
    guildsProcessed: 1,
    successful: 1,
    failed: 0,
    guildsDeferred: 19
  })
  expect(asked).toHaveLength(8)
})

it('counts a premium guild the edge held back as deferred, not failed', async () => {
  vi.setSystemTime('2026-12-22T23:54:30Z')
  mocks.query.mockResolvedValue({
    data: guildCodes(2).map((guild) => ({ ...guild, enabled: true })),
    error: null
  })
  mocks.invoke
    .mockResolvedValueOnce({
      data: { success: true, stats: { finalValidEntries: 1 } },
      error: null
    })
    .mockResolvedValueOnce({
      data: null,
      error: 'HTTP 503: synthetic',
      resetRefusal: edgeRefusal
    })
  const pending = guildSync.guildSyncHandler({}, context)
  await vi.runAllTimersAsync()
  expect(await pending).toMatchObject({
    synced: 1,
    successful: 1,
    failed: 0,
    deferred: 1
  })
})

it('refuses a historical backfill before calling the edge function', async () => {
  await expect(
    backfill.handler({ guild_code: 'SYNTH' }, context)
  ).rejects.toMatchObject(refusal)
  expect(mocks.invoke).not.toHaveBeenCalled()
})

it.each([
  ['refused it', { data: null, error: 'HTTP 503: synthetic' }],
  ['stopped partway', { data: { success: true }, error: null }]
])(
  'puts a backfill back in the queue when the edge %s for the reset',
  async (_name, answer) => {
    vi.setSystemTime(LAST_START)
    mocks.invoke.mockResolvedValue({ ...answer, resetRefusal: edgeRefusal })
    await expect(
      backfill.handler({ guild_code: 'SYNTH' }, context)
    ).rejects.toBe(edgeRefusal)
    expect(mocks.invoke).toHaveBeenCalledTimes(1)
  }
)

const seasonDone = {
  data: { success: true, stats: { totalInserted: 1 } },
  error: null
}

it.each([
  ['at midnight', MIDNIGHT, 0, seasonDone],
  ['when the pause starts during the run', LAST_START, 5, seasonDone],
  [
    'when only the edge saw the pause begin',
    '2026-12-22T23:54:00Z',
    5,
    {
      data: null,
      error: 'HTTP 503: synthetic',
      resetRefusal: edgeRefusal
    }
  ]
])(
  'stops the season backfill without moving its cursor %s',
  async (_name, time, invoked, answer) => {
    vi.setSystemTime(time)
    mocks.query.mockImplementation(async (path: string) => ({
      data: path.startsWith('season_tracking')
        ? [{ id: 7, last_tracked_season: 99, last_check_date: '2026-12-01' }]
        : guildCodes(6),
      error: null
    }))
    mocks.invoke.mockImplementation(async () => {
      if (time === LAST_START) vi.setSystemTime('2026-12-22T23:55:00Z')
      return answer
    })
    await expect(
      seasons.seasonTransitionMonitorHandler({}, context)
    ).rejects.toMatchObject(refusal)
    expect(mocks.invoke).toHaveBeenCalledTimes(invoked)
    expect(mocks.mutate).not.toHaveBeenCalled()
  }
)

it('holds the whole rank job instead of skipping its guilds', async () => {
  const chain: Record<string, unknown> = {
    then: (resolve: (value: unknown) => void) =>
      resolve({
        data: [
          {
            guild_code: 'SYNTH',
            display_name: 'Synthetic',
            guild_id: 'synthetic-guild',
            api_key_encrypted: 'synthetic-stored',
            consecutive_sync_failures: 0,
            api_key_is_valid: true
          }
        ],
        error: null
      })
  }
  for (const method of ['select', 'eq', 'not', 'in', 'update'])
    chain[method] = vi.fn(() => chain)
  mocks.database.mockReturnValue({ from: () => chain })
  const refused = expect(
    ranks.reconcileGuildRanksHandler({}, context)
  ).rejects.toMatchObject(refusal)
  await vi.runAllTimersAsync()
  await refused
  expect(mocks.globalFetch).not.toHaveBeenCalled()
  expect(chain.update).not.toHaveBeenCalled()
  expect(mocks.sentry).not.toHaveBeenCalled()
})
