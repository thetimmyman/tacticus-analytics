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
