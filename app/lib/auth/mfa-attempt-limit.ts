import 'server-only'

import { appCache } from '@tacticus/app-core/app-cache'

/**
 * Per-account budget for two-factor code checks. The auth server's own limit is keyed on a
 * proxy address all users share, so it cannot stop guessing against one account.
 */
export const MFA_ATTEMPT_WINDOWS = [
  { name: 'burst', seconds: 5 * 60, limit: 5 },
  { name: 'day', seconds: 24 * 60 * 60, limit: 20 }
] as const

export type MfaAttemptDecision =
  { allowed: true } | { allowed: false; retryAfterSeconds: number }

const KEY_PREFIX = 'mfa:attempt'

// Per-process windows used only while Redis is unavailable: a guess budget must not vanish in an outage.
const localWindows = new Map<string, { count: number; expiresAt: number }>()

function incrLocal(key: string, seconds: number, now: number) {
  const entry = localWindows.get(key)
  if (!entry || now >= entry.expiresAt) {
    localWindows.set(key, { count: 1, expiresAt: now + seconds * 1000 })
    return { count: 1, ttlSeconds: seconds }
  }
  entry.count += 1
  return {
    count: entry.count,
    ttlSeconds: Math.max(1, Math.ceil((entry.expiresAt - now) / 1000))
  }
}

/** Counts one code check against every window; rejects once any window is over its limit. */
export async function consumeMfaAttempt(
  userId: string,
  now: number = Date.now()
): Promise<MfaAttemptDecision> {
  let retryAfterSeconds = 0
  for (const window of MFA_ATTEMPT_WINDOWS) {
    const key = `${KEY_PREFIX}:${window.name}:${userId}`
    let hit = null
    try {
      hit = await appCache.incrFixedWindow(key, window.seconds)
    } catch {
      hit = null
    }
    hit ??= incrLocal(key, window.seconds, now)
    if (hit.count > window.limit) {
      retryAfterSeconds = Math.max(retryAfterSeconds, hit.ttlSeconds)
    }
  }
  return retryAfterSeconds > 0
    ? { allowed: false, retryAfterSeconds }
    : { allowed: true }
}

/** Exported for tests only. */
export function resetLocalMfaAttemptWindows(): void {
  localWindows.clear()
}
