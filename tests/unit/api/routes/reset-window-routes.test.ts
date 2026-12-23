import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
const mocks = vi.hoisted(() => ({
  from: vi.fn(),
  invoke: vi.fn(),
  cacheSet: vi.fn(),
  authority: vi.fn(),
  enqueue: vi.fn(),
  updateJob: vi.fn(),
  runJob: vi.fn()
}))
vi.mock('@/app/lib/db', () => ({
  db: async () => ({ from: mocks.from }),
  serviceDb: () => ({ from: mocks.from, functions: { invoke: mocks.invoke } })
}))
vi.mock('@/app/lib/auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/app/lib/auth')>()),
  requireRoleForApi: async () => ({
    profile: { guild_code: 'SYNTH', role: 'officer' }
  })
}))
vi.mock('@/app/lib/services/guild-config-service', () => ({
  GuildConfigService: {
    findByCodeOrTag: async () => null,
    getBasic: async () => ({ cluster_code: 'SYNTH' }),
    normalizeCode: (code: string) => code
  }
}))
vi.mock('@tacticus/app-core/app-cache', () => ({
  appCache: {
    get: async () => null,
    set: mocks.cacheSet,
    setNx: mocks.cacheSet
  }
}))
vi.mock('@tacticus/app-core/api-key-helper', () => ({
  getPlayerApiKey: async (member: { player_id: string }) =>
    `synthetic-key-${member.player_id}`
}))
vi.mock('@/app/lib/middleware/api-security-middleware', () => ({
  apiSecurityMiddleware: async () => null
}))
vi.mock('@/app/lib/api/session-user', () => ({
  requireSessionUser: async () => ({ id: 'synthetic-user' })
}))
vi.mock('@/app/lib/onboarding/progress', () => ({
  getOrCreateOnboardingProgress: async () => ({
    sync_status: 'pending',
    guild_code: 'SYNTH'
  }),
  resetStatusFields: vi.fn()
}))
vi.mock('@/app/lib/onboarding/jobs', () => ({
  enqueueOnboardingJob: mocks.enqueue,
  fetchOnboardingJobById: vi.fn(),
  updateOnboardingJobStatus: mocks.updateJob
}))
vi.mock('@/app/lib/onboarding/job-runner', () => ({
  processGuildInitialSyncJob: mocks.runJob
}))
vi.mock('@/app/lib/onboarding/guild-authority', () => ({
  resolveAuthorizedGuildCode: mocks.authority
}))
import { POST as refreshTeamRosters } from '@/app/api/guild-teams/backfill/route'
import { POST as syncGuildTokens } from '@/app/api/guild-tokens/sync/route'
import { POST as testGuildKey } from '@/app/api/guild/test-api-key/route'
import { POST as triggerSync } from '@/app/api/guild/trigger-sync/route'
import { POST as startDataSync } from '@/app/api/onboarding/data-sync/start/route'
import { POST as processJobs } from '@/app/api/onboarding/jobs/process/route'
import { ProviderResetWindowError } from '@/supabase/functions/_shared/provider-admission'
import { providerRefusalResponse } from '@/supabase/functions/_shared/response-helpers'

vi.unmock('@/supabase/functions/_shared/provider-reset-window')

const NOTICE =
  'We pause Tacticus requests around the daily server reset. Try again after 00:05 UTC.'

/** The work starts before the pause and the edge function is stopped by it. */
const JUST_BEFORE = '2026-12-22T23:54:30Z'
const refusal = new ProviderResetWindowError(
  new Date('2026-12-23T00:05:00Z'),
  690
)
const stopped = { success: false, error: refusal.notice, refusal }

const post = (path: string, body: unknown = {}) =>
  new NextRequest(`http://localhost${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      authorization: 'Bearer synthetic-worker-token'
    },
    body: JSON.stringify(body)
  })

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime('2026-12-23T00:00:00Z')
  vi.stubEnv('PROVIDER_RESET_WINDOW_UTC', '')
  vi.stubEnv('ONBOARDING_WORKER_TOKEN', 'synthetic-worker-token')
  for (const mock of Object.values(mocks)) mock.mockReset()
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

it('says when to sync again and keeps the rate limit slot free', async () => {
  const response = await triggerSync(
    post('/api/guild/trigger-sync', { guild_code: 'SYNTH' })
  )
  expect(response.status).toBe(503)
  expect(Number(response.headers.get('retry-after'))).toBeGreaterThanOrEqual(
    300
  )
  expect((await response.json()).error).toMatchObject({
    message: NOTICE,
    metadata: { resetPause: true }
  })
  expect(mocks.cacheSet).not.toHaveBeenCalled()
  expect(mocks.from).not.toHaveBeenCalled()
  expect(mocks.invoke).not.toHaveBeenCalled()
})

it('starts no team roster refresh and keeps its rate limit slot free', async () => {
  const response = await refreshTeamRosters()
  expect(response.status).toBe(503)
  expect((await response.json()).error.message).toBe(NOTICE)
  expect(mocks.cacheSet).not.toHaveBeenCalled()
  expect(mocks.from).not.toHaveBeenCalled()
})

it.each([
  ['during the pause', '2026-12-23T00:00:00Z', ['player_with_cluster']],
  [
    'when no member read would end before the pause',
    '2026-12-22T23:54:50Z',
    ['player_with_cluster', 'player_mapping']
  ]
])(
  'reports no completed guild token sync %s',
  async (_name, time, expectedTables) => {
    vi.setSystemTime(time)
    const send = vi.fn()
    vi.stubGlobal('fetch', send)
    const update = vi.fn()
    const tables: string[] = []
    const chain: Record<string, unknown> = {
      update,
      single: async () => ({
        data: { guild_code: 'SYNTH', cluster_code: 'SYNTH' },
        error: null
      }),
      neq: async () => ({
        data: ['p1', 'p2'].map((player_id) => ({
          player_id,
          display_name: `Synthetic ${player_id}`,
          tacticus_api_key_encrypted: 'synthetic-stored',
          user_id: null
        })),
        error: null
      })
    }
    for (const method of ['select', 'eq', 'not']) chain[method] = () => chain
    mocks.from.mockImplementation((table: string) => {
      tables.push(table)
      return chain
    })
    const response = await syncGuildTokens(
      post('/api/guild-tokens/sync', { guild: 'SYNTH' })
    )
    expect(response.status).toBe(503)
    expect((await response.json()).error).toMatchObject({
      message: NOTICE,
      metadata: { resetPause: true }
    })
    expect(tables).toEqual(expectedTables)
    expect(send).not.toHaveBeenCalled()
    // No key is marked invalid and no token count is overwritten.
    expect(update).not.toHaveBeenCalled()
  }
)

it.each([
  ['first', '2026-12-22T23:54:30Z', 0],
  ['second', '2026-12-22T23:54:29.999Z', 1]
])(
  'gives no verdict on a key when its %s read could run into the pause',
  async (_name, time, sent) => {
    vi.setSystemTime(time)
    const send = vi.fn(async () => {
      vi.setSystemTime('2026-12-22T23:54:31Z')
      return Response.json({ guild: { guildId: 'synthetic-guild' } })
    })
    vi.stubGlobal('fetch', send)
    const response = await testGuildKey(
      post('/api/guild/test-api-key', { api_key: 'synthetic-key-'.repeat(2) })
    )
    expect(response.status).toBe(503)
    expect((await response.json()).error).toMatchObject({
      message: NOTICE,
      metadata: { resetPause: true }
    })
    expect(send).toHaveBeenCalledTimes(sent)
  }
)

it('starts no onboarding sync, so none is left failed', async () => {
  const response = await startDataSync(
    post('/api/onboarding/data-sync/start', { apiKey: 'synthetic-key' })
  )
  expect(response.status).toBe(503)
  expect((await response.json()).error.message).toBe(NOTICE)
  expect(mocks.authority).not.toHaveBeenCalled()
  expect(mocks.enqueue).not.toHaveBeenCalled()
  expect(mocks.from).not.toHaveBeenCalled()
})

it('leaves queued onboarding jobs unclaimed', async () => {
  const response = await processJobs(post('/api/onboarding/jobs/process'))
  expect(response.status).toBe(200)
  expect(await response.json()).toMatchObject({ processed: 0, jobs: [] })
  expect(mocks.from).not.toHaveBeenCalled()
  expect(mocks.runJob).not.toHaveBeenCalled()
})

it('passes on a pause that began during a sync, and does not try again', async () => {
  vi.setSystemTime(JUST_BEFORE)
  mocks.from.mockReturnValue({ upsert: async () => ({ error: null }) })
  mocks.invoke.mockImplementation(async () => ({
    data: null,
    error: {
      message: 'Edge Function returned a non-2xx status code',
      context: providerRefusalResponse(refusal)
    }
  }))
  const response = await triggerSync(
    post('/api/guild/trigger-sync', { guild_code: 'SYNTH' })
  )
  expect(response.status).toBe(503)
  expect(response.headers.get('retry-after')).toBe('690')
  expect((await response.json()).error).toMatchObject({
    message: NOTICE,
    metadata: { resetPause: true }
  })
  expect(mocks.invoke).toHaveBeenCalledTimes(1)
})

it.each([
  ['queued', { job: { id: 'synthetic-job' }, error: null }, 1],
  ['unqueued', { job: null, error: 'synthetic queue failure' }, 0]
])(
  'reports no success for a %s onboarding sync the pause stopped',
  async (_name, queue, closed) => {
    vi.setSystemTime(JUST_BEFORE)
    mocks.authority.mockResolvedValue({ ok: true, guildCode: 'SYNTH' })
    mocks.enqueue.mockResolvedValue(queue)
    mocks.from.mockReturnValue({
      update: () => ({ eq: async () => ({ error: null }) })
    })
    mocks.runJob.mockResolvedValue(stopped)
    const response = await startDataSync(
      post('/api/onboarding/data-sync/start', { apiKey: 'synthetic-key' })
    )
    expect(response.status).toBe(503)
    expect((await response.json()).error.message).toBe(NOTICE)
    expect(mocks.runJob).toHaveBeenCalledTimes(1)
    // The person starts it again, so the queue must not run it a second time.
    expect(mocks.updateJob).toHaveBeenCalledTimes(closed)
    if (closed)
      expect(mocks.updateJob).toHaveBeenCalledWith(
        expect.anything(),
        'synthetic-job',
        'failed',
        { error_message: NOTICE }
      )
  }
)

it('stops the onboarding queue at the first job the pause held back', async () => {
  vi.setSystemTime(JUST_BEFORE)
  const job = {
    id: 'synthetic-job',
    user_id: 'synthetic-user',
    attempts: 0,
    max_attempts: 3
  }
  const updates: unknown[] = []
  const chain: Record<string, unknown> = {
    update: (patch: unknown) => {
      updates.push(patch)
      return chain
    },
    maybeSingle: async () => ({ data: job, error: null })
  }
  for (const method of ['select', 'eq', 'order', 'limit'])
    chain[method] = () => chain
  mocks.from.mockReturnValue(chain)
  mocks.runJob.mockResolvedValue(stopped)
  const response = await processJobs(post('/api/onboarding/jobs/process'))
  expect(await response.json()).toEqual({
    processed: 0,
    skipped: [{ id: 'synthetic-job', reason: 'daily_server_reset' }],
    jobs: []
  })
  expect(mocks.runJob).toHaveBeenCalledTimes(1)
  // Only the claim: the job runner has already put the job back.
  expect(updates).toEqual([expect.objectContaining({ status: 'processing' })])
})
