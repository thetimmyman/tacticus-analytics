import { expect, it, vi } from 'vitest'
import { rankMemberInvestments } from '@/app/lib/boss-assignments/season-planner/roster-strategy/investments'

const hero = {
  heroName: 'Beta',
  unitId: 'unit-a',
  category: null,
  rankName: null,
  rankIndex: 1,
  activeAbility: 1,
  passiveAbility: 1,
  stars: null,
  progressionIndex: null
}
const members = Array.from({ length: 8 }, (_, i) => ({
  playerId: 'member-' + i,
  displayName: 'Member ' + i,
  heroStates: [
    hero,
    { ...hero, heroName: 'Alpha' },
    { ...hero, heroName: 'Absent', unitId: null }
  ]
}))
const demand = Array.from({ length: 128 }, (_, i) => ({
  heroName: i % 2 ? 'Beta' : 'Unit A',
  unitId: null,
  bossName: 'Boss ' + i,
  raritySet: i < 2 ? 'L1' : 'M1',
  damageP90: 1,
  attackCount: 2
}))

it('uses one batch and preserves name precedence, unit fallback, first equal state and member limits', () => {
  const reference = rankMemberInvestments(members, demand, 1, null)
  expect(reference).toHaveLength(8)
  expect(reference[0]).toMatchObject({
    heroName: 'Alpha',
    priorityScore: 128,
    state: 'Weak',
    bossNames: ['Boss 0', 'Boss 2', 'Boss 4', 'Boss 6', 'Boss 8']
  })
  const run = vi.fn(() =>
    Float64Array.from(members.flatMap(() => [1, 1, 128, 0, 1, 128]))
  )
  expect(rankMemberInvestments(members, demand, 1, run)).toEqual(reference)
  expect(run).toHaveBeenCalledTimes(1)
  expect(
    rankMemberInvestments(members, demand, 1, () => new Float64Array())
  ).toEqual(reference)
  expect(
    rankMemberInvestments(members, demand, 1, () => {
      throw new Error('unavailable')
    })
  ).toEqual(reference)
  rankMemberInvestments(members.slice(0, 1), demand, 1, run)
  expect(run).toHaveBeenCalledTimes(1)
})

it('packs demand once and only matches owned units across a full roster workload', () => {
  const rows = Array.from({ length: 3000 }, (_, i) => ({
    ...demand[0]!,
    heroName: 'Unit ' + (i % 32),
    raritySet: i < 32 ? null : 'L1'
  }))
  const roster = Array.from({ length: 30 }, (_, i) => ({
    playerId: 'sample-' + i,
    displayName: 'Member ' + i,
    heroStates: Array.from({ length: 128 }, (_, j) => ({
      ...hero,
      heroName: 'Hero ' + j,
      unitId: 'unit' + j
    }))
  }))
  const run = vi.fn(
    (packed: Float64Array, gates: Float64Array, units: Float64Array) => {
      const firstKnown = packed.findIndex(
        (value, i) => i % 3 === 1 && value === gates.length / 6
      )
      const scores = new Float64Array(units.length)
      for (let k = 0; k < units.length; k += 3) {
        const j = units[k]! - 1
        scores.set(
          [
            Math.floor(firstKnown / 3) + j,
            1,
            Math.ceil((rows.length - j) / 32) * 2
          ],
          k
        )
      }
      return scores
    }
  )
  const ranked = rankMemberInvestments(roster, rows, 3, run)
  expect(run).toHaveBeenCalledTimes(1)
  const [packed, gates, units] = run.mock.calls[0]!
  expect(packed).toHaveLength(3000 * 3)
  expect(gates).toHaveLength(6)
  expect(units).toHaveLength(30 * 32 * 3)
  expect(ranked).toHaveLength(90)
  expect(ranked.slice(0, 3)).toEqual(
    rankMemberInvestments(roster.slice(0, 1), rows, 3, null)
  )
})

it('takes only ranked winners across empty members and keeps the first collation tie', () => {
  const rows = demand.map((entry) => ({ ...entry, heroName: 'Unit A' }))
  const heroes = Array.from({ length: 64 }, (_, i) => ({
    ...hero,
    heroName: i === 62 ? 'Álpha' : i === 63 ? 'A\u0301lpha' : 'Beta',
    rankName: 'rank-' + i
  }))
  const roster = members.map((member) => ({ ...member, heroStates: heroes }))
  roster.splice(1, 0, { ...roster[0]!, playerId: 'empty', heroStates: [] })
  const reference = rankMemberInvestments(roster, rows, 1, null)
  expect(reference).toHaveLength(8)
  expect(reference[0]).toMatchObject({
    currentRank: 'rank-62',
    priorityScore: 256
  })
  const winners = Float64Array.from(
    roster.flatMap((_, i) =>
      i === 1 ? [-1, -1, -1, -1] : [Math.max(0, i - 1) * 64 + 62, 0, 1, 256]
    )
  )
  const top = vi.fn(
    (
      _demand: Float64Array,
      _gates: Float64Array,
      _units: Float64Array,
      _ends: Uint32Array,
      _order: Uint32Array,
      _limit: number
    ) => winners
  )
  const legacy = vi.fn(() => new Float64Array())
  expect(rankMemberInvestments(roster, rows, 1, legacy, top)).toEqual(reference)
  expect(top).toHaveBeenCalledTimes(1)
  expect(legacy).not.toHaveBeenCalled()
  const [, , , ends, order, limit] = top.mock.calls[0]!
  expect(Array.from(ends)).toEqual([64, 64, 128, 192, 256, 320, 384, 448, 512])
  expect(order[62]).toBe(order[63])
  expect(order[62]).toBeLessThan(order[0]!)
  expect(limit).toBe(1)
  rankMemberInvestments(members, demand, 1, legacy, top)
  expect(top).toHaveBeenCalledTimes(1)
  expect(legacy).toHaveBeenCalledTimes(1)
  // A winner from a different member invalidates the whole batch.
  winners[8] = 62
  expect(rankMemberInvestments(roster, rows, 1, null, top)).toEqual(reference)
  expect(
    rankMemberInvestments(roster, rows, 1, null, () => {
      throw new Error('unavailable')
    })
  ).toEqual(reference)
})
