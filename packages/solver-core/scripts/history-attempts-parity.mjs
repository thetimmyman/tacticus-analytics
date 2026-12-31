import { scoreTargets } from '../../../app/lib/player-stats/history-scores.ts'
import assert from 'node:assert/strict'
import {
  indexHistory,
  groupBattles
} from '../../../app/lib/player-stats/history-index.ts'
import { aggregateSeasonPerformance } from '../../../app/lib/player-stats/aggregate-season-performance.ts'

export function compareAttempts(run, previous) {
  assert.equal(typeof run, 'function')
  for (const size of [64, 191, 192, 240, 2048, 8192]) {
    const seasons = Array.from({ length: 10 }, (_, i) => String(i + 1))
    const playerData = Array.from({ length: size }, (_, i) => ({
      Season: seasons[i % 10],
      Guild: i % 10 !== 1 ? 'Blue' : ['Blue', ' Red ', ''][i % 3],
      Name: 'Boss' + (i % 11),
      rarity: 'Legendary',
      set: i % 47 ? 0 : 1,
      damageType: 'Battle',
      damageDealt: (i % 37) + 0.25,
      remainingHp: i % 7 ? 1 : 0,
      maxHp: 50
    }))
    const clusterAvgData = seasons.flatMap((Season) =>
      Array.from({ length: 10 }, (_, i) => ({
        Season,
        boss_name: 'Boss' + i,
        rarity: 'Legendary',
        set: 0,
        cluster_avg: i * 3
      }))
    )
    const guildAvgRpcData = clusterAvgData.map((r) => ({
      season: r.Season,
      boss_key: r.boss_name + '_Legendary_0',
      avg_damage: 16
    }))
    const input = {
      seasons,
      playerData,
      playerTokenData: playerData,
      guildCode: 'Blue',
      resolvedPlayerId: null,
      clusterAvgData,
      guildAvgRpcData,
      guildPlayerScoresData: [],
      transferHistory: [
        {
          guildCode: 'Red',
          guildPlayerScoresData: [],
          guildAvgRpcData: guildAvgRpcData.map((r) => ({
            ...r,
            avg_damage: 12
          }))
        }
      ]
    }
    const { battles } = groupBattles(playerData, 'Blue')
    const samples = [[], [], []]
    let calls = 0
    function measure(mode) {
      const start = performance.now()
      const index = indexHistory(
        input,
        battles,
        mode === 1
          ? (...args) => {
              calls++
              return run(...args)
            }
          : null
      )
      if (mode === 2) {
        const groups = []
        for (const { all, candidates } of index.samples.values()) {
          if (candidates.size > 1) groups.push({ targets: all })
          groups.push(...candidates.values())
        }
        const count = groups.reduce((n, s) => n + s.targets.size, 0)
        if (count >= 64) assert.ok(scoreTargets(groups, count, previous))
      }
      const result = aggregateSeasonPerformance(input, index)
      samples[mode].push(performance.now() - start)
      assert.equal(index.scored, mode === 1 && size >= 192)
      return result
    }
    for (let i = 0; i < 11; i++) {
      const expected = measure(0)
      assert.deepEqual(measure(1), expected)
      assert.deepEqual(measure(2), expected)
    }
    assert.equal(calls, size < 192 ? 0 : 11)
    const [scalar, attempts, prior] = samples.map(
      (s) => s.slice(2).sort((a, b) => a - b)[4]
    )
    console.log(
      'history attempts including packing, index lookup and standings (ms)',
      { size, scalar, attempts, prior }
    )
  }
}
