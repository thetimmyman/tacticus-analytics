import { beforeEach, describe, expect, it, vi } from 'vitest'

const incrFixedWindow = vi.fn()
vi.mock('@tacticus/app-core/app-cache', () => ({
  appCache: {
    incrFixedWindow: (...args: unknown[]) => incrFixedWindow(...args)
  }
}))

const { checkMcpRateLimit, MCP_RATE_LIMITS, __testing } =
  await import('@/app/lib/mcp/rate-limit')

const counts = new Map<string, number>()

beforeEach(() => {
  counts.clear()
  __testing.resetFallback()
  incrFixedWindow.mockReset()
  incrFixedWindow.mockImplementation(async (key: string) => {
    const count = (counts.get(key) ?? 0) + 1
    counts.set(key, count)
    return { count, ttlSeconds: 37 }
  })
})

const userA = { userId: 'user-a', clientId: 'client-1' }

describe('checkMcpRateLimit', () => {
  it('allows up to the per-user limit, then returns Retry-After', async () => {
    for (let i = 0; i < MCP_RATE_LIMITS.user.limit; i += 1) {
      expect((await checkMcpRateLimit(userA)).allowed).toBe(true)
    }
    expect(await checkMcpRateLimit(userA)).toEqual({
      allowed: false,
      scope: 'user',
      retryAfterSeconds: 37
    })
  })

  it('keeps users independent', async () => {
    for (let i = 0; i <= MCP_RATE_LIMITS.user.limit; i += 1)
      await checkMcpRateLimit(userA)
    expect(
      (await checkMcpRateLimit({ userId: 'user-b', clientId: 'client-1' }))
        .allowed
    ).toBe(true)
  })

  it('caps one client across many users', async () => {
    for (let i = 0; i < MCP_RATE_LIMITS.client.limit; i += 1) {
      expect(
        (await checkMcpRateLimit({ userId: `user-${i}`, clientId: 'client-x' }))
          .allowed
      ).toBe(true)
    }
    expect(
      await checkMcpRateLimit({ userId: 'user-new', clientId: 'client-x' })
    ).toMatchObject({
      allowed: false,
      scope: 'client'
    })
  })

  it('falls back to a per-pod counter when Redis is unavailable', async () => {
    incrFixedWindow.mockResolvedValue(null)
    for (let i = 0; i < MCP_RATE_LIMITS.user.limit; i += 1) {
      expect((await checkMcpRateLimit(userA)).allowed).toBe(true)
    }
    const result = await checkMcpRateLimit(userA)
    expect(result).toMatchObject({ allowed: false, scope: 'user' })
    if (!result.allowed) expect(result.retryAfterSeconds).toBeGreaterThan(0)
  })

  it('falls back when Redis throws', async () => {
    incrFixedWindow.mockRejectedValue(new Error('down'))
    expect((await checkMcpRateLimit(userA)).allowed).toBe(true)
  })
})
