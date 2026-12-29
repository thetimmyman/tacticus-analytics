import { expect, it, vi } from 'vitest'
import {
  targetTokenHistory,
  type SeedDamageRow
} from '@/app/lib/boss-assignments/target-token-history'

const hit: SeedDamageRow = {
  Name: 'Alpha',
  set: 0,
  rarity: 'Legendary',
  encounterId: 0,
  Season: null,
  damageDealt: 25,
  remainingHp: null,
  maxHp: 100
}
const prime = { ...hit, Name: 'Scout', Season: '09', encounterId: 1 }

it('indexes each historical prime slot once and looks up exact, lower and equal-weight cohort estimates', () => {
  const rows = [
    { ...hit, remainingHp: 0 },
    { ...hit, damageDealt: 100, remainingHp: 0 },
    { ...hit, Name: 'Beta', remainingHp: -1 },
    { ...hit, Name: 'Beta', remainingHp: null },
    { ...hit, Name: 'Unknown' },
    ...Array.from({ length: 1019 }, () => prime)
  ]
  const resolve = vi.fn(() => 'Alpha')
  const hp = (name: string, _level: string, eid: number) =>
    name === 'Unknown' ? 0 : eid ? 150 : 500
  const estimates = (lookup: ReturnType<typeof targetTokenHistory>) => [
    lookup('Alpha', 'Legendary', 1, 0, 500),
    lookup('Alpha', 'Legendary', 3, 0, 1001),
    lookup('Unknown', 'Legendary', 2, 0, 300),
    lookup('Other', 'Legendary', 1, 0, 200),
    lookup('Other', 'Legendary', 1, 1, 200),
    lookup('Alpha', 'Mythic', 1, 0, 500),
    lookup('Alpha', 'Legendary', 1, 2, 200)
  ]
  const expected = estimates(targetTokenHistory(rows, resolve, hp))
  expect(expected).toEqual([
    { tokens: 5, fromSet: 1 },
    { tokens: 11, fromSet: 1 },
    { tokens: 12, fromSet: 1 },
    { tokens: 13, fromSet: null },
    { tokens: 6, fromSet: null },
    null,
    null
  ])
  resolve.mockClear()
  const run = vi.fn((_hits: Float64Array, _slots: Float64Array) => {
    const output = new Float64Array(1 + 4 + 30)
    output.set([1023, 100, 25, 25, 25, 12.5, 6])
    return output
  })
  expect(estimates(targetTokenHistory(rows, resolve, hp, run))).toEqual(
    expected
  )
  expect(run).toHaveBeenCalledOnce()
  expect(resolve).toHaveBeenCalledExactlyOnceWith(9, 'Legendary', 1, 1)
  const [hits, slots] = run.mock.calls[0]!
  expect(slots).toEqual(Float64Array.of(0, 500, 0, 500, 0, 0, 1, 150))
  expect(hits.length).toBe(1023 * 2)
  expect(hits.slice(0, 10)).toEqual(
    Float64Array.of(0, 100, 1, 25, 1, 25, 2, 25, 3, 25)
  )
})

it('pools matching rotations across seasons, caches misses and prefers the closest lower set', () => {
  const side = { ...prime, rarity: 'Mythic', set: 3, encounterId: 2 }
  const rows = [
    { ...side, Season: 'bad' },
    { ...side, Name: null },
    { ...side, Season: '10', remainingHp: 0 },
    { ...side, Season: '11' },
    { ...side, Season: '11' },
    { ...side, Season: '10', damageDealt: 75 },
    { ...side, Season: '09', Name: 'Other' },
    { ...side, set: 1 },
    { ...side, set: 4, Season: '12' }
  ]
  const resolve = vi.fn((season: number) => {
    if (season === 11) return null
    return season === 12 ? 'Beta' : 'Alpha'
  })
  const hp = vi.fn(() => 250)
  const check = (lookup: ReturnType<typeof targetTokenHistory>) => [
    lookup('Alpha', 'Mythic', 5, 2, 1000),
    lookup('Other', 'Mythic', 5, 2, 1000),
    lookup('Alpha', 'Mythic', 4, 1, 1000),
    lookup('Alpha', 'Legendary', 5, 2, 1000)
  ]
  const expected = check(targetTokenHistory(rows, resolve, hp))
  expect(expected).toEqual([
    { tokens: 20, fromSet: 4 },
    { tokens: 10, fromSet: null },
    null,
    null
  ])
  resolve.mockClear()
  hp.mockClear()
  const run = vi.fn((_hits: Float64Array, _slots: Float64Array) => {
    const output = new Float64Array(1 + 3 + 30)
    output.set([4, 50, 25, 25])
    output[4 + 26] = 5
    output[4 + 20] = 10
    output[4 + 29] = 10
    return output
  })
  expect(check(targetTokenHistory(rows, resolve, hp, run))).toEqual(expected)
  expect(resolve).toHaveBeenCalledTimes(5)
  expect(hp).toHaveBeenCalledTimes(3)
  expect(run).toHaveBeenCalledExactlyOnceWith(
    Float64Array.of(0, 75, 0, 25, 1, 25, 2, 25),
    Float64Array.of(26, 250, 20, 250, 29, 250)
  )
})

it('rebuilds the entire history after traps, incomplete batches or invalid cohorts', () => {
  const resolve = () => null
  const hp = () => 500
  const run = vi.fn(() => new Float64Array(0))
  const read = () => {
    const estimate = targetTokenHistory([hit], resolve, hp, run)
    expect(estimate('Alpha', 'Legendary', 1, 0, 500)).toEqual({
      tokens: 20,
      fromSet: 1
    })
    expect(estimate('Other', 'Legendary', 1, 0, 500)).toEqual({
      tokens: 20,
      fromSet: null
    })
  }
  run.mockImplementationOnce(() => {
    throw new Error('trap')
  })
  read()
  read()
  for (const [index, value] of [
    [0, 2],
    [1, NaN],
    [1, 0],
    [2, Infinity],
    [2, 0],
    [3, 1]
  ] as const) {
    const output = new Float64Array(32)
    output.set([1, 50, 10])
    output[index] = value
    run.mockReturnValueOnce(output)
    read()
  }
  expect(run).toHaveBeenCalledTimes(8)
})

it('keeps unsupported keys and damage in the original calculation', () => {
  const run = vi.fn(() => new Float64Array())
  const hp = () => 500
  for (const row of [
    { ...hit, Name: 'Alpha__B' },
    { ...hit, damageDealt: null },
    { ...hit, damageDealt: Infinity },
    { ...hit, set: 5 }
  ]) {
    const lookup = targetTokenHistory([row], () => null, hp, run)
    const reference = targetTokenHistory([row], () => null, hp)
    const slot = [row.Name!, 'Legendary', row.set! + 1, 0, 500] as const
    expect(lookup(...slot)).toEqual(reference(...slot))
    expect(lookup('Other', 'Legendary', 1, 0, 500)).toBeNull()
  }
  expect(run).not.toHaveBeenCalled()
})
