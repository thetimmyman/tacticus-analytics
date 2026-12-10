import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))

const cache = vi.hoisted(() => {
  const windows = new Map<string, number>()
  return {
    windows,
    available: true,
    incrFixedWindow: vi.fn(async (key: string, seconds: number) => {
      if (!cache.available) return null
      const count = (windows.get(key) ?? 0) + 1
      windows.set(key, count)
      return { count, ttlSeconds: seconds }
    })
  }
})

vi.mock('@tacticus/app-core/app-cache', () => ({
  appCache: { incrFixedWindow: cache.incrFixedWindow }
}))

import {
  consumeMfaAttempt,
  MFA_ATTEMPT_WINDOWS,
  resetLocalMfaAttemptWindows
} from '@/app/lib/auth/mfa-attempt-limit'

const USER_A = '00000000-0000-4000-8000-00000000000a'
const USER_B = '00000000-0000-4000-8000-00000000000b'
const burst = MFA_ATTEMPT_WINDOWS[0]
const day = MFA_ATTEMPT_WINDOWS[1]

describe('consumeMfaAttempt', () => {
  beforeEach(() => {
    cache.windows.clear()
    cache.available = true
    cache.incrFixedWindow.mockClear()
    resetLocalMfaAttemptWindows()
  })

  it('admits exactly the burst limit, then rejects with the window as retry time', async () => {
    for (let i = 0; i < burst.limit; i++) {
      expect(await consumeMfaAttempt(USER_A)).toEqual({ allowed: true })
    }
    expect(await consumeMfaAttempt(USER_A)).toEqual({
      allowed: false,
      retryAfterSeconds: burst.seconds
    })
  })

  it('keeps one budget per account', async () => {
    for (let i = 0; i <= burst.limit; i++) await consumeMfaAttempt(USER_A)
    expect(await consumeMfaAttempt(USER_B)).toEqual({ allowed: true })
  })

  it('enforces the daily cap after burst windows reset', async () => {
    for (let i = 0; i < day.limit; i++) {
      cache.windows.delete(`mfa:attempt:burst:${USER_A}`)
      expect((await consumeMfaAttempt(USER_A)).allowed).toBe(true)
    }
    cache.windows.delete(`mfa:attempt:burst:${USER_A}`)
    expect(await consumeMfaAttempt(USER_A)).toEqual({
      allowed: false,
      retryAfterSeconds: day.seconds
    })
  })

  it('still limits per process when Redis is unavailable', async () => {
    cache.available = false
    const now = 1_000_000
    for (let i = 0; i < burst.limit; i++) {
      expect((await consumeMfaAttempt(USER_A, now)).allowed).toBe(true)
    }
    expect((await consumeMfaAttempt(USER_A, now)).allowed).toBe(false)
    expect(
      (await consumeMfaAttempt(USER_A, now + burst.seconds * 1000)).allowed
    ).toBe(true)
  })

  it('treats a throwing cache like an outage', async () => {
    cache.incrFixedWindow.mockRejectedValue(new Error('down'))
    for (let i = 0; i < burst.limit; i++) await consumeMfaAttempt(USER_A)
    expect((await consumeMfaAttempt(USER_A)).allowed).toBe(false)
    cache.incrFixedWindow.mockReset()
  })
})
