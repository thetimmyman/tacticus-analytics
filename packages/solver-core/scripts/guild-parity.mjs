import assert from 'node:assert/strict'
import {
  guildAvailability,
  inferHourlyAvailability
} from '../../../app/lib/boss-assignments/season-planner/availability.ts'
import { plannerBatch } from '../src/wasmLoader.ts'

export function hourly_activity(hours, ends) {
  if (ends.some((end, i) => end < (ends[i - 1] ?? 0))) return new Uint32Array()
  let start = 0
  const counts = new Uint32Array(24 * ends.length)
  ends.forEach((end, i) => {
    for (const hour of new Set(hours.slice(start, end)))
      counts[i * 24 + (hour % 24)]++
    start = end
  })
  return counts
}

export function compareGuildAnalysis() {
  const activity = plannerBatch('hourly_activity')
  assert.ok(activity)
  const hours = Uint32Array.of(23, 47, 23, 23, 24)
  const ends = Uint32Array.of(3, 3, 5)
  assert.deepEqual(activity(hours, ends), hourly_activity(hours, ends))
  assert.equal(activity(hours, Uint32Array.of(3, 1, 5)).length, 0)
  const events = new Map(
    Array.from({ length: 30 }, (_, i) => [
      'member' + i,
      Array.from({ length: 96 }, (_, j) =>
        new Date(Date.UTC(2025, 10, 1, j + i, j % 60)).toISOString()
      ).concat('bad')
    ])
  )
  for (const zone of ['GMT', 'America/New_York', 'Asia/Kathmandu', 'invalid']) {
    const get = guildAvailability(events, 3.9, zone)
    for (const [id, eventTimestamps] of events)
      assert.deepEqual(
        get(id),
        inferHourlyAvailability({
          eventTimestamps,
          timeZone: zone,
          observedDays: 3.9
        })
      )
  }
}
