import type { DamageByBossLoopResult } from '@/app/lib/data/dashboard-calculations'
import type {
  ConsistencyScore,
  PerformanceStats,
  TrendAnalysis
} from '@/app/lib/ml/types'
import { type TrendDirection } from './boss-performance-tooltips'

export type TargetFilter = 'all' | 'bosses' | 'primes'

export type DetailedLoopStat =
  DamageByBossLoopResult['detailedData'][number] & {
    lap: number
    tokenCount: number
    trend: TrendDirection
    durationMinutes: number | null
  }

export interface BossMetrics {
  name: string
  level: string
  averageDamagePerHit: number
  hitCount: number
  totalDamage: number
  maxDamage: number
  tokenCount: number | null
  rows: DetailedLoopStat[]
  damageEfficiencyPct: number // Percentage of max hit
  averageTimeToKill: number | null // Average duration in minutes (null for incomplete bosses)
  lastLoopTimeToKill: number | null // Most recent loop duration (null for incomplete bosses)
  avgDamagePerHour: number | null // Average damage per hour (null for incomplete bosses)
  timeTrend: TrendDirection
  tokenTrend: TrendDirection
  durationTrend: TrendDirection // Time-to-kill trend
  problemSeverity: 'low' | 'medium' | 'high'
  isTarget: 'boss' | 'prime' // Type of target
  encounterId: number // For sorting: 0 = main boss, 1+ = primes
  consistencyScore?: ConsistencyScore
  trendAnalysis?: TrendAnalysis
  performanceStats?: PerformanceStats
  hasAnomalies?: boolean
  riskLevel?: 'low' | 'medium' | 'high'
}
