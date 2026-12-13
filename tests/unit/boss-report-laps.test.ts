import { describe, it, expect } from 'vitest'
import {
  makeStageReport,
  matchesSummary,
  byPlayer,
  chartPositions,
  type ReportHit
} from '@/app/components/boss-performance/report-laps'
import { lapNumbering } from '@/app/components/dashboard-summary/lap-numbering'
const hit = (
  displayName: string,
  damage: number,
  loopIndex: number | null,
  encounterId = 0,
  remainingHp: number | null = 130
): ReportHit => ({
  displayName,
  damageDealt: damage,
  remainingHp,
  loopIndex,
  encounterId,
  maxHp: 1000,
  Name: encounterId ? 'Example Watch' : 'Raw variant',
  startedOn: null,
  completedOn: null,
  timestamp: null
})
const rows = [
  hit('Example North', 400, 0),
  hit('Example South', 200, 0),
  hit('Example North', 100, 0, 0, 0),
  hit('Example North', 0, 0),
  hit('Example North', 500, 1),
  hit('Example South', 1000, 1, 0, 0),
  hit('Example North', 400, 3),
  hit('Example South', 100, 3),
  hit('Example South', 50, 1, 1, 0),
  hit('Example West', 250, 1, 1),
  hit('Example West', 0, 1, 1)
]
const context = {
  rarity: 'Epic',
  set: 1,
  level: 'E2',
  bossName: 'Example Regent'
}
const report = () => makeStageReport(rows, context, lapNumbering([0, 1, 2, 3]))
describe('damage over recorded raid laps', () => {
  it('follows the scored main rules and keeps all token counts including finishes and zeroes', () => {
    const { laps } = report()
    expect(
      laps.map((lap) => [
        lap.loop,
        lap.label,
        lap.avgDamage,
        lap.tokenCount,
        lap.hitCount
      ])
    ).toEqual([
      [0, 1, 300, 4, 2],
      [1, 2, 750, 2, 2],
      [3, 4, 250, 2, 2]
    ])
    expect(laps.map((lap) => lap.change)).toEqual([null, 450, -500])
    expect(laps[2]?.previous).toBe(2)
    expect(byPlayer(laps[0]!.rows)).toMatchObject([
      {
        displayName: 'Example North',
        avgDamage: 400,
        maxHit: 400,
        totalDamage: 400,
        tokenCount: 3,
        hitCount: 1
      },
      {
        displayName: 'Example South',
        avgDamage: 200,
        tokenCount: 1,
        hitCount: 1
      }
    ])
  })
  it('keeps primes separate and counts positive prime finishes', () => {
    const { metrics, damage, tokens } = report()
    expect(metrics).toMatchObject([
      {
        bossName: 'Example Regent',
        rarity: 'Epic',
        set: 1,
        hitCount: 6,
        totalDamage: 2600,
        tokenCount: 8
      },
      {
        bossName: 'Example Watch',
        hitCount: 2,
        totalDamage: 300,
        tokenCount: 3
      }
    ])
    expect(damage.detailedData.find((entry) => entry.isPrime)).toMatchObject({
      loop: 1,
      bossName: 'E2 Example Watch',
      avgDamage: 150
    })
    expect(tokens[1]).toMatchObject({ bosses: 2, primes: 3 })
  })
  it('does not manufacture adjacent laps, or a change without a baseline', () => {
    const label = lapNumbering([0, 2, 4, 6])
    const { laps } = makeStageReport(
      [hit('Example', 300, 2), hit('Example', 300, 6)],
      context,
      label
    )
    expect(laps.map((lap) => lap.label)).toEqual([2, 4])
    expect(laps.map((lap) => lap.change)).toEqual([null, 0])
    const points = chartPositions(laps, 'avgDamage')
    expect(points.map((p) => p.x)).toEqual([0, 100])
    expect(points.every((p) => Number.isFinite(p.y))).toBe(true)
    expect(chartPositions(laps.slice(0, 1), 'tokenCount')[0]?.x).toBe(50)
    expect(chartPositions([], 'avgDamage')).toEqual([])
    expect(chartPositions(report().laps, 'avgDamage')[1]?.x).toBeCloseTo(
      100 / 3
    )
  })
  it('counts a full-health finish once and never counts a partial finish twice', () => {
    const { laps } = makeStageReport(
      [
        hit('Example', 1000, null, 0, 0),
        hit('Example', 40, null, 0, null),
        hit('Example', 100, 1, 0, 0)
      ],
      context,
      lapNumbering([0, 1])
    )
    expect(laps).toMatchObject([
      { loop: 0, avgDamage: 1000, tokenCount: 2, hitCount: 1 }
    ])
  })
  it('detects an inconsistent player read even if the guild’s total token count has not changed', () => {
    const detail = report()
    const summary = detail.laps.map((lap) => ({
      lap: lap.loop + 1,
      avgDamage: lap.avgDamage,
      tokenCount: lap.tokenCount
    }))
    const counts = { totalBossTokens: 8, totalPrimeTokens: 3 }
    expect(matchesSummary(detail, summary, counts)).toBe(true)
    expect(
      matchesSummary(detail, summary, { ...counts, totalPrimeTokens: 1 })
    ).toBe(false)
    expect(matchesSummary(detail, summary.slice(1), counts)).toBe(false)
    expect(
      matchesSummary(
        detail,
        summary.map((lap) => ({ ...lap, avgDamage: lap.avgDamage + 50 })),
        counts
      )
    ).toBe(false)
  })
})
describe('time to clear', () => {
  const timed = (
    loop: number,
    minutes: number,
    damage: number,
    hp: number
  ) => ({
    ...hit('Example', damage, loop, 0, hp),
    startedOn: '2030-01-01T00:00:00Z',
    completedOn: '2030-01-01T00:' + String(minutes).padStart(2, '0') + ':00Z'
  })
  it('counts only timed clears and keeps token counts for laps with no scores', () => {
    const data = makeStageReport(
      [
        timed(0, 10, 1000, 0),
        timed(1, 20, 400, 100),
        timed(2, 12, 1000, 0),
        timed(3, 0, 0, 50),
        timed(3, 0, 100, 0)
      ],
      context,
      lapNumbering([0, 1, 2, 3])
    )
    const metric = data.metrics[0]!
    expect(metric.tokensByLoop).toEqual({ 0: 1, 1: 1, 2: 1, 3: 2 })
    expect(metric.clearByLoop).toEqual({ 0: 10, 2: 12 })
    expect(metric.lastClear).toBe(12)
    expect(metric.averageClear).toBe(11)
    expect(metric.damagePerHour).toBeCloseTo((2000 * 60) / 22)
  })
  it('withholds duration if a positive attack has no timing, or is unfinished', () => {
    const data = makeStageReport(
      [
        timed(1, 20, 300, 500),
        hit('Example', 1000, 1, 0, 0),
        timed(2, 30, 100, 20)
      ],
      context,
      (n) => n
    )
    expect(data.metrics[0]).toMatchObject({
      clearByLoop: {},
      lastClear: null,
      averageClear: null,
      damagePerHour: null
    })
  })
})
