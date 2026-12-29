import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

const mocks = vi.hoisted(() => ({
  send: vi.fn(),
  guard: vi.fn(),
  remind: vi.fn()
}))
vi.mock('@/app/lib/season-recap/reminders', () => ({
  sendSeasonReminders: mocks.remind
}))
vi.mock('@/app/lib/season-recap/sweep', () => ({
  sendSeasonRecaps: mocks.send
}))
vi.mock('@/app/lib/scheduler/cron-guard', () => ({ cronGuard: mocks.guard }))
vi.mock('@/app/lib/db', () => ({ serviceDb: () => ({}) }))

import { POST } from '@/app/api/cron/season-recaps/route'

const request = (secret?: string) =>
  new NextRequest('http://localhost/api/cron/season-recaps', {
    method: 'POST',
    headers: secret ? { authorization: 'Bearer ' + secret } : {}
  })
const counts = { posted: 1, empty: 0, rejected: 0, failed: 0 }

describe('POST /api/cron/season-recaps', () => {
  beforeEach(() => {
    vi.stubEnv('CRON_SECRET', 'top-secret')
    mocks.send.mockReset().mockResolvedValue(counts)
    mocks.remind.mockReset().mockResolvedValue({ posted: 1, failed: 0 })
    mocks.guard.mockReset().mockResolvedValue({ shouldExecute: true })
  })
  afterEach(() => vi.unstubAllEnvs())

  it('sends the recaps that are due', async () => {
    const response = await POST(request('top-secret'))
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({
      ...counts,
      reminders: { posted: 1, failed: 0 }
    })
  })

  it('refuses a caller without the secret', async () => {
    expect((await POST(request())).status).toBe(401)
    expect(mocks.remind).not.toHaveBeenCalled()
    expect(mocks.send).not.toHaveBeenCalled()
  })

  it('does nothing on a standby server', async () => {
    mocks.guard.mockResolvedValue({ shouldExecute: false, reason: 'standby' })
    const response = await POST(request('top-secret'))
    expect(await response.json()).toEqual({ skipped: true, reason: 'standby' })
    expect(mocks.remind).not.toHaveBeenCalled()
    expect(mocks.send).not.toHaveBeenCalled()
  })
})
