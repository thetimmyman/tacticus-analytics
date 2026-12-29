import assert from 'node:assert/strict'
import { registerWasmSolver } from '../src/wasmLoader.ts'
import { batchEncounterMeans } from '../../../app/lib/boss-assignments/season-planner/encounter-means.ts'

export function compareEncounterMeans(batch) {
  assert.equal(typeof batch, 'function')
  const roster = Array.from({ length: 30 }, (_, i) => 'member-' + (i % 29))
  const targets = Array.from({ length: 150 }, (_, i) => ({
    stage: i % 15,
    encounter: i % 3,
    boss: 'Boss ' + (i % 45)
  }))
  const keyOf = (t) => [t.boss.toLowerCase(), t.stage, t.encounter].join('|')
  const model = {
    byPlayerOverall: new Map(),
    byGuildTarget: new Map(),
    byPlayerTarget: new Map()
  }
  const stat = (expectedDamage) => ({ expectedDamage, sampleCount: 1 })
  for (const [i, id] of roster.entries()) {
    if (i % 4) model.byPlayerOverall.set(id, stat(i / 3))
    const row = new Map()
    for (const [j, target] of targets.slice(0, 45).entries()) {
      if (j % 2) model.byGuildTarget.set(keyOf(target), stat(j / 7))
      if ((i + j) % 5 === 0) row.set(keyOf(target), stat(i + j))
    }
    model.byPlayerTarget.set(id, row)
  }
  function estimate(target) {
    const hits = roster
      .map((id) => {
        const key = keyOf(target)
        return (
          model.byPlayerTarget.get(id)?.get(key)?.expectedDamage ||
          model.byPlayerOverall.get(id)?.expectedDamage ||
          model.byGuildTarget.get(key)?.expectedDamage
        )
      })
      .filter(Boolean)
    return hits.length ? hits.reduce((a, b) => a + b, 0) / hits.length : null
  }
  const expected = targets.map(estimate)
  function median(run) {
    const samples = []
    for (let i = 0; i < 21; i++) {
      const start = performance.now()
      const result = run()
      samples.push(performance.now() - start)
      assert.deepEqual(result, expected)
    }
    return samples.sort((a, b) => a - b)[10].toFixed(3)
  }
  const scalar = median(() => targets.map(estimate))
  let calls = 0
  registerWasmSolver({
    solve_raid_assignments_json: () => '',
    encounter_means: (...args) => {
      calls++
      return batch(...args)
    }
  })
  const packed = median(() =>
    batchEncounterMeans(model, roster, targets, keyOf, () =>
      assert.fail('unexpected fallback')
    )
  )
  assert.equal(calls, 21)
  console.log(
    `Encounter means, 30 members x 150 targets (45 distinct), median ms including packing and lookup: scalar ${scalar}, batch ${packed}`
  )
}
