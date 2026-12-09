import 'server-only'

import { appCache } from '@tacticus/app-core/app-cache'
import { boundMap } from '@/app/lib/middleware/bounded-map'

/**
 * Fixed windows on shared Redis, falling back to a bounded per-pod counter
 * during a Redis outage (the repo-wide limiter pattern). The client ceiling
 * caps one OAuth client across all of its users.
 */
export const MCP_RATE_LIMITS = {
  user: { limit: 60, windowSeconds: 60 },
  client: { limit: 600, windowSeconds: 60 }
} as const

export type McpRateLimitScope = keyof typeof MCP_RATE_LIMITS

export type McpRateLimitResult =
  | { allowed: true }
  | { allowed: false; scope: McpRateLimitScope; retryAfterSeconds: number }

interface WindowHit {
  count: number
  ttlSeconds: number
}

const KEY_PREFIX = 'ratelimit:mcp'
const FALLBACK_MAX_ENTRIES = 10_000
const fallbackWindows = new Map<string, { count: number; resetAt: number }>()

function hitFallback(key: string, windowSeconds: number, now: number) {
  const current = fallbackWindows.get(key)
  if (!current || now >= current.resetAt) {
    boundMap(
      fallbackWindows,
      FALLBACK_MAX_ENTRIES,
      (entry, at) => at >= entry.resetAt
    )
    fallbackWindows.set(key, { count: 1, resetAt: now + windowSeconds * 1000 })
    return { count: 1, ttlSeconds: windowSeconds }
  }
  current.count += 1
  return {
    count: current.count,
    ttlSeconds: Math.max(1, Math.ceil((current.resetAt - now) / 1000))
  }
}

async function hit(
  key: string,
  windowSeconds: number,
  now: number
): Promise<WindowHit> {
  try {
    const shared = await appCache.incrFixedWindow(key, windowSeconds)
    if (shared) return shared
  } catch {
    // Outage: fall through to the per-pod counter.
  }
  return hitFallback(key, windowSeconds, now)
}

export async function checkMcpRateLimit(
  principal: { userId: string; clientId: string },
  now: number = Date.now()
): Promise<McpRateLimitResult> {
  const scopes: Array<[McpRateLimitScope, string]> = [
    ['user', `${KEY_PREFIX}:user:${principal.userId}`],
    ['client', `${KEY_PREFIX}:client:${principal.clientId}`]
  ]

  for (const [scope, key] of scopes) {
    const { limit, windowSeconds } = MCP_RATE_LIMITS[scope]
    const result = await hit(key, windowSeconds, now)
    if (result.count > limit) {
      return {
        allowed: false,
        scope,
        retryAfterSeconds: Math.max(1, result.ttlSeconds)
      }
    }
  }
  return { allowed: true }
}

export const __testing = {
  resetFallback: () => fallbackWindows.clear()
}
