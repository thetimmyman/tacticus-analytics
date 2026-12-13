import {
  ACHIEVEMENT_CATALOG,
  ACHIEVEMENT_CATEGORIES,
  getAchievementMetricValue,
  isAchievementUnlocked,
  type AchievementDefinition,
  type AchievementStats
} from './catalog'

export interface AwardTier extends Pick<
  AchievementDefinition,
  'key' | 'displayName' | 'description' | 'points' | 'rarity'
> {
  threshold: number
  unlocked: boolean
  unlockedAt: string | null
}

export interface AwardSeries extends Pick<
  AchievementDefinition,
  'category' | 'categoryLabel' | 'metric' | 'metricLabel' | 'seriesKey'
> {
  displayName: string
  currentValue: number
  totalTiers: number
  unlockedTiers: number
  pointsEarned: number
  pointsAvailable: number
  tiers: AwardTier[]
}

type UnlockDates = ReadonlyMap<string, { unlocked_at: string }>

// The collection only needs each definition once. Keep metric and category
// information on the series, and leave the raw evaluation off the wire.
export function buildCollection(stats: AchievementStats, dates: UnlockDates) {
  const groups = new Map<string, AwardSeries>()
  let points = 0
  let unlocked = 0
  for (const def of ACHIEVEMENT_CATALOG) {
    const {
      key,
      displayName,
      description,
      points: reward,
      rarity,
      seriesKey,
      category,
      categoryLabel,
      metric,
      metricLabel,
      seriesLabel
    } = def
    let series = groups.get(seriesKey)
    if (!series) {
      series = {
        seriesKey,
        displayName: seriesLabel,
        category,
        categoryLabel,
        metric,
        metricLabel,
        currentValue: getAchievementMetricValue(stats, metric),
        totalTiers: 0,
        unlockedTiers: 0,
        pointsEarned: 0,
        pointsAvailable: 0,
        tiers: []
      }
      groups.set(seriesKey, series)
    }
    const earned = dates.has(key) || isAchievementUnlocked(def, stats)
    series.tiers.push({
      key,
      displayName,
      description,
      points: reward,
      rarity,
      threshold: def.threshold ?? 1,
      unlocked: earned,
      unlockedAt: dates.get(key)?.unlocked_at ?? null
    })
    series.totalTiers++
    series.pointsAvailable += reward
    if (earned) {
      series.unlockedTiers++
      series.pointsEarned += reward
      unlocked++
      points += reward
    }
  }
  const series = Array.from(groups.values())
  for (const row of series) row.tiers.sort((a, b) => a.threshold - b.threshold)
  return {
    series,
    categories: ACHIEVEMENT_CATEGORIES,
    summary: { total: ACHIEVEMENT_CATALOG.length, unlocked, points }
  }
}

export type AwardCollection = ReturnType<typeof buildCollection> & {
  targetPlayer: {
    playerId: string
    displayName: string | null
    isSelf: boolean
  } | null
  historyUnavailable?: boolean
}
