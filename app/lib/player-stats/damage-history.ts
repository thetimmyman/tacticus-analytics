import {
  calculateCAGR,
  calculateLinearRegression,
  seasonNumberX
} from '@/app/lib/utils/trend-analysis'

export interface SeasonPerformance {
  season: string
  boss_type: string
  avg_damage: number
  total_damage: number
  total_attacks: number
  best_damage: number
}

export interface SeasonSummary {
  season: string
  total_damage: number
  total_attacks: number
  avg_damage_per_attack: number
  bosses_fought: number
  best_boss: string | null
  best_boss_damage: number
}

export interface TrendData {
  direction: 'improving' | 'declining' | 'stable'
  change_pct: number
  cagr: number
  cagr_periods: number
  regression_r2: number
  trendline_points: number[]
  has_enough_data: boolean
}

export interface HistoryResponse {
  player_name: string
  guild_code: string
  seasons: SeasonSummary[]
  boss_breakdown: SeasonPerformance[]
  trends: TrendData
}

/** Input is newest first. Return fitted points oldest first, in chart order. */
export function damageHistoryTrends(seasons: SeasonSummary[]): TrendData {
  const [latest, prior] = seasons
  const change =
    latest && prior && prior.avg_damage_per_attack > 0
      ? ((latest.avg_damage_per_attack - prior.avg_damage_per_attack) /
          prior.avg_damage_per_attack) *
        100
      : 0
  const sorted = [...seasons].reverse()
  const numeric = sorted.every((row) => seasonNumberX(row) != null)
  const points = sorted.map((row, i) => ({
    x: numeric ? (seasonNumberX(row) ?? i) : i,
    y: row.avg_damage_per_attack
  }))
  const first = points[0]
  const last = points.at(-1)
  const periods = first && last ? last.x - first.x : 0
  const growth = first && last ? calculateCAGR(first.y, last.y, periods) : null
  const fit = calculateLinearRegression(points)
  const predicted = points.map((point) => point.x * fit.slope + fit.intercept)
  const mean =
    points.reduce((sum, point) => sum + point.y, 0) / Math.max(1, points.length)
  const variance = points.reduce((sum, point) => sum + (point.y - mean) ** 2, 0)
  const error = points.reduce(
    (sum, point, i) => sum + (point.y - (predicted[i] ?? 0)) ** 2,
    0
  )
  return {
    direction: change > 5 ? 'improving' : change < -5 ? 'declining' : 'stable',
    change_pct: Math.round(change * 10) / 10,
    cagr: growth === null ? 0 : Math.round(growth * 10) / 10,
    cagr_periods: growth === null ? 0 : periods,
    regression_r2:
      variance > 0 ? Math.round((1 - error / variance) * 100) / 100 : 0,
    trendline_points: points.length > 1 ? predicted.map(Math.round) : [],
    has_enough_data: points.length >= 3
  }
}
