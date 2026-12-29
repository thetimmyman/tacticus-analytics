import { expect, it } from 'vitest'
import { aggregateByPlayer } from '@/app/lib/boss-assignments/performance-leaderboard-aggregate'

it('packs only eligible weights and preserves zero scores and empty players', async () => {
  const { weightedTargets } =
    await import('@/app/lib/guild-trends/weighted-targets')
  const data = {
    empty: {},
    alpha: Object.fromEntries(
      Array.from({ length: 128 }, (_, i) => [
        i,
        {
          tier: 'per_boss' as const,
          actualDamage: 0,
          expectedTokens: 5,
          playerId: ' a ',
          tokensSpent: 2,
          score: 0,
          expectedDamage: i % 2 ? 10 : null
        }
      ])
    )
  }
  let calls = 0
  const load = async () => {
    calls++
    return (lengths: Uint32Array, rows: Float64Array) => {
      expect([...lengths]).toEqual([0, 128])
      expect([...rows.slice(0, 4)]).toEqual([0, 0, 2, 0])
      return Float64Array.of(0, 0, 128, 0)
    }
  }
  expect(await weightedTargets({ empty: {} }, load)).toBeUndefined()
  expect(calls).toBe(0)
  expect(await weightedTargets(data, load)).toEqual(
    aggregateByPlayer(data).map(
      ({ playerId, playerKey, playerName, weightedScore }) => ({
        playerId,
        playerKey,
        playerName,
        weightedScore
      })
    )
  )
  expect(calls).toBe(1)
  expect(
    await weightedTargets(
      data,
      async () => () => Float64Array.of(0, 0, 128, NaN)
    )
  ).toBeUndefined()
})
