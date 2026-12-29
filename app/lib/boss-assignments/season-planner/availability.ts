import { plannerBatch } from '../../../../packages/solver-core/src/wasmLoader.ts'
import {
  formatLocalDateKey,
  getZonedParts,
  normalizeTimeZone,
  type ZonedDateTimeParts
} from './time.ts'

export interface AvailabilityWindow {
  hour: number
  daysWithActivity: number
  probability: number
}

export interface HourlyAvailabilityResult {
  timeZone: string
  observedDays: number
  windows: AvailabilityWindow[]
}

const isValidHour = (value: number): value is number =>
  Number.isFinite(value) && value >= 0 && value <= 23

const toNonNegativeInt = (value: unknown, fallback: number): number => {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback
  return Math.max(0, Math.trunc(value))
}

const parseEventTime = (value: unknown): Date | null => {
  if (typeof value !== 'string' || !value.trim()) return null
  const date = new Date(value)
  return Number.isFinite(date.getTime()) ? date : null
}

export function inferHourlyAvailability(args: {
  eventTimestamps: string[]
  observedDays: number
  timeZone: string
}): HourlyAvailabilityResult {
  const timeZone = normalizeTimeZone(args.timeZone)
  const observedDays = toNonNegativeInt(args.observedDays, 0)

  const daySetsByHour: Array<Set<string>> = Array.from(
    { length: 24 },
    () => new Set()
  )

  for (const raw of args.eventTimestamps) {
    const date = parseEventTime(raw)
    if (!date) continue

    const parts: ZonedDateTimeParts = getZonedParts(date, timeZone)
    if (!isValidHour(parts.hour)) continue

    const dayKey = formatLocalDateKey({
      year: parts.year,
      month: parts.month,
      day: parts.day
    })
    const daySet = daySetsByHour[parts.hour]
    if (!daySet) continue
    daySet.add(dayKey)
  }

  const windows: AvailabilityWindow[] = daySetsByHour.map((daySet, hour) => {
    const daysWithActivity = daySet.size
    const probability = observedDays > 0 ? daysWithActivity / observedDays : 0
    return { hour, daysWithActivity, probability }
  })

  return { timeZone, observedDays, windows }
}

// One index per season snapshot. Preserve Intl's local calendar (including
// repeated DST hours). UTC can skip formatToParts for common-era dates.
export function guildAvailability(
  events: ReadonlyMap<string, string[]>,
  days: number,
  zone: string
) {
  const timeZone = normalizeTimeZone(zone)
  const observedDays = toNonNegativeInt(days, 0)
  const fallback = (id: string) =>
    inferHourlyAvailability({
      timeZone,
      observedDays,
      eventTimestamps: events.get(id) ?? []
    })
  const run = plannerBatch('hourly_activity')
  if (!run || events.size < 2 || events.size > 4096) return fallback
  let size = 0
  for (const times of events.values()) size += times.length
  if (size < 128 || size > 262144) return fallback
  try {
    const index = new Map<string, number>()
    const hours = new Uint32Array(size)
    const ends = new Uint32Array(events.size)
    let cursor = 0
    let active = 0
    for (const [id, times] of events) {
      const start = cursor
      for (const raw of times) {
        const date = parseEventTime(raw)
        if (!date) continue
        const { year, month, day, hour } =
          timeZone === 'UTC' && date.getUTCFullYear() > 0
            ? {
                year: date.getUTCFullYear(),
                month: date.getUTCMonth() + 1,
                day: date.getUTCDate(),
                hour: date.getUTCHours()
              }
            : getZonedParts(date, timeZone)
        if (!isValidHour(hour)) continue
        hours[cursor++] = ((year * 13 + month) * 32 + day) * 24 + hour
      }
      if (cursor > start) active++
      ends[index.size] = cursor
      index.set(id, index.size)
    }
    if (active < 2 || cursor < 128) return fallback
    const counts = run(hours.subarray(0, cursor), ends)
    if (!(counts instanceof Uint32Array) || counts.length !== events.size * 24)
      return fallback
    for (let i = 0; i < ends.length; i++) {
      const length = ends[i]! - (ends[i - 1] ?? 0)
      let total = 0
      for (let h = 0; h < 24; h++) total += counts[i * 24 + h]!
      if (total > length || (length > 0 && !total)) return fallback
    }
    return (id: string): HourlyAvailabilityResult => {
      const row = index.get(id)
      if (row === undefined) return fallback(id)
      const windows = Array.from({ length: 24 }, (_, hour) => {
        const daysWithActivity = counts[row * 24 + hour]!
        return {
          hour,
          daysWithActivity,
          probability: observedDays > 0 ? daysWithActivity / observedDays : 0
        }
      })
      return { timeZone, observedDays, windows }
    }
  } catch {
    return fallback
  }
}
