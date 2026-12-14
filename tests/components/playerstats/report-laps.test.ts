import { relativeChange } from '@/app/components/playerstats/report-values'
import { describe, it, expect } from 'vitest'
import {
  lapScore,
  playerLaps,
  targetName,
  type TargetLap
} from '@/app/components/playerstats/boss-detail/report-laps'
import type { BossStatDetail } from '@/app/components/playerstats/types'
import { VS_GUILD_NA } from '@/app/components/playerstats/hooks/useGuildComparisonOverlay'

const name = 'M2 Magnus'
const hit: TargetLap = {
  loop: 0,
  bossName: name,
  avgDamage: 400000,
  totalDamage: 800000,
  maxDamage: 500000,
  hitCount: 2,
  startTime: '2030-01-03T08:10:00.000Z',
  endTime: '2030-01-03T08:15:00.000Z',
  isPrime: false,
  crashCount: 0,
  oneShotCount: 0,
  sweepCount: 0,
  effAvgDamage: 400000
}
const prime = {
  ...hit,
  isPrime: true,
  totalDamage: 300000,
  hitCount: 1,
  avgDamage: 300000,
  maxDamage: 300000
}
describe('Player lap summaries', () => {
  it('uses guild numbering across missed laps and keeps empty averages missing', () => {
    const model = playerLaps(
      [
        { ...hit, loop: 2 },
        { ...hit, loop: 6 }
      ],
      [0, 2, 4, 6].map((loop) => ({ ...hit, loop }))
    )
    expect(model.timeline().map((row) => [row.lap, row.average])).toEqual([
      [1, null],
      [2, 400000],
      [3, null],
      [4, 400000]
    ])
    expect(model.targetHistory(name, false).map((row) => row.lap)).toEqual([
      2, 4
    ])
  })
  it('weights guild averages by hits, preserves timestamps and matches primaries and primes separately', () => {
    const model = playerLaps([hit, prime], [hit, prime])
    expect(model.timeline()[0]).toMatchObject({
      guild: 1100000 / 3,
      average: 1100000 / 3,
      best: 500000,
      hits: 3,
      seconds: 300
    })
    expect(model.timeline(prime)[0]).toMatchObject({ guild: 300000, hits: 1 })
    expect(model.timeline(hit)[0]).toMatchObject({ guild: 400000, hits: 2 })
    expect(model.targetHistory(name, true)).toHaveLength(1)
  })
  it('does not treat an absent guild response or missed attacks as zero damage performance', () => {
    const model = playerLaps(
      [
        {
          ...hit,
          totalDamage: 0,
          hitCount: 0,
          crashCount: 1,
          avgDamage: 0,
          startTime: 'invalid'
        }
      ],
      []
    )
    expect(model.timeline()[0]).toMatchObject({
      guild: null,
      average: null,
      best: null,
      seconds: null
    })
    expect(relativeChange(null, 450000)).toBeNull()
    expect(relativeChange(400000, 0)).toBeNull()
    expect(relativeChange(400000, 400000)).toBe(0)
  })
  it('keeps a real score of one distinct from unavailable scores', () => {
    const record = playerLaps([hit], [hit]).targetHistory(name, false)[0]!
    const stats = { avgDamage: 500000, vsGuildAvg: 25 } as BossStatDetail
    expect(lapScore(record, stats)).toBe(1)
    expect(lapScore(record, { ...stats, vsGuildAvg: VS_GUILD_NA })).toBeNull()
    expect(lapScore({ ...record, hitCount: 0 }, stats)).toBeNull()
  })
  it('keeps underscores inside a target identifier', () => {
    expect(targetName('Example_Core_Legendary_3')).toBe('Example_Core')
  })
})
