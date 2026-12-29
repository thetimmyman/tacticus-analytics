import assert from 'node:assert/strict'
import { registerWasmSolver } from '../src/wasmLoader.ts'
import { calculateAverageDamagePerHour as average } from '../../../app/lib/dashboard/boss-hourly.ts'

export function compareBossHourly(batch) {
  assert.equal(typeof batch, 'function')
  const hit = {
    startedOn: '2025-11-02T01:30:00-04:00',
    completedOn: '2025-11-02T01:30:00-05:00',
    remainingHp: 0,
    damageDealt: 3
  }
  const tied = Array(128).fill(hit)
  const unfinished = [...tied, { ...hit, remainingHp: 1 }]
  const season = Array.from({ length: 2048 }, (_, i) => ({
    Name: 'Boss ' + (i % 4),
    set: String((i >> 2) % 2) + 'a',
    encounterId: (i >> 3) % 2,
    loopIndex: String((i >> 4) % 4),
    startedOn: i % 7 ? hit.startedOn : 'invalid',
    timestamp: i % 3 ? '2025-11-02T05:45:00Z' : null,
    completedOn:
      i % 5
        ? new Date(Date.UTC(2025, 10, 2, 6, (i * 7) % 60)).toISOString()
        : null,
    remainingHp: i % 4,
    maxHp: i % 11 ? (i % 2 ? 300 : 0) : null,
    damageDealt: i % 41
  }))
  const measure = (expected) => {
    const times = []
    for (let i = 0; i < 15; i++) {
      const start = performance.now()
      const actual = average(season)
      times.push(performance.now() - start)
      assert.equal(actual, expected)
    }
    return times.sort((a, b) => a - b)[7].toFixed(3)
  }
  registerWasmSolver(null)
  const expected = average(season)
  assert.ok(expected > 0)
  const scalar = measure(expected)
  let calls = 0
  let valid = 0
  registerWasmSolver({
    solve_raid_assignments_json: () => '',
    boss_hourly(rows) {
      calls++
      const result = batch(rows)
      if (
        result.length === 2 &&
        Number.isFinite(result[0]) &&
        Number.isInteger(result[1]) &&
        result[1] >= 0 &&
        result[1] <= rows.length / 7
      )
        valid++
      return result
    }
  })
  assert.equal(average(tied), 384)
  assert.equal(average(unfinished), null)
  assert.equal(average([...unfinished, { ...hit, loopIndex: 1 }]), 3)
  const packed = measure(expected)
  assert.equal(calls, 18)
  assert.equal(valid, calls)
  console.log(
    `Boss hourly, 2048 hits, median ms including date parsing, index lookup and packing: scalar ${scalar}, batch ${packed}`
  )
}
