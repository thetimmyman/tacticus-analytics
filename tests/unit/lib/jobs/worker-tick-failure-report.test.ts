import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/app/lib/db', () => ({
  serviceDb: vi.fn((signal?: AbortSignal) => ({ signal }))
}))

const callRpcMock = vi.fn()
vi.mock('@/app/lib/sync/worker-utils', () => ({
  callRpc: (...args: unknown[]) => callRpcMock(...args)
}))

const log = vi.hoisted(() => ({
  info: vi.fn(),
  warn: vi.fn(),
  error: vi.fn(),
  debug: vi.fn()
}))
vi.mock('@/app/lib/logging', () => ({
  createComponentLogger: () => log
}))

const captureMock = vi.hoisted(() => vi.fn())
vi.mock('@/app/lib/monitoring/sentry', () => ({
  captureSentryException: captureMock
}))

import { runWorkerTick } from '@/app/lib/jobs/worker-tick'
import { registerJobHandler } from '@/app/lib/jobs/dispatcher'
import {
  hasTransientCause,
  isTransientUpstreamError
} from '@/app/lib/monitoring/transient-error'

const now = new Date().toISOString()

function claimOnce(job: {
  job_type: string
  attempts: number
  max_attempts: number
}) {
  let returned = false
  callRpcMock.mockImplementation(async (_client, fn: string) => {
    if (fn !== 'claim_next_work_job') return { data: true, error: null }
    if (returned) return { data: null, error: null }
    returned = true
    return {
      data: {
        id: 7,
        job_class: 'batch',
        payload: {},
        dedupe_key: 'k7',
        status: 'processing',
        priority: 5,
        claimed_by: 'test-worker',
        claimed_at: now,
        scheduled_for: now,
        started_at: now,
        completed_at: null,
        error: null,
        created_at: now,
        updated_at: now,
        ...job
      },
      error: null
    }
  })
}

const boom = new Error('fetch failed: ECONNRESET')
registerJobHandler('always-throws', async () => {
  throw boom
})

describe('runWorkerTick failure reporting', () => {
  beforeEach(() => {
    callRpcMock.mockReset()
    captureMock.mockReset()
    Object.values(log).forEach((fn) => fn.mockReset())
  })

  it('warns without capturing while the job still has attempts left', async () => {
    claimOnce({ job_type: 'always-throws', attempts: 1, max_attempts: 3 })

    const result = await runWorkerTick({
      classes: ['batch'],
      deadlineMs: 240_000
    })

    expect(result.jobsFailed).toBe(1)
    expect(log.warn).toHaveBeenCalledWith(
      expect.objectContaining({ err: boom, jobId: 7, attempts: 1 }),
      'job attempt failed; will retry'
    )
    expect(captureMock).not.toHaveBeenCalled()
  }, 10_000)

  it('logs an error and captures when the final attempt fails', async () => {
    claimOnce({ job_type: 'always-throws', attempts: 3, max_attempts: 3 })

    const result = await runWorkerTick({
      classes: ['batch'],
      deadlineMs: 240_000
    })

    expect(result.jobsFailed).toBe(1)
    expect(log.error).toHaveBeenCalledWith(
      expect.objectContaining({ err: boom, jobId: 7, attempts: 3 }),
      'job failed permanently'
    )
    expect(captureMock).toHaveBeenCalledTimes(1)
    const [reported, context] = captureMock.mock.calls[0] ?? []
    // Not the original: its message could match the transient-error filter.
    expect(reported).toMatchObject({
      message: 'Worker job failed permanently',
      cause: boom
    })
    expect(isTransientUpstreamError(reported)).toBe(false)
    expect(hasTransientCause(reported)).toBe(false)
    expect(context).toEqual({
      tags: { component: 'worker-tick', job_type: 'always-throws' },
      extra: { jobId: 7, attempts: 3, maxAttempts: 3 }
    })
  }, 10_000)

  it('captures a job type that has no registered handler', async () => {
    claimOnce({ job_type: 'never-registered', attempts: 1, max_attempts: 3 })

    await runWorkerTick({ classes: ['batch'], deadlineMs: 240_000 })

    expect(log.error).toHaveBeenCalledWith(
      expect.objectContaining({ jobId: 7, jobType: 'never-registered' }),
      'no handler registered for job type'
    )
    expect(captureMock).toHaveBeenCalledTimes(1)
    expect(captureMock.mock.calls[0]?.[1]).toEqual({
      tags: { component: 'worker-tick', job_type: 'never-registered' },
      extra: { jobId: 7, attempts: 1, maxAttempts: 3 }
    })
  }, 10_000)
})
