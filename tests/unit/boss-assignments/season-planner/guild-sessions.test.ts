import { expect, it, vi } from 'vitest'
import { guildSessions } from '@/app/lib/boss-assignments/season-planner/guild-sessions'
import { sessionOffsets } from '@/app/lib/boss-assignments/season-planner/time'

const day = 86_400_000
const start = Date.UTC(2025, 0, 1, 18)
const end = start + 8 * day
const window = {
  seasonStartAt: new Date(start).toISOString(),
  seasonEndAt: new Date(end).toISOString(),
  timeZone: 'GMT',
  sessionsPerDay: 1
}
const ids = Array.from({ length: 16 }, (_, i) => 'member-' + i)
const empty = () => ({ windows: [], timeZone: 'UTC', observedDays: 1 })
const times = Array.from({ length: 8 }, (_, d) => start + d * day)
const output = Float64Array.from([
  ...ids.map((_, i) => (i + 1) * times.length),
  ...ids.flatMap(() => times)
])

it('packs 128 slots once, clips the end and skips smaller or invalid windows', () => {
  const run = vi.fn(() => output)
  const schedule = (seasonEndAt: string) =>
    guildSessions(ids, empty, { ...window, seasonEndAt }, run)
  expect(schedule('invalid')('member-1')).toEqual([])
  expect(schedule(new Date(end - 1).toISOString())('member-1')).toEqual(times)
  expect(run).not.toHaveBeenCalled()
  const get = schedule(window.seasonEndAt)
  expect(get('member-15')).toEqual(times)
  expect(get('member-0')).toEqual(times)
  expect(run).toHaveBeenCalledExactlyOnceWith(
    new Uint32Array(16).fill(1 << 18),
    Float64Array.of(start - 3 * day, 0),
    start,
    end
  )
})

it('discards the whole index on invalid ends, unsorted times, clipping or traps', () => {
  const run = vi.fn(() => output)
  for (const [position, value] of [
    [1, 7],
    [1, 12.5],
    [output.length - 1, end],
    [output.length - 1, NaN],
    [output.length - 1, start],
    [ids.length - 1, output.length]
  ] as const) {
    const broken = output.slice()
    broken[position] = value
    // Corrupt a later member and mark the first row to detect partial reuse.
    broken[ids.length] = start + 1
    run.mockReturnValueOnce(broken)
    expect(guildSessions(ids, empty, window, run)('member-0')).toEqual(times)
  }
  run.mockImplementationOnce(() => {
    throw Error('trap')
  })
  expect(guildSessions(ids, empty, window, run)('member-0')).toEqual(times)
})

it('includes offset changes on both sides of a short window and isolates zones', () => {
  const change = Date.parse('2025-03-09T07:00:00Z')
  const hour = 3_600_000
  for (const at of [change - day, change + day]) {
    expect(sessionOffsets(at, at + hour, 'America/New_York')).toEqual(
      Float64Array.of(at - 3 * day, -5 * hour, change, -4 * hour)
    )
    expect(sessionOffsets(at, at + hour, 'Asia/Kathmandu')).toEqual(
      Float64Array.of(at - 3 * day, 5.75 * hour)
    )
  }
})
