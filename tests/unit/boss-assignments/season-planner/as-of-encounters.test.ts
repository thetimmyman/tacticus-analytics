import { afterEach, expect, it, vi } from 'vitest'
import {
  registerWasmSolver,
  type SolverWasmModule
} from '@tacticus/solver-core/wasmLoader'
import { initNodeSolver } from '@/app/lib/boss-assignments/init-node-solver'
import {
  selectAsOfEncounterRows,
  type EncounterTimes
} from '@/app/lib/boss-assignments/season-planner/as-of-encounters'

vi.mock('@/app/lib/boss-assignments/init-node-solver', () => ({
  initNodeSolver: vi.fn(async () => true)
}))

const at = Date.parse('2026-01-01T00:00:00Z')
const iso = (ms: number) => new Date(at + ms).toISOString()
const old = { startedOn: iso(-10), completedOn: null, timestamp: null }
const future = { ...old, completedOn: iso(1), timestamp: iso(-1) }
const missing = { ...future, completedOn: 'invalid' }
const latest = { ...old, startedOn: iso(-1), timestamp: iso(0) }
const olderStart = { ...old, completedOn: iso(0) }
const run = vi.fn<NonNullable<SolverWasmModule['as_of_encounters']>>()
const solver = {
  solve_raid_assignments_json: () => '{}',
  as_of_encounters: run
}

afterEach(() => {
  registerWasmSolver(null)
  run.mockReset()
  vi.mocked(initNodeSolver).mockClear()
})

it('packs each date once and keeps the first tied row and first invalid event', async () => {
  let reads = 0
  const first = [
    olderStart,
    latest,
    { ...latest },
    ...Array.from({ length: 253 }, () => ({
      ...old,
      get completedOn() {
        reads++
        return null
      }
    }))
  ]
  const second = [
    future,
    missing,
    { ...missing, completedOn: '', startedOn: iso(-1) }
  ]
  const groups: EncounterTimes[][] = [first, second]
  const original = await selectAsOfEncounterRows(groups, at)
  expect(original[0]).toBe(latest)
  expect(original[1]).toBe(missing)
  expect(reads).toBeGreaterThan(253)
  reads = 0
  registerWasmSolver(solver)
  run.mockReturnValueOnce(Uint32Array.of(2, 2))
  const selected = await selectAsOfEncounterRows(groups, at)
  expect(selected[0]).toBe(original[0])
  expect(selected[1]).toBe(original[1])
  expect(reads).toBe(253)
  expect(run).toHaveBeenCalledOnce()
  const [times, ends] = run.mock.calls[0]!
  expect(ends).toEqual(Uint32Array.of(256, 259))
  expect(times.slice(0, 8)).toEqual(
    Float64Array.of(at, at - 10, at, at - 1, at, at - 1, at - 10, at - 10)
  )
  expect(times.slice(-6)).toEqual(
    Float64Array.of(at + 1, -Infinity, -Infinity, at - 10, -Infinity, at - 1)
  )
})

it('keeps empty ranges and histories with only future completions independent', async () => {
  registerWasmSolver(solver)
  const rows = Array<EncounterTimes>(256).fill(future)
  expect(await selectAsOfEncounterRows([rows], at)).toEqual([null])
  expect(run).not.toHaveBeenCalled()
  run.mockReturnValueOnce(Uint32Array.of(0, 1))
  expect(await selectAsOfEncounterRows([[], [old, ...rows]], at)).toEqual([
    null,
    old
  ])
  run.mockReturnValueOnce(Uint32Array.of(0, 1))
  expect(await selectAsOfEncounterRows([rows, [latest]], at)).toEqual([
    null,
    latest
  ])
  expect(run).toHaveBeenCalledTimes(2)
})

it('replays both histories if loading fails, a call traps or either index is invalid', async () => {
  const first = [old, latest, ...Array<EncounterTimes>(254).fill(old)]
  const groups = [first, [old, future]]
  const read = () => selectAsOfEncounterRows(groups, at)
  const expected = [latest, old]
  registerWasmSolver(solver)
  vi.mocked(initNodeSolver).mockRejectedValueOnce(new Error('unavailable'))
  expect(await read()).toEqual(expected)
  expect(run).not.toHaveBeenCalled()
  run.mockImplementationOnce(() => {
    throw new Error('trap')
  })
  expect(await read()).toEqual(expected)
  for (const invalid of [
    new Uint32Array(),
    Uint32Array.of(1),
    Uint32Array.of(1, 0),
    Uint32Array.of(1, 2),
    Uint32Array.of(1, 3),
    Uint32Array.of(257, 1),
    Float64Array.of(1, 1) as unknown as Uint32Array
  ]) {
    run.mockReturnValueOnce(invalid)
    expect(await read()).toEqual(expected)
  }
})

it('skips solver initialization for small, oversized or invalid snapshots', async () => {
  registerWasmSolver(solver)
  const rows = Array<EncounterTimes>(1001).fill(old)
  expect(await selectAsOfEncounterRows([rows.slice(0, 255)], at)).toEqual([old])
  expect(await selectAsOfEncounterRows([rows], at)).toEqual([old])
  expect(await selectAsOfEncounterRows([rows.slice(0, 256)], NaN)).toEqual([
    null
  ])
  expect(initNodeSolver).not.toHaveBeenCalled()
})
