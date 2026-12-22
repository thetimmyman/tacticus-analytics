import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const { callRpc, send } = vi.hoisted(() => ({
  callRpc: vi.fn(),
  send: vi.fn()
}))
vi.mock('@/app/lib/network/undici-agent', () => ({
  getSharedFetch: () => send
}))
vi.mock('@/app/lib/db', () => ({ serviceDb: vi.fn(() => ({})) }))
vi.mock('@/app/lib/sync/worker-utils', () => ({ callRpc }))
vi.mock(
  '@tacticus/app-core/logger',
  () => import('@/tests/helpers/logger-mock')
)
vi.mock('@/app/lib/monitoring/sentry', () => ({
  captureSentryException: vi.fn()
}))

import { runWorkerTick } from '@/app/lib/jobs/worker-tick'
import { registerGuildHistoricalBackfillHandler } from '@/app/lib/jobs/guild-historical-backfill'

registerGuildHistoricalBackfillHandler()

function claimBackfillOnce(attempts: number) {
  let claimed = false
  callRpc.mockImplementation(async (_client, name: string) => {
    if (name !== 'claim_next_work_job') return { data: true, error: null }
    if (claimed) return { data: null, error: null }
    claimed = true
    return {
      data: {
        id: 7,
        job_type: 'guild_historical_backfill',
        job_class: 'heavy',
        payload: { guild_code: 'TEST' },
        attempts,
        max_attempts: 3
      },
      error: null
    }
  })
}

async function backoffAfter(response: Response, attempts = 1) {
  send.mockResolvedValue(response)
  claimBackfillOnce(attempts)
  const result = await runWorkerTick({ classes: ['heavy'], deadlineMs: 60_000 })
  expect(result.jobsFailed).toBe(1)
  expect(send).toHaveBeenCalledTimes(1)
  const failure = callRpc.mock.calls.find((call) => call[1] === 'fail_work_job')
  return failure?.[2].p_backoff_seconds
}

beforeEach(() => {
  vi.spyOn(Math, 'random').mockReturnValue(0.5)
})
afterEach(() => {
  vi.restoreAllMocks()
  callRpc.mockReset()
  send.mockReset()
})

it('holds a backfill for the full wait when the live season is rate limited', async () => {
  expect(
    await backoffAfter(
      Response.json(
        { success: false, retry_after_seconds: 1800 },
        { status: 503, headers: { 'retry-after': '1800' } }
      )
    )
  ).toBe(1815)
}, 10_000)

it('holds a backfill that a rate limit stopped part way', async () => {
  expect(
    await backoffAfter(
      Response.json({ success: false, retry_after_seconds: 1800 })
    )
  ).toBe(1815)
}, 10_000)

it('keeps the ordinary backoff when nothing asked for a wait', async () => {
  expect(
    await backoffAfter(Response.json({ success: false }, { status: 500 }), 2)
  ).toBe(2)
}, 10_000)
