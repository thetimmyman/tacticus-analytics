import { describe, expect, it, vi } from 'vitest'
import { aggregateSeasonPerformance } from '@/app/lib/player-stats/aggregate-season-performance'
import { indexHistory } from '@/app/lib/player-stats/history-index'
import { adjustHistoricalSweeps } from '@/app/lib/player-stats/historical-sweeps'

const { probe, init } = vi.hoisted(() => ({
  probe: vi.fn(),
  init: vi.fn(async () => true)
}))
vi.mock('@tacticus/solver-core/wasmLoader', () => ({ plannerBatch: probe }))
vi.mock('@/app/lib/boss-assignments/init-node-solver', () => ({
  initNodeSolver: init
}))

const row = {
  Season: '1',
  Guild: 'A',
  Name: 'Target',
  rarity: 'Legendary',
  set: 1,
  remainingHp: 0,
  maxHp: 100,
  damageType: 'Battle'
}
const playerData = Array.from({ length: 32 }, (_, i) => ({
  ...row,
  damageDealt: i % 2 ? 10 : 20
}))
const input = {
  seasons: ['1'],
  guildCode: 'A',
  resolvedPlayerId: null,
  playerData,
  playerTokenData: playerData,
  transferHistory: [],
  guildPlayerScoresData: [],
  guildAvgRpcData: [
    {
      season: '1',
      boss_key: 'Target_Legendary_1',
      avg_damage: 20,
      battle_count: 1,
      total_damage: 20
    }
  ],
  clusterAvgData: [
    {
      Season: '1',
      boss_name: 'Target',
      rarity: 'Legendary',
      set: 1,
      cluster_avg: 10
    }
  ]
}

describe('historical sweep batch', () => {
  it('matches the scalar report with distinct gates and a real zero comparison', async () => {
    const batch = vi.fn(() => new Float64Array([480, 32, 320, 16]))
    probe.mockReturnValue(batch)
    const index = indexHistory(input)
    await adjustHistoricalSweeps(index.sweeps)
    expect(probe).toHaveBeenCalledWith('historical_sweeps')
    expect(batch).toHaveBeenCalledWith(
      new Float64Array([0, 0, 10, 20, 32]),
      Float64Array.from(playerData, (r) => r.damageDealt)
    )
    expect(index.sweeps[0]?.adjusted).toBeDefined()
    expect(aggregateSeasonPerformance(input, index)).toEqual(
      aggregateSeasonPerformance(input)
    )
    expect(indexHistory(input).sweeps[0]?.adjusted).toBeUndefined()
  })
  it.each([
    null,
    () => {
      throw new Error('trap')
    },
    () => new Float64Array(3),
    () => new Float64Array([480, 32, NaN, 16]),
    () => new Float64Array([480, 33, 320, 16]),
    () => new Float64Array([480, 32, 320, 0])
  ])('falls back for unavailable or invalid output %#', async (batch) => {
    probe.mockReturnValue(batch)
    const index = indexHistory(input)
    await adjustHistoricalSweeps(index.sweeps)
    expect(index.sweeps[0]?.adjusted).toBeUndefined()
    expect(aggregateSeasonPerformance(input, index)).toEqual(
      aggregateSeasonPerformance(input)
    )
  })
})

it('scores all historical candidates in one ordered batch without sweeps', async () => {
  const { prepareSeasonScores } =
    await import('@/app/lib/player-stats/historical-sweeps')
  const seasons = Array.from({ length: 64 }, (_, i) => String(i))
  const fixture = {
    ...input,
    seasons,
    playerData: seasons.map((Season) => ({
      ...row,
      Season,
      remainingHp: 5,
      damageDealt: 15
    })),
    clusterAvgData: seasons.map((Season) => ({
      ...input.clusterAvgData[0]!,
      Season
    }))
  }
  const index = indexHistory(fixture)
  const batch = vi.fn(() =>
    Float64Array.from(seasons.flatMap(() => [1, 50, 15, 1, 15, 1]))
  )
  probe.mockReturnValue(batch)
  await prepareSeasonScores(index)
  expect(batch).toHaveBeenCalledTimes(1)
  expect(index.samples.get('63')?.candidates.get('A')?.ranking).toEqual({
    hits: 1,
    score: 50
  })
  expect(aggregateSeasonPerformance(fixture, index)).toEqual(
    aggregateSeasonPerformance(fixture)
  )

  const corrupt = batch()
  corrupt[corrupt.length - 1] = 2
  probe.mockReturnValue(() => corrupt)
  const retry = indexHistory(fixture)
  await prepareSeasonScores(retry)
  expect(retry.samples.get('0')?.candidates.get('A')?.ranking).toBeUndefined()
  expect(
    retry.samples.get('0')?.all.values().next().value?.adjusted
  ).toBeUndefined()
})

it('batches split history without identifiers and discards invalid totals', () => {
  const data = Array.from({ length: 240 }, (_, i) => ({
    ...row,
    Guild: ['A', ' B ', ''][i % 3]!,
    damageDealt: i % 2 ? 10 : 20,
    remainingHp: i % 4 ? 1 : 0
  }))
  const fixture = { ...input, playerData: data }
  const run = vi.fn(() => new Float64Array([1]))
  const result = indexHistory(fixture, undefined, run)
  expect(run).toHaveBeenCalledTimes(1)
  expect(run).toHaveBeenCalledWith(
    Uint32Array.of(1, 1, 1),
    Float64Array.of(0, 10, 0, 1, 10, 20, 2, 10, 0),
    expect.any(Float64Array)
  )
  expect(result).toEqual(indexHistory(fixture))
})

it('applies sweep-only history and falls back on traps or corrupt late adjustments', () => {
  const fixture = {
    ...input,
    playerData: Array.from({ length: 192 }, () => ({ ...row, damageDealt: 20 }))
  }
  const scores = Float64Array.of(0, 0, 192, 100, 3840, 192, 3840, 192)
  const index = indexHistory(fixture, undefined, () => scores)
  expect(index.scored).toBe(true)
  expect(aggregateSeasonPerformance(fixture, index)).toEqual(
    aggregateSeasonPerformance(fixture)
  )
  scores[7] = 193
  for (const run of [
    () => scores,
    () => {
      throw new Error('trap')
    }
  ]) {
    expect(indexHistory(fixture, undefined, run)).toEqual(indexHistory(fixture))
  }
})
