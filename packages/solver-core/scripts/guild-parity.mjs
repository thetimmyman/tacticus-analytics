import assert from 'node:assert/strict'
import {
  guildAvailability,
  inferHourlyAvailability
} from '../../../app/lib/boss-assignments/season-planner/availability.ts'
import { plannerBatch } from '../src/wasmLoader.ts'
import { guildSessions } from '../../../app/lib/boss-assignments/season-planner/guild-sessions.ts'

const day = 86_400_000

// Numeric loader fixture for both module formats. Check it and the real
// binary against the public planner's original Intl implementation below.
export function guild_sessions(masks, offsets, start, end) {
  const offsetAt = (at) => {
    for (let i = offsets.length - 2; i >= 0; i -= 2)
      if (offsets[i] <= at) return offsets[i + 1]
    throw Error('missing zone offset')
  }
  const midnight = (at) => Math.floor((at + offsetAt(at)) / day) * day
  const times = []
  const ends = []
  for (const mask of masks) {
    const member = []
    for (let date = midnight(start); date <= midnight(end); date += day) {
      for (let hour = 0; hour < 24; hour++) {
        if (!(mask & (1 << hour))) continue
        const local = date + hour * 3_600_000
        let guess = local
        for (let i = 0; i < 4; i++) guess = local - offsetAt(guess)
        if (guess >= start && guess < end) member.push(guess)
      }
    }
    times.push(...member.sort((a, b) => a - b))
    ends.push(times.length)
  }
  return Float64Array.from([...ends, ...times])
}

function compareGuildSessions() {
  const run = plannerBatch('guild_sessions')
  assert.ok(run)
  const ids = Array.from({ length: 30 }, (_, i) => 'member' + i)
  const availability = new Map(
    ids.map((id, i) => [
      id,
      {
        windows: Array.from({ length: 24 }, (_, hour) => ({
          hour,
          probability: i === 0 ? 0 : Number((hour - i + 24) % 24 < 3)
        }))
      }
    ])
  )
  const lookup = (id) => availability.get(id)
  for (const [timeZone, date] of [
    ['GMT', '2025-01-01T00:00:00Z'],
    ['America/New_York', '2025-03-05T06:00:00Z'],
    ['America/New_York', '2025-10-30T05:00:00.001Z'],
    ['Europe/Berlin', '2025-10-20T22:00:00Z'],
    ['Australia/Lord_Howe', '2025-10-02T12:30:00Z'],
    ['Asia/Kathmandu', '2024-02-27T18:15:00Z'],
    ['Pacific/Apia', '2011-12-25T10:00:00Z'],
    ['invalid', '2024-12-31T00:00:00Z']
  ]) {
    const window = {
      seasonStartAt: date,
      seasonEndAt: new Date(Date.parse(date) + 12 * day).toISOString(),
      timeZone,
      sessionsPerDay: 3
    }
    const collect = (batch) =>
      ids.map(guildSessions(ids, lookup, window, batch))
    const expected = collect(null)
    let raw
    const actual = collect((...args) => (raw = run(...args)))
    let size = 0
    const ends = expected.map((row) => (size += row.length))
    assert.deepEqual(
      raw,
      Float64Array.from([...ends, ...expected.flat()]),
      timeZone
    )
    assert.deepEqual(actual, expected, timeZone)
    if (process.argv.includes('--bench-guild-sessions')) {
      const median = (batch) => {
        const samples = []
        for (let i = 0; i < 24; i++) {
          const start = performance.now()
          collect(batch)
          if (i >= 3) samples.push(performance.now() - start)
        }
        return samples.sort((a, b) => a - b)[10].toFixed(3)
      }
      console.log(
        '30 members × 12 days × 3 hours, scalar and packed lookup (ms)',
        timeZone,
        median(null),
        median(run)
      )
    }
  }
}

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
  compareGuildSessions()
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
