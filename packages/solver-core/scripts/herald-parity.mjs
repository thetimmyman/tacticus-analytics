import assert from 'node:assert/strict'
import { registerWasmSolver } from '../src/wasmLoader.ts'
import { selectSeedRows } from '../../../app/lib/herald/seed-selection.ts'

export function compareHerald(batch) {
  assert.equal(typeof batch, 'function')
  const seasons = new Map(
    Array.from({ length: 10 }, (_, i) => [String(100 - i), i])
  )
  const rows = Array.from({ length: 8192 }, (_, i) => ({
    boss_type: 'Boss ' + (i % 4),
    encounter_index: (i >> 2) % 2,
    rarity: i & 8 ? 'Mythic' : 'Legendary',
    set_num: (i >> 4) % 2,
    season: String(100 - ((255 - (i >> 5)) % (10 - (i % 2))) - (i % 2)),
    meta_team: 'team-' + ((i >> 5) % 13),
    damage_p90: i % 7 ? (i * 23) % 11 : null,
    attack_count: i % 3 ? 4 : null
  }))
  const index = new Map(rows.map((row, i) => [row, i]))
  for (const limit of [1, 2, 10]) {
    registerWasmSolver(null)
    const expected = selectSeedRows(rows, seasons, limit)
    const expectedIndices = expected.map((row) => index.get(row))
    const measure = () => {
      const times = []
      for (let i = 0; i < 11; i++) {
        const start = performance.now()
        const selected = selectSeedRows(rows, seasons, limit)
        times.push(performance.now() - start)
        assert.deepEqual(
          selected.map((row) => index.get(row)),
          expectedIndices
        )
      }
      return times.sort((a, b) => a - b)[5].toFixed(3)
    }
    const scalar = measure()
    let calls = 0
    let result
    registerWasmSolver({
      solve_raid_assignments_json: () => '',
      herald_top(input, n) {
        result = batch(input, n)
        calls++
        return result
      }
    })
    const packed = measure()
    assert.equal(calls, 11)
    assert.deepEqual(Array.from(result), expectedIndices)
    console.log(
      `Herald, 8192 rows, top ${limit}, median ms including grouping, packing and index lookup: scalar ${scalar}, batch ${packed}`
    )
  }
}
