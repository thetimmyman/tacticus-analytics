import { afterEach, expect, it, vi } from 'vitest'
import { registerWasmSolver } from '@tacticus/solver-core/wasmLoader'
import { prepareTokenReplay } from '@/app/lib/boss-assignments/season-planner/token-replay'
import * as tokens from '@/app/lib/calculations/token-calculation'

const hit = (userId: string, ms: number, damageType = 'Battle') => ({
  userId,
  displayName: null,
  startedOn: new Date(ms).toISOString(),
  damageType
})
const rows = [
  hit('a', 1999),
  hit('a', 0),
  hit('a', 0),
  hit('b', 43210999),
  hit('b', 123, 'Bomb')
]
const run = () => {
  const state = prepareTokenReplay(rows, new Date(10000), new Date(43211123))
  return ['empty', 'a', 'b'].map(state)
}
const legacy = { solve_raid_assignments_json: () => '' }
afterEach(() => {
  vi.restoreAllMocks()
  registerWasmSolver(null)
})

it('retains milliseconds, ignores bombs and accepts one complete numeric result', () => {
  const expected = run()
  const fallback = vi.spyOn(tokens, 'getTokenAvailability')
  const replay = vi.fn(() => Float64Array.of(3, 0, 1, 43189, 2, 43199))
  registerWasmSolver({ ...legacy, replay_tokens: replay })
  expect(run()).toEqual(expected)
  expect(replay).toHaveBeenCalledWith(
    Uint32Array.of(0, 0, 3, 4),
    Float64Array.of(1, 0, 0, 43210),
    10,
    43211
  )
  expect(fallback).not.toHaveBeenCalled()
})

it('uses the full interval for an unreported first tick even with an empty bank history', () => {
  registerWasmSolver({
    ...legacy,
    replay_tokens: () => Float64Array.of(2, 0, 1, 0)
  })
  const lookup = prepareTokenReplay([hit('a', 0)], new Date(0), new Date(999))
  expect(lookup('a')).toEqual({ available: 1, nextRegenAt: 43200999 })
  expect(lookup('empty')).toEqual({ available: 2, nextRegenAt: 43200999 })
})

it('falls back for older modules, traps and malformed tails without consuming a valid prefix', () => {
  const expected = run()
  registerWasmSolver(legacy)
  expect(run()).toEqual(expected)
  for (const tail of [
    [],
    [NaN, 0],
    [4, 0],
    [1.5, 0],
    [1, -1],
    [1, 43200],
    [1, 0.5],
    [3, 1]
  ]) {
    registerWasmSolver({
      ...legacy,
      replay_tokens: () => Float64Array.of(3, 0, 0, 1, ...tail)
    })
    expect(run()).toEqual(expected)
  }
  registerWasmSolver({
    ...legacy,
    replay_tokens: () => {
      throw new WebAssembly.RuntimeError()
    }
  })
  expect(run()).toEqual(expected)
})

it('leaves malformed timestamps to the existing calculator', () => {
  const replay = vi.fn(() => new Float64Array())
  registerWasmSolver({ ...legacy, replay_tokens: replay })
  const lookup = prepareTokenReplay(
    [{ ...hit('a', 0), startedOn: 'invalid' }],
    undefined,
    new Date(0)
  )
  expect(lookup('a').available).toBeNaN()
  expect(replay).not.toHaveBeenCalled()
})
