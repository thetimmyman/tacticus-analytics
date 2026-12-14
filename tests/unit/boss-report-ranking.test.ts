import { expect, describe, it } from 'vitest'
import {
  rankPlayers,
  type ReportRow
} from '@/app/components/boss-performance/report-ranking'

const player = (
  name: string,
  avgDamage: number,
  tokenCount: number = 4,
  totalDamage?: number
): ReportRow => ({
  displayName: name,
  avgDamage,
  maxHit: avgDamage + 500,
  tokenCount,
  totalDamage
})
const list = [
  player('Example Sky', 1100, 4, 4400),
  player('Example Lake', 1700, 4, 6800),
  player('Example Hill', 1900, 1, 1900),
  player('Example Ash', 1700, 5, 6800)
]
describe('boss report ranking', () => {
  it('preserves equal competition places, gaps and the full scale after search', () => {
    const all = rankPlayers(list, 'avgDamage', '')
    expect(all.map((row) => [row.displayName, row.rank, row.tied])).toEqual([
      ['Example Hill', 1, false],
      ['Example Ash', 2, true],
      ['Example Lake', 2, true],
      ['Example Sky', 4, false]
    ])
    const one = rankPlayers(list, 'avgDamage', ' lake ')
    expect(one).toHaveLength(1)
    expect(one[0]).toMatchObject({ rank: 2, tied: true, peak: 1900 })
    expect(list[0]?.displayName).toBe('Example Sky')
  })
  it('uses measured totals and counts instead of multiplying a scored average by all tokens', () => {
    expect(rankPlayers(list, 'totalDamage', '').map((row) => row.rank)).toEqual(
      [1, 1, 3, 4]
    )
    expect(rankPlayers(list, 'tokenCount', '').map((row) => row.rank)).toEqual([
      1, 2, 2, 4
    ])
    expect(rankPlayers(list, 'maxHit', '')[0]?.displayName).toBe('Example Hill')
  })
  it('supports prime data without totals, zero values, duplicate names and friendly labels', () => {
    const rows = [player('Example Sky', 0), player('Example Sky', 1500)]
    const sorted = rankPlayers(
      rows,
      'avgDamage',
      'vanguard',
      (name) => 'Vanguard · ' + name
    )
    expect(sorted.map((row) => row.rank)).toEqual([1, 2])
    expect(new Set(sorted.map((row) => row.id)).size).toBe(2)
    expect(rankPlayers(rows, 'avgDamage', 'unknown')).toEqual([])
    expect(rankPlayers([], 'avgDamage', '')).toEqual([])
  })
})
