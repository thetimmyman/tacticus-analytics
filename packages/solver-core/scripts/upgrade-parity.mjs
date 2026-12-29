import assert from 'node:assert/strict'
import { scanTeamUpgrades } from '../../../app/lib/meta/team-progression.ts'

export function compareUpgrades(run) {
  assert.equal(typeof run, 'function')
  const current = 'A, B, C, D, E + F'
  for (const size of [64, 128, 1024, 5000]) {
    const teams = Array.from({ length: size }, (_, i) => ({
      team_composition: i % 3 ? 'A,B,C,D,E + Unit' + i : 'A,B,C,D,X + Unit' + i,
      damage_p90: (i * 37) % 100,
      attack_count: i
    }))
    teams[1].team_composition = current
    teams[10].team_composition = current
    const batch = () => null
    let calls = 0
    let actual
    batch.rank = (...args) => {
      calls++
      actual = run(...args)
      return actual
    }
    const expected = scanTeamUpgrades(teams, current)
    const measure = (solver) => {
      const samples = []
      for (let i = 0; i < 9; i++) {
        const start = performance.now()
        const paths = scanTeamUpgrades(teams, current, solver)
        samples.push(performance.now() - start)
        assert.deepEqual(paths, expected)
      }
      return samples.sort((a, b) => a - b)[4]
    }
    const scalar = measure(undefined)
    const wasm = measure(batch)
    assert.equal(calls, size < 128 ? 0 : 9)
    if (calls) {
      const order = teams
        .map((_, i) => i)
        .sort((a, b) => teams[b].damage_p90 - teams[a].damage_p90)
      assert.deepEqual(
        actual,
        Uint32Array.from([
          order.indexOf(10) + 1,
          ...order.filter((i) => teams[i].damage_p90 > 70)
        ])
      )
      const absent = 'A,B,C,D,E + Z'
      assert.deepEqual(
        scanTeamUpgrades(teams, absent, batch),
        scanTeamUpgrades(teams, absent)
      )
      assert.equal(actual[0], 0)
    }
    console.log(
      'Upgrade scan including packing and source lookup (median ms)',
      { size, scalar, wasm }
    )
  }
}
