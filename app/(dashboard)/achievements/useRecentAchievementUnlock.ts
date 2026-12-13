import { useEffect, useState } from 'react'

export const RECENT_UNLOCK_WINDOW_MS = 24 * 60 * 60 * 1000

export function isRecentAchievementUnlock(
  unlockedAt: string | null,
  nowMs = Date.now()
): boolean {
  if (!unlockedAt) return false

  const unlockedAtMs = Date.parse(unlockedAt)
  if (!Number.isFinite(unlockedAtMs)) return false

  const ageMs = nowMs - unlockedAtMs
  return ageMs >= 0 && ageMs <= RECENT_UNLOCK_WINDOW_MS
}

export function useRecentAchievementUnlock(
  unlockedAt: string | null,
  enabled: boolean
): boolean {
  const [, refreshAtExpiry] = useState(0)

  useEffect(() => {
    if (!enabled || !unlockedAt) return

    const unlockedAtMs = Date.parse(unlockedAt)
    const nowMs = Date.now()
    if (
      !Number.isFinite(unlockedAtMs) ||
      !isRecentAchievementUnlock(unlockedAt, nowMs)
    ) {
      return
    }

    // Invalidate 1ms after the inclusive 24h boundary so long-lived tabs drop stale badges.
    const delayMs = unlockedAtMs + RECENT_UNLOCK_WINDOW_MS - nowMs + 1
    const timeoutId = window.setTimeout(
      () => refreshAtExpiry((version) => version + 1),
      delayMs
    )
    return () => window.clearTimeout(timeoutId)
  }, [enabled, unlockedAt])

  return enabled && isRecentAchievementUnlock(unlockedAt)
}
