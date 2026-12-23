/**
 * The game resets daily at 00:00 UTC, and nothing may be sent to it around then.
 * This is arithmetic on UTC epoch time, so no calendar, time zone or daylight
 * saving rule can move the window. The caller supplies the clock.
 */
const DAY_MS = 86_400_000
const MINUTE_MS = 60_000
const DEFAULT_WINDOW = { startMs: 1435 * MINUTE_MS, lengthMs: 10 * MINUTE_MS }
/** A typing mistake must not turn a short pause into an outage. */
const LONGEST_WINDOW_MS = 60 * MINUTE_MS

export interface ProviderResetPause {
  /** Whole time until requests may start again, always more than zero. */
  waitMs: number
  /** Length of the window; held work resumes spread over the same time. */
  windowMs: number
}

function minuteOfDay(hours: string, minutes: string): number {
  return (Number(hours) * 60 + Number(minutes)) * MINUTE_MS
}

/**
 * Reads `HH:MM-HH:MM` in UTC. A setting can only widen the default window: one
 * that leaves out any part of it, is too long or is unreadable changes nothing.
 */
function resetWindow(setting: string | undefined) {
  const match = /^([01]\d|2[0-3]):([0-5]\d)-([01]\d|2[0-3]):([0-5]\d)$/.exec(
    setting?.trim() ?? ''
  )
  if (!match) return DEFAULT_WINDOW
  const [, startHours = '', startMinutes = '', endHours = '', endMinutes = ''] =
    match
  const startMs = minuteOfDay(startHours, startMinutes)
  const lengthMs =
    (minuteOfDay(endHours, endMinutes) - startMs + DAY_MS) % DAY_MS
  // How long before the default window this one opens, across midnight too.
  const leadMs = (DEFAULT_WINDOW.startMs - startMs + DAY_MS) % DAY_MS
  return lengthMs <= LONGEST_WINDOW_MS &&
    leadMs + DEFAULT_WINDOW.lengthMs <= lengthMs
    ? { startMs, lengthMs }
    : DEFAULT_WINDOW
}

/**
 * Null when a request may start now. The first instant of the window is inside
 * it, the last is not. A request with a real time limit must also be certain to
 * end before the window. Without a limit its end is unknown, and it may start
 * until the window opens. A clock that gives no time refuses.
 */
export function providerResetPause(options: {
  now: number
  setting?: string
  /** Only a limit that really stops the whole request, response body included. */
  endsWithinMs?: number
}): ProviderResetPause | null {
  const { startMs, lengthMs } = resetWindow(options.setting)
  if (!Number.isFinite(options.now))
    return { waitMs: lengthMs, windowMs: lengthMs }
  const sinceStart = (((options.now - startMs) % DAY_MS) + DAY_MS) % DAY_MS
  if (sinceStart < lengthMs)
    return { waitMs: lengthMs - sinceStart, windowMs: lengthMs }
  const { endsWithinMs } = options
  const untilStart = DAY_MS - sinceStart
  return endsWithinMs !== undefined &&
    Number.isFinite(endsWithinMs) &&
    endsWithinMs >= untilStart
    ? { waitMs: untilStart + lengthMs, windowMs: lengthMs }
    : null
}
