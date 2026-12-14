type Bucket = { hour_of_day: number; battle_count: number }
const rarity = ['Mythic', 'Legendary', 'Epic', 'Rare', 'Uncommon', 'Common']
const pad = (n: number) => String(n).padStart(2, '0')
const minuteOfDay = (n: number) => ((n % 1440) + 1440) % 1440

export const defaultRarities = (byCount: string[]) => byCount.slice(0, 2)
export function activityOptions(names: string[]) {
  const rank = (name: string) =>
    rarity.includes(name) ? rarity.indexOf(name) : rarity.length
  return [...names].sort((a, b) => rank(a) - rank(b))
}

// The report has UTC hour buckets only. Rotate the labels by today's offset,
// retaining partial hours instead of rounding the bucket onto a clock hour.
export function offsetMinutes(zone: string, date = new Date()) {
  try {
    const label = new Intl.DateTimeFormat('en-US', {
      timeZone: zone,
      timeZoneName: 'longOffset'
    })
      .formatToParts(date)
      .find((p) => p.type === 'timeZoneName')?.value
    const parts = /^GMT([+-])(\d\d):(\d\d)$/.exec(label ?? '')
    return parts
      ? (parts[1] === '-' ? -1 : 1) * (Number(parts[2]) * 60 + Number(parts[3]))
      : 0
  } catch {
    return 0
  }
}
export function zoneLabel(offset: number) {
  if (!offset) return 'UTC'
  return 'UTC' + (offset < 0 ? '−' : '+') + clockTime(Math.abs(offset))
}
export function clockTime(value: number) {
  const minute = minuteOfDay(value)
  return pad(Math.floor(minute / 60)) + ':' + pad(minute % 60)
}
export const hourLabel = (start: number) =>
  clockTime(start) + '–' + clockTime(start + 60)

export function buildHours(data: Bucket[], offset: number) {
  const counts = Array<number>(24).fill(0)
  let total = 0
  for (const { hour_of_day: hour, battle_count: count } of data) {
    if (
      !Number.isInteger(hour) ||
      hour < 0 ||
      hour >= 24 ||
      !Number.isSafeInteger(count) ||
      count < 0
    )
      throw new Error('Invalid activity data')
    counts[hour] = (counts[hour] ?? 0) + count
    total += count
  }
  const hours = counts
    .map((count, utc) => ({
      utc,
      start: minuteOfDay(utc * 60 + offset),
      count,
      percent: total ? Math.round((1000 * count) / total) / 10 : 0
    }))
    .sort((a, b) => a.start - b.start)
  const max = Math.max(...counts)
  const peak = hours.findIndex((h) => h.count === max)
  return {
    hours,
    total,
    max,
    peak,
    peakCount: max ? counts.filter((c) => c === max).length : 0
  }
}
