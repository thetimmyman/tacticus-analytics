import assert from 'node:assert/strict'
import { investmentBatch } from '../../../app/lib/boss-assignments/season-planner/roster-strategy/investment-batch.ts'

export function compareInvestments(run) {
  assert.ok(run)
  const gates = Float64Array.of(1, 2, 3, 10, 20, 30)
  assert.deepEqual(
    run(
      Float64Array.of(1, 1, 10),
      gates,
      Float64Array.of(
        1,
        3,
        25,
        1,
        Infinity,
        NaN,
        1,
        NaN,
        10,
        1,
        3,
        30,
        1,
        3,
        NaN
      )
    ),
    Float64Array.of(0, 3, 3.5, 0, 0, 2.5, 0, 0, 2.5, 0, 0, 2.5, 0, 1, 10)
  )
  assert.deepEqual(
    run(Float64Array.of(1, 1), gates, Float64Array.of(1, 1, 1)),
    new Float64Array()
  )

  const thresholds = (rarity) => ({
    source: rarity ? 'fallback' : 'none',
    rankThresholds: { suitable: 1, strong: 2, optimal: 3 },
    abilityMinimums: { suitable: 10, strong: 20, optimal: 30 }
  })
  const normalize = (name) => name.toLowerCase().replaceAll(' ', '')
  for (const [count, size] of [
    [8, 128],
    [30, 3000]
  ]) {
    const demand = Array.from({ length: size }, (_, i) => ({
      heroName: 'Unit ' + (i % 32),
      bossName: 'Boss ' + i,
      raritySet: i < 32 ? null : 'L1',
      damageP90: 1,
      attackCount: 2
    }))
    const members = Array.from({ length: count }, (_, i) => ({
      playerId: 'sample-' + i,
      displayName: 'Member ' + i,
      heroStates: Array.from({ length: 128 }, (_, j) => ({
        heroName: 'Hero ' + j,
        unitId: 'unit' + j,
        category: i % 2 ? 'machine' : 'character',
        rankIndex: 1,
        rankName: null,
        activeAbility: 15,
        passiveAbility: i % 2 ? null : 15
      }))
    }))
    const measure = () =>
      investmentBatch(
        members,
        demand,
        32,
        run,
        normalize,
        thresholds,
        (_hero, _state, entry) => entry.bossName
      )
    const result = measure()
    assert.equal(result.length, count * 32)
    for (const [i, row] of result.entries()) {
      const j = Number(row.unitId.slice(4))
      assert.equal(row.playerId, members[Math.floor(i / 32)].playerId)
      assert.equal(
        row.priorityScore,
        Math.round(Math.ceil((size - j) / 32) * 2 * 0.7)
      )
      assert.equal(row.recommendation, 'Boss ' + (32 + j))
      assert.equal(row.state, 'Suitable')
    }
    const start = performance.now()
    for (let i = 0; i < 20; i++) measure()
    console.log('Investment batch including packing, lookup and ranking', {
      members: count,
      demand: size,
      ms: (performance.now() - start) / 20
    })
  }
}
