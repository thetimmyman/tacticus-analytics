import assert from 'node:assert/strict'
import { registerWasmSolver } from '../src/wasmLoader.ts'
import { prepareSignalHistory } from '../../../app/lib/boss-assignments/season-planner/roster-strategy/signals.ts'
import { batchFits } from '../../../app/lib/boss-assignments/season-planner/roster-strategy/fit.ts'

function median(run, expected) {
  const samples = []
  for (let i = 0; i < 11; i++) {
    const start = performance.now()
    const value = run()
    samples.push(performance.now() - start)
    assert.deepEqual(value, expected)
  }
  return samples.sort((a, b) => a - b)[5].toFixed(3)
}

export function compareProjection(signals, fits) {
  assert.equal(typeof signals, 'function')
  assert.equal(typeof fits, 'function')
  assert.deepEqual(
    signals(Float64Array.of(0, 12, 1, -1, 2, 0, 3, 18, 4, 90, NaN, 80), 1, 3),
    Float64Array.of(15, 4, 1, 3, 7, 0, 0)
  )
  const end = Date.parse('2025-03-10T00:00:00Z')
  const rows = Array.from({ length: 8192 }, (_, i) => ({
    userId: 'member' + (i % 60),
    damageType: i % 5 ? 'Battle' : 'Bomb',
    startedOn:
      i % 103 === 0
        ? 'invalid'
        : new Date(end - ((i % 4096) - 1) * 3600000).toISOString(),
    damageDealt: i % 9 ? i / 7 : null
  }))
  const build = (records) =>
    records.map((r) => [r.playerId, r.startedMs, r.damageDealt])
  const members = Array.from({ length: 60 }, (_, i) => ({
    playerId: 'member' + i
  }))
  const model = { byPlayerTarget: new Map() }
  const targets = Array.from({ length: 90 }, (_, i) => ({
    model,
    key: 'boss' + (i % 30)
  }))
  const expectedFits = new Float64Array(2 * members.length)
  for (const [i, member] of members.entries()) {
    const stats = new Map()
    model.byPlayerTarget.set(member.playerId, stats)
    for (let j = 0; j < 30; j++)
      if ((i + j) % 3)
        stats.set('boss' + j, { expectedDamage: i + j / 4, sampleCount: j + 1 })
    for (const { key } of targets) {
      const stat = stats.get(key)
      if (stat?.expectedDamage > 0) {
        expectedFits[2 * i] += stat.expectedDamage
        expectedFits[2 * i + 1] += stat.sampleCount
      }
    }
    expectedFits[2 * i] = Math.round(expectedFits[2 * i])
  }
  registerWasmSolver(null)
  const expected = prepareSignalHistory(rows, 30, build)(end)
  const repeated = median(() => {
    let result
    for (let i = 0; i < 5; i++)
      result = prepareSignalHistory(rows, 30, build)(end)
    return result
  }, expected)
  const shared = median(() => {
    const get = prepareSignalHistory(rows, 30, build)
    const result = get(end)
    for (let i = 1; i < 5; i++) assert.equal(get(end), result)
    return result
  }, expected)
  let calls = 0
  let successful = 0
  registerWasmSolver({
    solve_raid_assignments_json: () => '',
    projection_signals: (...args) => {
      calls++
      const result = signals(...args)
      if (result.length === rows.length + 1) successful++
      return result
    },
    candidate_fits: fits
  })
  const packed = median(() => {
    const times = new Map()
    for (const row of rows)
      if (!times.has(row.startedOn))
        times.set(row.startedOn, new Date(row.startedOn).getTime())
    const get = prepareSignalHistory(rows, 30, build, (row) =>
      times.get(row.startedOn)
    )
    const result = get(end)
    for (let i = 1; i < 5; i++) assert.equal(get(end), result)
    return result
  }, expected)
  assert.equal(calls, 11)
  assert.equal(successful, 11)
  const fitTime = median(() => batchFits(members, targets), expectedFits)
  console.log(
    `Projection median ms with packing and lookup, 8192 signals x 5 contexts: repeated ${repeated}, shared scalar ${shared}, shared WASM ${packed}, 60 x 90 candidate fits ${fitTime}`
  )
}
