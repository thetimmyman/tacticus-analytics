import { afterEach, expect, it, vi } from 'vitest'
import { registerWasmSolver } from '@tacticus/solver-core/wasmLoader'
import { summarizeSeasonalBattles } from '@/app/(dashboard)/boss-playbooks/seasonal-hub-utils/battle-metrics'
import { initNodeSolver } from '@/app/lib/boss-assignments/init-node-solver'

vi.mock('@/app/lib/boss-assignments/init-node-solver', () => ({
  initNodeSolver: vi.fn(async () => true)
}))

const main = {
  Season: '12',
  rarity: 'Mythic',
  set: 0,
  encounterId: 0,
  damageDealt: 10.5,
  loopIndex: 3
}
const prime = {
  ...main,
  rarity: 'Legendary',
  set: '2nd',
  encounterId: '1',
  damageDealt: '20.25 damage',
  loopIndex: 'invalid'
}
const rows = [
  main,
  { ...main, damageDealt: -1 },
  prime,
  { ...main, damageDealt: 0, loopIndex: '-1' },
  ...Array<typeof prime>(509).fill(prime)
]
const run = vi.fn<(hits: Float64Array) => Float64Array>()
const solver = {
  solve_raid_assignments_json: () => '{}',
  seasonal_battle_metrics: run
}

afterEach(() => {
  registerWasmSolver(null)
  run.mockReset()
  vi.mocked(initNodeSolver).mockClear()
})

it('batches all eligible hits once and resolves slots from the first packed row', async () => {
  const fallback = await summarizeSeasonalBattles(rows)
  expect(fallback).toEqual({
    12: {
      Mythic__0__0: {
        averageDamage: 5.25,
        totalDamage: 10.5,
        sampleCount: 2,
        totalTokens: 2,
        tokensByLoop: [
          { loopIndex: -1, tokens: 1 },
          { loopIndex: 3, tokens: 1 }
        ]
      },
      Legendary__2__1: {
        averageDamage: 20.25,
        totalDamage: 10327.5,
        sampleCount: 510,
        totalTokens: 510,
        tokensByLoop: [{ loopIndex: 0, tokens: 510 }]
      }
    }
  })
  run.mockReturnValueOnce(
    Float64Array.of(0, 10.5, 2, 2, -1, 1, 3, 1, 1, 10327.5, 510, 1, 0, 510)
  )
  registerWasmSolver(solver)
  expect(await summarizeSeasonalBattles(rows)).toEqual(fallback)
  expect(run).toHaveBeenCalledOnce()
  const [hits] = run.mock.calls[0]!
  expect(hits).toHaveLength(512 * 6)
  expect(hits.slice(0, 18)).toEqual(
    Float64Array.from(
      [
        [12, 1, 0, 0, 10.5, 3],
        [12, 0, 2, 1, 20.25, 0],
        [12, 1, 0, 0, 0, -1]
      ].flat()
    )
  )
})

it('keeps seasons, sets and encounter indices distinct across a full rotation', async () => {
  let reads = 0
  const history = Array.from({ length: 960 }, (_, i) => ({
    get Season() {
      reads++
      return i % 60 < 30 ? 4 : 3
    },
    rarity: i % 30 < 15 ? 'Legendary' : 'Mythic',
    set: Math.floor(i / 3) % 5,
    encounterId: i % 3,
    damageDealt: i % 60,
    loopIndex: 3 - (Math.floor(i / 60) % 4)
  }))
  const expected = await summarizeSeasonalBattles(history)
  reads = 0
  registerWasmSolver(solver)
  run.mockReturnValueOnce(
    Float64Array.from(
      Array.from({ length: 60 }, (_, i) => [
        i,
        i * 16,
        16,
        4,
        0,
        4,
        1,
        4,
        2,
        4,
        3,
        4
      ]).flat()
    )
  )
  const metrics = await summarizeSeasonalBattles(history)
  expect(run).toHaveBeenCalledOnce()
  expect(reads).toBe(history.length)
  expect(run.mock.calls[0]![0].slice(-6)).toEqual(
    Float64Array.of(3, 1, 4, 2, 59, 0)
  )
  expect(metrics).toEqual(expected)
  expect(metrics[3]?.Mythic__4__2?.totalDamage).toBe(944)
  expect(metrics[4]?.Mythic__4__2?.totalDamage).toBe(464)
})

it('skips small, oversized and mostly invalid histories', async () => {
  registerWasmSolver(solver)
  const small = Array<typeof main>(255).fill(main)
  const expected = await summarizeSeasonalBattles(small)
  await summarizeSeasonalBattles(Array<typeof main>(10_001).fill(main))
  expect(initNodeSolver).not.toHaveBeenCalled()
  expect(
    await summarizeSeasonalBattles([
      ...small,
      { ...main, Season: 'unknown' },
      { ...main, encounterId: 3 },
      { ...main, set: NaN },
      { ...main, rarity: 'Rare' },
      { ...main, damageDealt: Infinity }
    ])
  ).toEqual(expected)
  expect(run).not.toHaveBeenCalled()
})

it('discards the entire result on loader failures, traps and malformed groups', async () => {
  const expected = await summarizeSeasonalBattles(rows)
  registerWasmSolver(solver)
  vi.mocked(initNodeSolver).mockRejectedValueOnce(new Error('unavailable'))
  expect(await summarizeSeasonalBattles(rows)).toEqual(expected)
  run.mockImplementationOnce(() => {
    throw new Error('trap')
  })
  expect(await summarizeSeasonalBattles(rows)).toEqual(expected)
  const malformed = [
    [],
    [0, 1],
    [0, 10.5, 2, 1, 3, 2],
    [512, 20, 512, 1, 3, 512],
    [0, Infinity, 512, 1, 3, 512],
    [0, 0, 512, 1, 3, 512],
    [0, 20, 512, 1, 3, 511],
    [0, 20, 512, 1, 0, 512],
    [0, 20, 512, 2, 3, 256, 1, 256],
    [0, 20, 512, 2, 3, 256, 3, 256],
    [0, 20, 512, 2, 3, 256, 4],
    [0, 20, 2, 1, 3, 2, 2, 20, 510, 1, -1, 510]
  ]
  for (const result of malformed) {
    run.mockReturnValueOnce(Float64Array.from(result))
    expect(await summarizeSeasonalBattles(rows)).toEqual(expected)
  }
  expect(run).toHaveBeenCalledTimes(1 + malformed.length)
})
