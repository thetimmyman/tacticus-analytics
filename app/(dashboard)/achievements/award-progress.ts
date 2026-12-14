import type { AwardSeries, AwardTier } from '@/app/lib/achievements/collection'

export const number = new Intl.NumberFormat('en-US').format

// Allow a whole-number label without rounding an unfinished goal to 100%.
export function percent(value: number, total: number) {
  if (total <= 0 || value <= 0) return 0
  if (value >= total) return 100
  return Math.min(99, Math.round((100 * value) / total))
}

export function latestUnlock(tiers: AwardTier[], now = Date.now()) {
  let latest: AwardTier | undefined
  let latestTime = -Infinity
  for (const tier of tiers) {
    if (!tier.unlocked || !tier.unlockedAt) continue
    const time = Date.parse(tier.unlockedAt)
    if (time > latestTime && time <= now) {
      latestTime = time
      latest = tier
    }
  }
  return latest
}

export function awardProgress(series: AwardSeries) {
  const { tiers, currentValue } = series
  const next = tiers.find((tier) => !tier.unlocked)
  const atTarget = next
    ? tiers.filter(
        (tier) => !tier.unlocked && tier.threshold === next.threshold
      )
    : []
  const earned = tiers.filter((tier) => tier.unlocked)
  const highest = earned.at(-1)
  const remaining = next ? Math.max(0, next.threshold - currentValue) : 0
  const previous = next
    ? (earned.filter((t) => t.threshold < next.threshold).at(-1)?.threshold ??
      0)
    : 0
  const span = next ? next.threshold - previous : 0
  const fraction = span > 0 ? Math.max(0, 1 - remaining / span) : 1
  const latest = latestUnlock(earned)
  return {
    series,
    next,
    atTarget,
    highest,
    remaining,
    previous,
    fraction,
    latest,
    percent: next ? percent(currentValue - previous, span) : 100,
    recorded: latest?.unlockedAt ? Date.parse(latest.unlockedAt) : 0
  }
}

export type AwardProgress = ReturnType<typeof awardProgress>
export type AwardResult = AwardProgress & { match?: AwardTier }
export type SortMode = 'closest' | 'recent' | 'points' | 'name'
export type ProgressFilter =
  'all' | 'unlocked' | 'locked' | 'progress' | 'maxed'

const byName = (a: AwardProgress, b: AwardProgress) =>
  a.series.displayName.localeCompare(b.series.displayName, 'en')
function closestScore(row: AwardProgress) {
  return row.next ? row.fraction : -1
}

export function sortAwards<T extends AwardProgress>(rows: T[], mode: SortMode) {
  return [...rows].sort((a, b) => {
    if (mode === 'name') return byName(a, b)
    if (mode === 'recent') return b.recorded - a.recorded || byName(a, b)
    if (mode === 'points')
      return b.series.pointsEarned - a.series.pointsEarned || byName(a, b)
    return (
      closestScore(b) - closestScore(a) ||
      b.series.unlockedTiers - a.series.unlockedTiers ||
      byName(a, b)
    )
  })
}

export function rankClosest(rows: AwardProgress[]) {
  return sortAwards(
    rows.filter((row) => row.next && row.fraction > 0),
    'closest'
  )[0]
}

export function findAwards(
  rows: AwardProgress[],
  search: string
): AwardResult[] {
  const term = search.trim().toLowerCase()
  if (!term) return rows
  const isMatch = (text: string) => text.toLowerCase().includes(term)
  const results: AwardResult[] = []
  const numeric = /^[\d,.]+$/.test(term)
    ? Number(term.replaceAll(',', ''))
    : null
  for (const row of rows) {
    const { series } = row
    if (
      [series.displayName, series.categoryLabel, series.metricLabel].some(
        isMatch
      )
    ) {
      results.push(row)
      continue
    }
    const match =
      series.tiers.find((tier) =>
        numeric !== null
          ? tier.threshold === numeric
          : tier.displayName.toLowerCase() === term
      ) ??
      series.tiers.find(
        (tier) => isMatch(tier.displayName) || isMatch(tier.description)
      )
    if (match) results.push({ ...row, match })
  }
  return results
}

export function pendingSetup(tier: AwardTier) {
  // Six account settings plus one roster sync are currently measured.
  return !tier.unlocked && tier.key === 'app_basics_completed_8'
}

export function nextLabel(row: AwardProgress) {
  const { next, atTarget, remaining } = row
  if (!next) return 'All earned'
  if (pendingSetup(next)) return 'Only seven steps are tracked'
  return (
    number(remaining) +
    ' left' +
    (atTarget.length > 1 ? ' · ' + atTarget.length + ' awards' : '')
  )
}

export const selectClass =
  'min-h-11 min-w-0 max-w-full rounded-lg border border-(--card-border) bg-(--input-bg) px-3 text-base text-(--input-text) sm:text-sm'

export type InspectAward = (row: AwardProgress, tier?: AwardTier) => void

export function matchesProgress(row: AwardProgress, mode: ProgressFilter) {
  switch (mode) {
    case 'unlocked':
      return Boolean(row.highest)
    case 'locked':
      return !row.highest
    case 'progress':
      return Boolean(row.next && (row.highest || row.series.currentValue > 0))
    case 'maxed':
      return !row.next
    default:
      return true
  }
}

export function tierDescription(tier: AwardTier) {
  if (pendingSetup(tier))
    return 'This award isn’t available yet. Seven setup steps currently count.'
  if (tier.key === 'sweep_specialist') return 'Defeat 10 bosses in total.'
  return tier.description
}
