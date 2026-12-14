import { describe, expect, it } from 'vitest'
import {
  ACHIEVEMENT_CATALOG,
  type AchievementStats
} from '@/app/lib/achievements/catalog'
import { buildCollection } from '@/app/lib/achievements/collection'
import {
  awardProgress,
  findAwards,
  rankClosest,
  percent,
  latestUnlock
} from '@/app/(dashboard)/achievements/award-progress'

function result(
  stats: AchievementStats = {},
  dates: Record<string, string> = {}
) {
  return buildCollection(
    stats,
    new Map(
      Object.entries(dates).map(([key, unlocked_at]) => [key, { unlocked_at }])
    )
  )
}
function damage(
  stats: AchievementStats = {},
  dates: Record<string, string> = {}
) {
  return result(stats, dates).series.find(
    (s) => s.seriesKey === 'damage_total'
  )!
}

describe('award collection', () => {
  it('sends each unique tier once with no second list, activity details or profile fields', () => {
    const view = result({ totalDamage: 5000000, hasDiscord: true })
    const tiers = view.series.flatMap((entry) => entry.tiers)
    expect(tiers).toHaveLength(ACHIEVEMENT_CATALOG.length)
    expect(new Set(tiers.map((t) => t.key)).size).toBe(
      ACHIEVEMENT_CATALOG.length
    )
    expect(view).not.toHaveProperty('achievements')
    expect(view).not.toHaveProperty('stats')
    expect(
      tiers.every((tier) => !('value' in tier) && !('progress' in tier))
    ).toBe(true)
    expect(view.summary.unlocked).toBe(
      tiers.filter((tier) => tier.unlocked).length
    )
    expect(view.summary.points).toBe(
      tiers.filter((tier) => tier.unlocked).reduce((n, t) => n + t.points, 0)
    )
  })
  it('keeps both awards for a shared target and never rounds up early', () => {
    const row = damage({ totalDamage: 4999999 })
    const next = awardProgress(row)
    expect(next.remaining).toBe(1)
    expect(next.next?.threshold).toBe(5000000)
    expect(next.atTarget).toHaveLength(2)
    expect(next.percent).toBeLessThan(100)
    expect(percent(2359, 2360)).toBe(99)
    expect(percent(0, 0)).toBe(0)
    expect(percent(2360, 2360)).toBe(100)
    expect(
      awardProgress(damage({ totalDamage: 5000000 })).next?.threshold
    ).toBe(10000000)
  })
  it('preserves recorded milestones and finds the first missing one even with gaps', () => {
    const row = damage(
      { totalDamage: 2400 },
      { damage_10m: '2026-03-18T12:00:00Z' }
    )
    const progress = awardProgress(row)
    expect(row.unlockedTiers).toBe(1)
    expect(progress.latest?.key).toBe('damage_10m')
    expect(progress.next?.key).toBe('damage_1m')
    expect(progress.remaining).toBe(997600)
    expect(progress.percent).toBeLessThan(1)
  })
  it('does not let invalid, locked or future dates mask a real unlock', () => {
    const tier = damage().tiers[0]!
    const current = {
      ...tier,
      unlocked: true,
      unlockedAt: '2025-03-18T12:00:00Z'
    }
    expect(
      latestUnlock(
        [
          current,
          { ...current, unlockedAt: 'invalid' },
          { ...current, unlockedAt: '2032-03-10T01:00:00Z' },
          { ...tier, unlockedAt: '2025-03-20T14:00:00Z' }
        ],
        Date.parse('2025-03-21')
      )
    ).toBe(current)
  })
  it('ranks by the fraction of the current step and puts untouched goals after measured ones', () => {
    const all = result({ totalDamage: 1000001, bestHit: 400000 }).series.map(
      (s) => awardProgress(s)
    )
    expect(rankClosest(all)?.series.seriesKey).toBe('damage_best_hit')
    expect(
      rankClosest(result().series.map((s) => awardProgress(s)))
    ).toBeUndefined()
    expect(
      rankClosest([awardProgress(damage({ totalDamage: 900000000 }))])
    ).toBeUndefined()
  })
  it('keeps the exact matching tier for names and formatted numeric targets', () => {
    const rows = [awardProgress(damage())]
    expect(findAwards(rows, 'Damage Milestone III')[0]?.match?.key).toBe(
      'damage_10m'
    )
    expect(findAwards(rows, '900,000,000')[0]?.match?.threshold).toBe(900000000)
    expect(findAwards(rows, '900000000')[0]?.match?.threshold).toBe(900000000)
    expect(findAwards(rows, 'damage')).toHaveLength(1)
    expect(findAwards(rows, 'nothing here')).toHaveLength(0)
  })
})
