import type { PreparedPerformanceSummary } from './types'

export type TargetScores = ReadonlyMap<string, { weightedScore: number | null }>

export function displayResult(
  row: PreparedPerformanceSummary,
  target: boolean,
  targets?: TargetScores
) {
  const value = row.performanceValue
  if (!Number.isFinite(value)) return null
  if (!target) return Number(value.toFixed(1))
  // The shared calculation keeps unscored entries in the list with a zero.
  // A measured zero remains a score when the aggregate has a denominator.
  const metric = targets?.get(row.playerId ?? '')
  if (metric ? metric.weightedScore == null : value <= 0) return null
  return Number(value.toFixed(2))
}

export function signed(value: number) {
  if (!Number.isFinite(value)) return '—'
  const rounded = Number(value.toFixed(1))
  return (rounded > 0 ? '+' : '') + rounded + '%'
}

export function scoreLabel(value: number | null, target: boolean) {
  return value == null ? '—' : target ? value.toFixed(2) : signed(value)
}

export function targetBand(value: number | null) {
  if (value == null)
    return { label: 'insufficient data', color: 'bg-(--card-border)' }
  if (value > 1.1)
    return { label: 'well above target', color: 'bg-emerald-400' }
  if (value > 1) return { label: 'above target', color: 'bg-accent-wh40k' }
  if (value === 1) return { label: 'on target', color: 'bg-accent-wh40k' }
  if (value >= 0.95) return { label: 'near target', color: 'bg-yellow-400' }
  if (value >= 0.9) return { label: 'below target', color: 'bg-orange-400' }
  if (value >= 0.85)
    return { label: 'well below target', color: 'bg-red-500/80' }
  return { label: 'far below target', color: 'bg-red-600' }
}
