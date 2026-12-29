import { afterEach, expect, it, vi } from 'vitest'
import { registerWasmSolver } from '@tacticus/solver-core/wasmLoader'
import {
  guildAvailability,
  inferHourlyAvailability
} from '@/app/lib/boss-assignments/season-planner/availability'

afterEach(() => registerWasmSolver(null))

it('counts repeated fall-back hours once per member and uses scalar windows on failure', () => {
  const times = Array<string>(80)
    .fill('2025-11-02T05:30:00Z')
    .concat('2025-11-02T06:30:00Z', 'bad')
  const events = new Map([
    ['a', times],
    ['b', times]
  ])
  const zone = 'America/New_York'
  const expected = inferHourlyAvailability({
    eventTimestamps: times,
    observedDays: 0,
    timeZone: zone
  })
  const run = vi.fn(() => new Uint32Array(48))
  run.mockReturnValueOnce(
    Uint32Array.from({ length: 48 }, (_, i) => Number(i % 24 === 1))
  )
  registerWasmSolver({
    solve_raid_assignments_json: () => '',
    hourly_activity: run
  })
  expect(guildAvailability(events, 0, zone)('b')).toEqual(expected)
  expect(run).toHaveBeenCalledTimes(1)
  const localHour = ((2025 * 13 + 11) * 32 + 2) * 24 + 1
  expect(run).toHaveBeenCalledWith(
    new Uint32Array(162).fill(localHour),
    Uint32Array.of(81, 162)
  )
  run.mockReturnValueOnce(Uint32Array.of(1))
  expect(guildAvailability(events, 0, zone)('a')).toEqual(expected)
  run.mockImplementationOnce(() => {
    throw Error('trap')
  })
  expect(guildAvailability(events, 0, zone)('a')).toEqual(expected)
  guildAvailability(new Map([['a', times]]), 0, zone)('a')
  guildAvailability(
    new Map([
      ['a', times.slice(0, 1)],
      ['b', times.slice(0, 1)]
    ]),
    0,
    zone
  )('a')
  expect(run).toHaveBeenCalledTimes(3)
})

it('isolates snapshot indices, skips invalid-only members and rejects impossible counts', () => {
  const times = Array<string>(128).fill('2025-01-01T23:00:00Z')
  const events = new Map([
    ['first', times],
    ['second', ['bad']]
  ])
  const run = vi.fn(() => new Uint32Array(48).fill(100))
  registerWasmSolver({
    solve_raid_assignments_json: () => '',
    hourly_activity: run
  })
  const before = guildAvailability(events, 4, 'UTC')
  expect(before('second').windows[23]?.daysWithActivity).toBe(0)
  expect(run).not.toHaveBeenCalled()
  const next = new Map([
    ['second', times],
    ['first', times]
  ])
  const after = guildAvailability(next, 4, 'UTC')
  expect(run).toHaveBeenCalledTimes(1)
  expect(after('second').windows[23]?.probability).toBe(0.25)
  expect(after('missing').windows[23]?.probability).toBe(0)
  expect(before('second').windows[23]?.probability).toBe(0)
})
