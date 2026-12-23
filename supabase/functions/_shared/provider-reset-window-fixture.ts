const HALF_DAY_MS = 43_200_000
const MINUTE_MS = 60_000

const utc = (time: number) => new Date(time).toISOString().slice(11, 16)

/**
 * For tests that send through the real guard on the real clock: a one-minute
 * window half a day away, so no result depends on the time of day.
 */
export function distantResetWindow(): string {
  const start = Date.now() + HALF_DAY_MS
  return `${utc(start)}-${utc(start + MINUTE_MS)}`
}

/** The opposite: a window that is open now, with minutes to spare either side. */
export function openResetWindow(): string {
  const now = Date.now()
  return `${utc(now - 5 * MINUTE_MS)}-${utc(now + 5 * MINUTE_MS)}`
}
