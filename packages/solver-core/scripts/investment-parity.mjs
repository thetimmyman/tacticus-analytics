import assert from 'node:assert/strict'
import { investmentBatch } from '../../../app/lib/boss-assignments/season-planner/roster-strategy/investment-batch.ts'

export function compareInvestments(run, top) {
  assert.ok(run)
  assert.ok(top, 'Missing investment_top')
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
  const demandRows = Float64Array.of(
    1,
    0,
    5.9,
    2,
    0,
    2,
    3,
    0,
    1.9999999999999998
  )
  const heroes = Float64Array.of(1, 0, 0, 2, 0, 0, 2, 0, 0, 3, 0, 0)
  const order = Uint32Array.of(1, 0, 0, 0)
  assert.deepEqual(
    top(demandRows, gates, heroes, Uint32Array.of(3, 3, 4), order, 1),
    Float64Array.of(1, 1, 0, 1, -1, -1, -1, -1, -1, -1, -1, -1)
  )
  assert.deepEqual(
    top(demandRows, gates, heroes, Uint32Array.of(3, 2, 4), order, 1),
    new Float64Array()
  )

  const thresholds = (rarity) => ({
    source: rarity ? 'fallback' : 'none',
    rankThresholds: { suitable: 1, strong: 2, optimal: 3 },
    abilityMinimums: { suitable: 10, strong: 20, optimal: 30 }
  })
  const normalize = (name) => name.toLowerCase().replace(/[^a-z0-9]/g, '')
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
  }

  for (const [count, size, width, limit] of [
    [8, 384, 64, 3],
    [30, 3000, 32, 3],
    [30, 3000, 128, 3],
    [30, 3000, 128, 8]
  ]) {
    const demand = Array.from({ length: size }, (_, i) => ({
      heroName: 'Unit ' + (i % width),
      bossName: 'Boss ' + (i % 17),
      raritySet: i % 7 ? 'L1' : null,
      damageP90: 1000 + ((i * 37) % 101),
      attackCount: 20 + (i % 31)
    }))
    const members = Array.from({ length: count }, (_, i) => ({
      playerId: 'sample-' + i,
      displayName: 'Member ' + i,
      heroStates: Array.from({ length: 128 }, (_, j) => {
        const id = (j + 13 * i) % 128
        return {
          heroName: (id % 3 ? 'Unit ' : 'Alias ') + id,
          unitId: 'unit' + id,
          category: j % 6 ? 'character' : 'machine',
          rankIndex: j % 4,
          rankName: null,
          activeAbility: (i + j) % 35,
          passiveAbility: j % 6 ? 25 : null
        }
      })
    }))
    const rank = (select) =>
      investmentBatch(
        members,
        demand,
        limit,
        select ? null : run,
        normalize,
        thresholds,
        (_hero, _state, entry) => entry.bossName,
        select
      )
    const expected = rank(null)
    assert.equal(expected.length, count * limit)
    assert.deepEqual(rank(top), expected)
    const times = [[], []]
    for (let i = 0; i < 50; i++) {
      const k = i % 2
      const start = performance.now()
      rank(k ? top : null)
      if (i >= 8) times[k].push(performance.now() - start)
    }
    const [sortMs, topMs] = times.map((list) => list.sort((a, b) => a - b)[10])
    console.log('Investment median including packing, lookup and ranking', {
      members: count,
      demand: size,
      matches: count * width,
      limit,
      sortMs,
      topMs
    })
  }
}
