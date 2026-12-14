import {
  getZonedParts,
  formatLocalDateKey,
  addDaysToLocalDate
} from '@/app/lib/boss-assignments/season-planner/time'
import type { PlannedSession } from '@/app/lib/boss-assignments/season-planner/planner-engine'

type Day = { key: string; tokens: number; sessions: number }

/** Cover the first through last session in local calendar days, including quiet days.
 * A day can contain 23 or 25 hours when the selected time zone changes offset. */
export function planDays(
  sessions: Pick<PlannedSession, 'at' | 'tokensSpent'>[],
  timeZone: string
): Day[] {
  const days = new Map<string, Day>()
  for (const session of sessions) {
    const at = new Date(session.at)
    if (!Number.isFinite(at.getTime())) continue
    const key = formatLocalDateKey(getZonedParts(at, timeZone))
    const day = days.get(key) ?? { key, tokens: 0, sessions: 0 }
    day.sessions++
    day.tokens += session.tokensSpent
    days.set(key, day)
  }
  if (!days.size) return []
  const sorted = [...days.values()].sort((a, b) => a.key.localeCompare(b.key))
  const start = sorted[0]!.key
  const end = sorted[sorted.length - 1]!.key
  const count = 1 + (Date.parse(end) - Date.parse(start)) / 86400000
  // Do not expand a malformed archive into a multi-year chart.
  if (!Number.isInteger(count) || count < 1 || count > 366) return []
  const first = getZonedParts(new Date(start), 'UTC')
  return Array.from({ length: count }, (_, index) => {
    const key = formatLocalDateKey(addDaysToLocalDate(first, index))
    return days.get(key) ?? { key, tokens: 0, sessions: 0 }
  })
}
