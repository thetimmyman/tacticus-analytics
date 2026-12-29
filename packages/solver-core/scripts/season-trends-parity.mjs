import assert from 'node:assert/strict'
import { compareSeasons } from '../../../app/lib/meta/compare-seasons.ts'

export function compareTrends(run) {
  assert.equal(typeof run, 'function')
  for (const [size, teams] of [
    [64, 8],
    [256, 32],
    [4096, 64],
    [16384, 1024]
  ]) {
    const rows = (shift) =>
      Array.from({ length: size }, (_, i) => ({
        meta_team: 'Team ' + ((i % teams) + shift),
        damage_p90: i % 31 === 0 ? 0 : 100 + ((i * 17 + shift) % 113),
        attack_count: 30 + (i % 73)
      }))
    const current = rows(0)
    const previous = rows(2)
    current.push(
      { meta_team: null, damage_p90: 1, attack_count: 1 },
      { meta_team: 'Skipped', damage_p90: null, attack_count: 1 },
      { meta_team: 'Empty', damage_p90: 12, attack_count: 0 },
      { meta_team: 'Half', damage_p90: 89.5, attack_count: 90 }
    )
    previous.push({ meta_team: 'Half', damage_p90: 100, attack_count: 80 })
    const compare = (kernel) =>
      compareSeasons(current, previous, 'B', 'A', kernel)
    const expected = compare(null)
    let calls = 0
    const batch = (...args) => {
      const out = run(...args)
      if (out.length === expected.length * 12) calls++
      return out
    }
    function median(kernel) {
      const samples = []
      for (let i = 0; i < 11; i++) {
        const start = performance.now()
        const actual = compare(kernel)
        samples.push(performance.now() - start)
        assert.deepEqual(actual, expected)
      }
      return samples.sort((a, b) => a - b)[5]
    }
    const scalar = median(null)
    const wasm = median(batch)
    assert.equal(calls, size < 256 ? 0 : 11)
    console.log(
      'Season trends including team index, packing and decoding (median ms)',
      { size, teams, scalar, wasm, calls }
    )
  }
}
