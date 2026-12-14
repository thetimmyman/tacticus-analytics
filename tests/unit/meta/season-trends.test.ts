import { describe, it, expect } from 'vitest'
import {
  seasonChanges,
  type MetaTrend,
  chooseTrendStage
} from '@/app/lib/meta/season-trends'

const row: MetaTrend = {
  meta_team: 'Admech',
  current_season: '112',
  previous_season: '111',
  current_avg_p90: 930000,
  previous_avg_p90: 1000000,
  current_usage: 180,
  previous_usage: 120,
  damage_delta: -70000,
  damage_delta_pct: -7,
  usage_delta: 60,
  usage_delta_pct: 50,
  trend: 'rising'
}
describe('Comparing reported categories', () => {
  it('lets players compare damage independently of volume', () => {
    expect(seasonChanges([row], 'damage')[0]).toMatchObject({
      current: 930000,
      previous: 1000000,
      delta: -70000,
      percent: -7
    })
    expect(seasonChanges([row], 'usage')[0]).toMatchObject({
      current: 180,
      previous: 120,
      delta: 60,
      percent: 50
    })
  })
  it('does not score the absence of a qualifying lineup as a swing of 100 percent', () => {
    const one = {
      ...row,
      previous_usage: 0,
      previous_avg_p90: 0,
      damage_delta_pct: 100
    }
    for (const metric of ['damage', 'usage'] as const) {
      expect(seasonChanges([one], metric)[0]).toMatchObject({
        previous: null,
        delta: null,
        percent: null
      })
      expect(
        seasonChanges(
          [{ ...row, current_usage: 0, current_avg_p90: 0 }],
          metric
        )[0]
      ).toMatchObject({ current: null, delta: null, percent: null })
    }
  })
  it('keeps a measured tie and an undefined percentage distinct', () => {
    expect(
      seasonChanges([{ ...row, current_avg_p90: 1000000 }], 'damage')[0]
    ).toMatchObject({ delta: 0, percent: 0 })
    expect(
      seasonChanges([{ ...row, previous_avg_p90: 0 }], 'damage')[0]
    ).toMatchObject({ previous: 0, delta: 930000, percent: null })
  })
  it('puts the largest comparable increase first with consistent ordering for ties', () => {
    const series = [
      row,
      { ...row, meta_team: 'Other', previous_usage: 0 },
      { ...row, meta_team: 'Orkz', current_avg_p90: 2000000 },
      { ...row, meta_team: 'Custom' }
    ]
    expect(seasonChanges(series, 'damage').map((point) => point.team)).toEqual([
      'Orkz',
      'Admech',
      'Custom',
      'Other'
    ])
    expect(series[0]).toBe(row)
  })
  it('honors specific links, includes all by default and ignores a stage outside the two seasons', () => {
    const stages = ['M3', 'L2', 'L1']
    expect(chooseTrendStage('M3', stages, new Set(['L1']))).toBe('M3')
    expect(chooseTrendStage('all', stages, new Set(['L2']))).toBe('all')
    expect(chooseTrendStage('', stages, new Set(['L2']))).toBe('L2')
    expect(chooseTrendStage('M5', stages, new Set())).toBe('all')
    expect(chooseTrendStage('', stages, new Set(['L1', 'M3']))).toBe('all')
  })
})
