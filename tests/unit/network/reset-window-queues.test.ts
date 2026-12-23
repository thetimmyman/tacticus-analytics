import { afterEach, beforeEach, expect, it, vi } from 'vitest'
const mocks = vi.hoisted(() => ({ database: vi.fn(), rpc: vi.fn() }))
vi.mock('@/app/lib/db', () => ({ serviceDb: mocks.database }))
vi.mock('@/app/lib/sync/worker-utils', () => ({ callRpc: mocks.rpc }))
import { registerJobHandler } from '@/app/lib/jobs/dispatcher'
import { runWorkerTick } from '@/app/lib/jobs/worker-tick'
import { handleError } from '@/app/lib/middleware/errorHandler'
import {
  pausedForReset,
  refuseDuringReset
} from '@/app/lib/network/reset-window'
import { tryBeginPlayerRosterRefresh } from '@/app/lib/player/roster-snapshot-store'
import { failSyncJob } from '@/app/lib/sync/sync-job-lifecycle'
import type {
  ServiceSupabaseClient,
  SyncJob,
  WorkerResult
} from '@/app/lib/sync/worker-types'

vi.unmock('@/supabase/functions/_shared/provider-reset-window')

const ENDS = Date.parse('2026-12-23T00:05:00Z')
const LATEST = ENDS + 10 * 60_000

beforeEach(() => {
  vi.stubEnv('PROVIDER_RESET_WINDOW_UTC', '')
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
})

function refusal(): unknown {
  try {
    refuseDuringReset()
  } catch (error) {
    return error
  }
  throw new Error('expected a refusal')
}

/** Runs one refused job through the real worker and returns its queue update. */
async function deferOneWorkJob(kind: string) {
  const handler = vi.fn(async () => refuseDuringReset())
  registerJobHandler(kind, handler)
  const updates: Record<string, unknown>[] = []
  const chain = {
    update: vi.fn((patch: Record<string, unknown>) => {
      updates.push(patch)
      return chain
    }),
    eq: vi.fn(() => chain),
    select: vi.fn(() => chain),
    maybeSingle: vi.fn(async () => ({ data: { id: 1 }, error: null }))
  }
  mocks.database.mockReturnValue({ from: () => chain })
  let claimed = false
  mocks.rpc
    .mockReset()
    .mockImplementation(async (_db: unknown, operation: string) => {
      if (operation !== 'claim_next_work_job')
        return { data: true, error: null }
      if (claimed) return { data: null, error: null }
      claimed = true
      return {
        data: { id: 1, job_type: kind, payload: {}, attempts: 3 },
        error: null
      }
    })
  const pending = runWorkerTick({ classes: ['batch'], deadlineMs: 240000 })
  await vi.runAllTimersAsync()
  return { result: await pending, updates, handler }
}

it.each([
  ['the start', '2026-12-22T23:55:00Z'],
  ['midnight', '2026-12-23T00:00:00Z'],
  ['the last second', '2026-12-23T00:04:59Z']
])(
  'gives a queued job its attempt back and holds it past the window, from %s',
  async (name, time) => {
    vi.setSystemTime(time)
    const { result, updates, handler } = await deferOneWorkJob(
      `synthetic-reset-${name}`
    )
    expect(handler).toHaveBeenCalledTimes(1)
    expect(updates).toHaveLength(1)
    expect(updates[0]).toMatchObject({
      status: 'pending',
      attempts: 2,
      claimed_by: null,
      error: null
    })
    const scheduled = Date.parse(String(updates[0]?.scheduled_for))
    expect(scheduled).toBeGreaterThanOrEqual(ENDS)
    expect(scheduled).toBeLessThan(LATEST)
    expect(result.jobsFailed).toBe(0)
    expect(result.jobsDeferred).toBe(1)
  }
)

it('gives a guild sync job its attempt back and keeps a longer provider hold', async () => {
  vi.setSystemTime('2026-12-23T00:00:00Z')
  const writes: Record<string, unknown>[] = []
  const chain = {
    select: vi.fn(() => chain),
    eq: vi.fn(() => chain),
    single: vi.fn(async () => ({ data: { attempts: 3 }, error: null })),
    update: vi.fn((patch: Record<string, unknown>) => {
      writes.push(patch)
      return chain
    }),
    then: (resolve: (value: unknown) => void) => resolve({ error: null })
  }
  const rpc = vi.fn()
  const job: SyncJob = {
    id: '00000000-0000-4000-8000-000000000001',
    guild_code: 'synthetic',
    job_type: 'full_sync',
    providerHoldUntil: '2026-12-23T03:00:00.000Z'
  }
  const result: WorkerResult = {
    jobId: job.id,
    success: false,
    recordsProcessed: 0,
    playersUpdated: 0,
    errors: [],
    upsertFailures: 0,
    duration: 0
  }
  await failSyncJob(
    refusal(),
    job,
    { from: () => chain, rpc } as unknown as ServiceSupabaseClient,
    'synthetic-worker',
    result
  )
  // No failed job and no strike against the key.
  expect(rpc).not.toHaveBeenCalled()
  expect(mocks.rpc).not.toHaveBeenCalledWith(
    expect.anything(),
    'fail_job',
    expect.anything()
  )
  expect(writes).toHaveLength(1)
  expect(writes[0]).toMatchObject({
    status: 'pending',
    attempts: 2,
    progress: { provider_hold_until: '2026-12-23T03:00:00.000Z' }
  })
  const scheduled = Date.parse(String(writes[0]?.scheduled_for))
  expect(scheduled).toBeGreaterThanOrEqual(ENDS)
  expect(scheduled).toBeLessThan(LATEST)
})

it('spreads held work over ten minutes instead of releasing it at once', () => {
  vi.setSystemTime('2026-12-23T00:00:00Z')
  const random = vi.spyOn(Math, 'random')
  const delays = [0, 0.25, 0.5, 0.75, 0.999].map((value) => {
    random.mockReturnValue(value)
    return (refusal() as { queueDelaySeconds(): number }).queueDelaySeconds()
  })
  expect(delays).toEqual([300, 450, 600, 750, 899])
})

it('uses one wait for the queue and for every reply about the same refusal', () => {
  vi.setSystemTime('2026-12-23T00:00:00Z')
  const error = refusal() as {
    retryAfterSeconds: number
    queueDelaySeconds(): number
  }
  expect(error.queueDelaySeconds()).toBe(error.retryAfterSeconds)
  expect(error.queueDelaySeconds()).toBe(error.queueDelaySeconds())
})

it('tells people when to come back', async () => {
  vi.setSystemTime('2026-12-22T23:55:00Z')
  vi.spyOn(Math, 'random').mockReturnValue(0)
  const response = handleError(refusal())
  expect(response.status).toBe(503)
  expect(response.headers.get('retry-after')).toBe('600')
  expect((await response.json()).error).toMatchObject({
    message:
      'We pause Tacticus requests around the daily server reset. Try again after 00:05 UTC.',
    metadata: { resetPause: true }
  })
})

it('does not record a roster refresh that would not be sent', async () => {
  vi.setSystemTime('2026-12-23T00:00:00Z')
  const rpc = vi.fn()
  await expect(
    tryBeginPlayerRosterRefresh(null, 1, { freshMs: 1000, retryMs: 1000 }, {
      rpc
    } as unknown as ServiceSupabaseClient)
  ).rejects.toMatchObject({ code: 'PROVIDER_ADMISSION_REFUSED' })
  expect(rpc).not.toHaveBeenCalled()
})

it('lets work through on both sides of the window', () => {
  for (const time of ['2026-12-22T23:54:59.999Z', '2026-12-23T00:05:00Z']) {
    vi.setSystemTime(time)
    expect(pausedForReset()).toBe(false)
    expect(() => refuseDuringReset()).not.toThrow()
  }
})
