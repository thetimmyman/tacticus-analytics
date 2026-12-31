import assert from 'node:assert/strict'
import { registerWasmSolver } from '../src/wasmLoader.ts'
import { prepareLineups } from '../../../app/lib/meta/performance-comparison.ts'

export function compareLineupReports(group, score, rank) {
  assert.equal(typeof rank, 'function')
  assert.equal(typeof group, 'function')
  assert.equal(typeof score, 'function')
  const options = { season: '42', minAttacks: 3, minGapPct: 10, limit: 7 }
  for (const size of [256, 1024, 4096, 8192, 32768]) {
    const count = size / 4
    const rows = Array.from({ length: size }, (_, i) => {
      const id = i % count
      return {
        team_hash: 'team-' + id,
        team_composition: 'Alpha, Beta',
        meta_team: null,
        boss_name: 'Example ' + i,
        boss_type: 'Example',
        rarity: 'Legendary',
        rarity_set: null,
        set_num: id % 3,
        encounter_index: i < count ? null : 0,
        attack_count: 1 + Math.floor(i / count),
        avg_damage:
          (id % 11 < 3 ? 88 : ((id * 7919) % 12161) / 64) +
          Math.floor(i / count)
      }
    })
    const refs = rows
      .slice(0, count)
      .reverse()
      .map((row) => ({
        ...row,
        season: '42',
        attack_count: 20,
        damage_avg: 100,
        damage_p75: row.set_num === 1 ? null : 120,
        damage_p90: 150
      }))
    refs.push(
      { ...refs[0], attack_count: 19 },
      { ...refs[1], season: '41', damage_avg: 200 }
    )
    const run = () => {
      const prepared = prepareLineups(rows)
      return prepared.compare(refs, options)
    }
    registerWasmSolver(null)
    const expected = run()
    function measure() {
      const samples = []
      for (let i = 0; i < 15; i++) {
        const start = performance.now()
        const actual = run()
        if (i >= 4) samples.push(performance.now() - start)
        assert.deepEqual(actual, expected)
      }
      return samples.sort((a, b) => a - b)[5].toFixed(3)
    }
    const scalar = measure()
    let groups, scores
    let calls = 0
    const previous = {
      solve_raid_assignments_json: () => '',
      lineup_groups(input) {
        calls++
        return (groups = group(input))
      },
      lineup_scores(...args) {
        calls++
        return (scores = score(...args))
      }
    }
    registerWasmSolver(previous)
    const scoreOnly = measure()
    let rankings = 0
    registerWasmSolver({
      ...previous,
      lineup_rankings(...args) {
        rankings++
        return rank(...args)
      }
    })
    const wasm = measure()
    registerWasmSolver(null)
    assert.equal(rankings, count >= 1024 ? 15 : 0)
    assert.equal(calls + rankings, 60)
    assert.equal(groups.length, 3 * count)
    assert.equal(scores.length, 3 * count)
    const byHash = new Map(
      expected.all_teams.map((row) => [row.team_hash, row])
    )
    for (let i = 0; i < count; i++) {
      assert.deepEqual(Array.from(groups.subarray(i * 3, i * 3 + 3)), [
        i,
        10,
        rows[i].avg_damage + 2
      ])
      const row = byHash.get(rows[i].team_hash)
      assert.deepEqual(
        Array.from(scores.subarray(i * 3, i * 3 + 3)),
        row
          ? [count - 1 - i, row.percentile ?? 0, row.vs_average_pct]
          : [-1, 0, 0]
      )
    }
    console.log(
      `Lineup report, ${size} history rows, median ms including packing, index lookup and ordering: scalar ${scalar}, score only ${scoreOnly}, ranked ${wasm}`
    )
  }
}
