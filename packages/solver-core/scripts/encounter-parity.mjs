import assert from 'node:assert/strict'
import { registerWasmSolver } from '../src/wasmLoader.ts'
import {
  batchEncounterMeans,
  unifiedEncounters
} from '../../../app/lib/boss-assignments/season-planner/encounter-means.ts'

export function compareEncounterMeans(batch, projections, unified) {
  assert.equal(typeof batch, 'function')
  assert.equal(typeof projections, 'function')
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
  function resolve(id, target) {
    const key = keyOf(target)
    return (
      model.byPlayerTarget.get(id)?.get(key)?.expectedDamage ||
      model.byPlayerOverall.get(id)?.expectedDamage ||
      model.byGuildTarget.get(key)?.expectedDamage ||
      0
    )
  }
  function estimate(target) {
    const hits = roster.map((id) => resolve(id, target)).filter(Boolean)
    return hits.length ? hits.reduce((a, b) => a + b, 0) / hits.length : null
  }
  const expected = targets.map(estimate)
  function median(run, reference = expected) {
    const samples = []
    for (let i = 0; i < 21; i++) {
      const start = performance.now()
      const result = run()
      samples.push(performance.now() - start)
      assert.deepEqual(result, reference)
    }
    return samples.sort((a, b) => a - b)[10].toFixed(3)
  }
  const scalar = median(() => targets.map(estimate))
  let calls = 0
  let projected = 0
  registerWasmSolver({
    solve_raid_assignments_json: () => '',
    encounter_projections: (...args) => {
      projected++
      return projections(...args)
    },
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
  // A target decision and spend share an encounter object. Later loops
  // have new objects even when the normalized target repeats.
  const attacks = Array.from({ length: 900 }, (_, i) => [
    roster[i % roster.length],
    targets[Math.floor(i / 6)]
  ])
  function simulate(retain) {
    let lookup = resolve
    const means = batchEncounterMeans(
      model,
      roster,
      targets,
      keyOf,
      () => assert.fail('unexpected fallback'),
      retain
        ? (index) => {
            lookup = index
          }
        : undefined
    )
    const hits = []
    for (const [id, target] of attacks)
      hits.push(lookup(id, target), lookup(id, target))
    return { means, hits }
  }
  const baseline = simulate(false)
  const prior = median(() => simulate(false), baseline)
  const shared = median(() => simulate(true), baseline)
  assert.equal(projected, 21)
  assert.equal(calls, 43)
  assert.equal(typeof unified, 'function')
  registerWasmSolver({
    solve_raid_assignments_json: () => '',
    unified_encounters: unified
  })
  const occurrences = targets.map((target, i) => ({
    ...target,
    remainingHp: 100 + i,
    officerTarget: i % 4 ? null : 1.9
  }))
  function scalarPlan() {
    return occurrences.map((target) => {
      const damage = roster.map((id) => resolve(id, target))
      const hits = damage.filter(Boolean)
      const mean = hits.reduce((sum, value) => sum + value, 0) / hits.length
      const needed = mean ? Math.ceil(target.remainingHp / (mean * 0.7)) : 2
      const cap = Math.trunc(target.officerTarget) || null
      const limit = cap ?? Infinity
      return {
        damage,
        budget: {
          minTokens: Math.min(2, limit),
          requiredTokens: Math.min(Math.max(2, needed), limit),
          maxTokens: Math.min(Math.max(2, needed * 2), limit),
          modelRequiredTokens: Math.max(2, needed),
          officerCap: cap
        }
      }
    })
  }
  const plan = scalarPlan()
  const original = median(scalarPlan, plan)
  const fused = median(() => {
    const rows = unifiedEncounters(model, roster, occurrences, keyOf, 2, 0.7, 2)
    assert.ok(rows)
    return rows.map(({ damage, budget }) => ({
      damage: Array.from(damage),
      budget
    }))
  }, plan)
  console.log(
    'Unified 30 x 150, 45 distinct, median ms including packing and indexed scores',
    { original, fused }
  )
  console.log(
    'Season means and 1800 damage lookups including packing, median ms',
    { prior, shared }
  )
  console.log(
    `Encounter means, 30 members x 150 targets (45 distinct), median ms including packing and lookup: scalar ${scalar}, batch ${packed}`
  )
}
