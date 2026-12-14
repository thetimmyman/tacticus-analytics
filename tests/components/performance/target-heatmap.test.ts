import { describe, it, expect } from 'vitest'
import {
  buildHeatmap,
  orderHeatmap,
  scoreLoss
} from '@/app/components/performance/target-heatmap'
import type { TokenPerformanceEntry } from '@/app/lib/boss-assignments/token-performance-types'

function entry(
  name: string,
  score: number | null,
  loops: number[] = [],
  encounterId = 0,
  tokens = 2
): TokenPerformanceEntry {
  return {
    displayName: name,
    encounterId,
    tier: score == null ? 'insufficient' : 'officer_target',
    tokensSpent: tokens,
    expectedTokens: score == null ? null : 5,
    expectedDamage: score == null ? null : 100 * tokens,
    actualDamage: 100 * tokens * (score ?? 1),
    score,
    perLoop: Object.fromEntries(
      loops.map((value, i) => [
        i,
        {
          loopIndex: i,
          score: value,
          tokensSpent: 1,
          actualDamage: value * 100
        }
      ])
    )
  }
}
describe('Target heatmap', () => {
  it('keeps unscored members last in both directions and distinguishes missing battles from measured zero', () => {
    const { rows } = buildHeatmap({
      z: { Main_L2: entry('Lake', null) },
      a: { Main_L2: entry('Lake', 0) },
      b: { Main_L2: entry('Hill', 1.25) },
      c: { Prime1_L2: entry('Vale', 0.75, [], 1) }
    })
    const ids = (key: string, direction: 'asc' | 'desc', loss = false) =>
      orderHeatmap(rows, { key, direction }, loss).map((row) => row.id)
    expect(ids('score', 'desc')).toEqual(['b', 'c', 'a', 'z'])
    expect(ids('score', 'asc')).toEqual(['a', 'c', 'b', 'z'])
    expect(ids('boss:Main_L2', 'desc').slice(0, 2)).toEqual(['b', 'a'])
    expect(ids('boss:Main_L2', 'desc', true).slice(0, 2)).toEqual(['a', 'b'])
    expect(scoreLoss(entry('Lake', null))).toBeNull()
    expect(scoreLoss(entry('Lake', 0))).toBe(2)
    expect(scoreLoss(entry('Lake', 1.3))).toBe(0)
  })
  it('sorts by level and encounter, and labels each prime only once', () => {
    const { bosses } = buildHeatmap({
      a: {
        Magnus_M2: entry('Hill', 1),
        Prime2_L3: entry('Hill', 1, [], 2),
        Main_L3: entry('Hill', 1),
        Scout_L3: entry('Hill', 1, [], 1),
        Main_L2: entry('Hill', 1)
      }
    })
    expect(bosses.map((boss) => boss.label)).toEqual([
      'L2 Main',
      'L3 Main',
      'L3 Scout · Prime 1',
      'L3 Prime 2',
      'M2 Magnus the Red'
    ])
  })
  it('calculates rank movement before filtering, shares ties and omits missing loops without conflating names', () => {
    const { rows, loops } = buildHeatmap({
      one: { Main_L2: entry('Lake', 1, [1, 0.8, 1.1]) },
      two: { Main_L2: entry('Lake', 1, [1, 1, 1.1]) },
      three: { Main_L2: entry('Hill', 1, [1, 1, 0.8]) },
      four: { Main_L2: entry('Vale', 1, [0.9]) }
    })
    expect(loops).toEqual([0, 1, 2])
    expect(Object.fromEntries(rows.map((r) => [r.id, r.change]))).toEqual({
      one: 2,
      two: 0,
      three: -2,
      four: null
    })
    expect(
      rows.find((r) => r.id === 'one')?.breakdown.map((row) => row.loop)
    ).toEqual([0, 1, 2])
    expect(rows.find((r) => r.id === 'four')?.breakdown).toHaveLength(1)
  })
})
