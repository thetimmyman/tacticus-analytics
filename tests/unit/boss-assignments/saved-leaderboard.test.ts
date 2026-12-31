import { expect, it, vi } from 'vitest'
import { savedLeaderboard } from '@/app/lib/boss-assignments/saved-leaderboard'
import { aggregateByPlayer } from '@/app/lib/boss-assignments/performance-leaderboard-aggregate'
import type {
  TokenPerformanceData,
  TokenPerformanceEntry
} from '@/app/lib/boss-assignments/token-performance-types'

const roster = new Map(
  Array.from({ length: 26 }, (_, i) => ['member-' + i, 'Twin'] as const)
)

function bosses(playerId: string, n = 20) {
  return Object.fromEntries(
    Array.from({ length: n }, (_, i) => {
      const entry: TokenPerformanceEntry = {
        playerId,
        displayName: 'Former',
        tokensSpent: 1,
        expectedTokens: 4,
        expectedDamage: 10,
        actualDamage: 5,
        tier: 'per_boss',
        score: 0.5
      }
      switch (i % 5) {
        case 0:
          Object.assign(entry, {
            tier: 'insufficient',
            score: null,
            expectedTokens: null
          })
          break
        case 1:
          Object.assign(entry, {
            tier: 'officer_target',
            tokensSpent: 3,
            score: 1.5
          })
          break
        case 2:
          Object.assign(entry, { tier: 'rarity_set_guild', expectedDamage: 0 })
          break
        case 3:
          entry.tokensSpent = 0
      }
      return ['Stage' + i, entry] as const
    })
  )
}

const data: TokenPerformanceData = Object.fromEntries(
  Array.from(roster.keys(), (id) => [id, bosses(id)])
)
const expected = aggregateByPlayer(data).map((row) => ({
  ...row,
  playerName: 'Twin'
}))
const packed = () =>
  Float64Array.from(
    Array(26).fill([16, 8, 24, 32, 1.25, 4, 4, 2, 4, 3, 4, 1, 4]).flat()
  )

it('scores the current roster once and retains tier order and duplicate labels', () => {
  const run = vi.fn((_lengths: Uint32Array, _input: Float64Array) => packed())
  const input = {
    ...data,
    former: bosses('former'),
    mixed: bosses('someone-else')
  }
  const current = new Map([...roster, ['mixed', 'Twin'] as const])
  const actual = savedLeaderboard(input, current, run)
  expect(actual).toEqual(expected)
  expect(Object.keys(actual[0]!.tierCounts)).toEqual([
    'insufficient',
    'officer_target',
    'rarity_set_guild',
    'per_boss'
  ])
  expect(run).toHaveBeenCalledTimes(1)
  expect(run).toHaveBeenCalledWith(
    new Uint32Array(26).fill(20),
    expect.any(Float64Array)
  )
  expect(run.mock.calls[0]![1].slice(0, 20)).toEqual(
    Float64Array.from(
      [
        [1, 4, NaN, 0],
        [3, 2, 1.5, 4],
        [1, 3, NaN, 4],
        [0, 1, NaN, 4],
        [1, 1, 0.5, 4]
      ].flat()
    )
  )
})

it('uses the original reduction for a small roster or an absent binding', () => {
  const run = vi.fn(packed)
  const first = new Map([['member-0', 'Twin']])
  expect(savedLeaderboard(data, first, run)).toEqual(expected.slice(0, 1))
  expect(run).not.toHaveBeenCalled()
  expect(savedLeaderboard(data, roster, null)).toEqual(expected)
})

it('keeps zero scores distinct from missing denominators and rejects partial replies', () => {
  const unscored = bosses('member-0')
  for (const entry of Object.values(unscored)) entry.score = null
  const zero = bosses('member-1')
  for (const entry of Object.values(zero)) entry.score = 0
  const input = { ...data, 'member-0': unscored, 'member-1': zero }
  const reply = packed()
  reply[1] = reply[3] = reply[4] = reply[17] = 0
  const rows = savedLeaderboard(input, roster, () => reply)
  expect(rows).toEqual(savedLeaderboard(input, roster, null))
  expect(rows[0]?.weightedScore).toBeNull()
  expect(rows[1]?.weightedScore).toBe(0)
  function corrupt(offset: number, value: number) {
    const copy = reply.slice()
    copy[copy.length + offset] = value
    return copy
  }
  for (const failed of [
    () => {
      throw new Error('trap')
    },
    () => reply.slice(1),
    () => new Float64Array(reply.length),
    () => corrupt(-1, 0),
    () => corrupt(-2, 4),
    () => corrupt(-9, Infinity),
    () => corrupt(-12, 17)
  ]) {
    expect(savedLeaderboard(data, roster, failed)).toEqual(expected)
  }
})
