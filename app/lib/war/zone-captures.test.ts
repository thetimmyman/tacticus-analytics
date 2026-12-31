import { afterEach, expect, it, vi } from 'vitest'
import {
  registerWasmSolver,
  type SolverWasmModule
} from '@tacticus/solver-core/wasmLoader'
import {
  crossCheckZoneEvents,
  type ChronologyRow,
  type ZoneEventRow
} from './zone-chronology'

afterEach(() => registerWasmSolver(null))

const capture = { war_id: 'a', zone_id: 'north', attempt_result: 'win' }
const event = { ...capture, event_type: 'zoneDestroyed' }
type CaptureBatch = NonNullable<SolverWasmModule['war_zone_captures']>

it('indexes both sides once at the 100,000 battle limit and preserves sparse ranking flags', () => {
  const examples: ChronologyRow[] = [
    { ...capture, attempt_result: null },
    { ...capture, zone_id: null },
    { ...capture, attempt_result: 'loss' },
    { ...capture, defender_units_json: [{}, { remainingHPAfter: 1 }] },
    { ...capture, defender_units_json: [{ remainingHPAfter: 0 }] },
    { ...capture, war_id: 'b', attacker_units_json: [{}] },
    {
      ...capture,
      zone_id: 'other',
      raw_loki_data: {
        log: { attacker: { units: [{ remainingHPAfter: 0 }] } }
      }
    },
    { ...capture, zone_id: 'untracked' }
  ]
  const rows = Array.from(
    { length: 100_000 },
    (_, i) => examples[i % examples.length]!
  )
  const events: ZoneEventRow[] = [
    { ...event, war_id: 'z' },
    event,
    { ...event, zone_id: null },
    { ...event, war_id: 'b' },
    event,
    { ...event, zone_id: 'other' },
    { ...event, event_type: 'markTarget' }
  ]
  const expectedFlags: boolean[] = []
  const expected = crossCheckZoneEvents(rows, events, expectedFlags)
  expect(expected).toEqual({
    checkedEvents: 5,
    matchedEvents: 3,
    skipped: false,
    eventPopulation: 7,
    incompleteWarIds: ['b', 'z']
  })
  const result = new Uint8Array(rows.length + 5)
  for (let i = 0; i < rows.length; i += examples.length)
    result.set([0, 0, 1, 1, 2, 1, 2, 2], i)
  result.set([0, 1, 0, 1, 1], rows.length)
  const batch = vi.fn<CaptureBatch>(() => result)
  registerWasmSolver({
    solve_raid_assignments_json: String,
    war_zone_captures: batch
  })
  const flags: boolean[] = []
  expect(crossCheckZoneEvents(rows, events, flags)).toEqual(expected)
  expect(flags).toStrictEqual(expectedFlags)
  expect(batch).toHaveBeenCalledTimes(1)
  const [battles, after, slots] = batch.mock.calls[0]!
  expect(slots).toEqual(Uint32Array.of(1, 2, 3, 2, 5))
  expect(after.length).toBe(62_500)
  expect(after.slice(0, 5)).toEqual(Uint8Array.of(0, 2, 1, 0, 1))
  expect(battles.slice(-3)).toEqual(Uint32Array.of(0, 3, 62_500))
  expect(battles.slice(0, 24)).toEqual(
    Uint32Array.from(
      [
        [0, 0, 0],
        [0, 0, 0],
        [0, 1, 0],
        [2, 2, 2],
        [2, 2, 3],
        [3, 3, 4],
        [5, 3, 5],
        [0, 3, 5]
      ].flat()
    )
  )
})

it('keeps the scalar check on small or ambiguous inputs and skips absent events', () => {
  const batch = vi.fn<CaptureBatch>(() => new Uint8Array())
  registerWasmSolver({
    solve_raid_assignments_json: String,
    war_zone_captures: batch
  })
  const rows = Array<ChronologyRow>(4096).fill(capture)
  const flags: boolean[] = []
  expect(crossCheckZoneEvents(rows.slice(1), [event]).matchedEvents).toBe(1)
  expect(
    crossCheckZoneEvents(rows, [{ ...event, zone_id: null }], flags).skipped
  ).toBe(true)
  expect(flags).toEqual([])
  rows[0] = { ...capture, zone_id: 'b:north' }
  expect(
    crossCheckZoneEvents(rows, [{ ...event, war_id: 'a:b' }]).matchedEvents
  ).toBe(1)
  expect(batch).not.toHaveBeenCalled()
})

it('recomputes the full check on traps or malformed evidence', () => {
  const rows = Array<ChronologyRow>(4096).fill(capture)
  rows[2] = { ...capture, attempt_result: 'loss' }
  const expected = crossCheckZoneEvents(rows, [event, event])
  const batch = vi.fn<CaptureBatch>(() => {
    throw new Error('trap')
  })
  registerWasmSolver({
    solve_raid_assignments_json: String,
    war_zone_captures: batch
  })
  const invalidStatus = new Uint8Array(rows.length + 2).fill(1)
  invalidStatus[rows.length - 1] = 3
  const inconsistent = new Uint8Array(rows.length + 2).fill(1)
  inconsistent[rows.length] = 0
  batch
    .mockReturnValueOnce(new Uint8Array())
    .mockReturnValueOnce(invalidStatus)
    .mockReturnValueOnce(inconsistent)
  for (let i = 0; i < 4; i++) {
    const flags: boolean[] = []
    expect(crossCheckZoneEvents(rows, [event, event], flags)).toEqual(expected)
    expect(flags.slice(0, 3)).toEqual([false, false, true])
  }
  expect(batch).toHaveBeenCalledTimes(4)
})
