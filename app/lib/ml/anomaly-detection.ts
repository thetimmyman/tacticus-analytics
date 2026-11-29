import {
  analyzeTrend,
  calculateConsistencyScore,
  calculateStats,
  detectAnomalies,
  generatePerformanceInsights
} from '@/app/lib/analytics/performance-utils'
import type {
  BossAnomalyInput,
  BossAnomalyResult,
  BossHistoricalSample
} from '@/app/lib/ml/types'

const DEFAULT_MIN_SAMPLE_SIZE = 6
const DEFAULT_ANOMALY_THRESHOLD = 2

type Series = {
  damageValues: number[]
  tokenUsage: number[]
  timeToKill: number[]
}

function isPositiveNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function sortHistoricalSamplesChronologically(
  samples: BossHistoricalSample[]
): BossHistoricalSample[] {
  return samples
    .map((sample, index) => ({ sample, index }))
    .sort((a, b) => {
      const aHasLoop = isFiniteNumber(a.sample.loopIndex)
      const bHasLoop = isFiniteNumber(b.sample.loopIndex)
      if (aHasLoop && bHasLoop) {
        return a.sample.loopIndex! - b.sample.loopIndex! || a.index - b.index
      }
      if (aHasLoop !== bHasLoop) {
        return aHasLoop ? -1 : 1
      }
      return a.index - b.index
    })
    .map((entry) => entry.sample)
}

function extractHistoricalSeries(samples: BossHistoricalSample[]): Series {
  const ordered = sortHistoricalSamplesChronologically(samples)
  const damageValues: number[] = []
  const tokenUsage: number[] = []
  const timeToKill: number[] = []

  for (const sample of ordered) {
    if (!isPositiveNumber(sample.damage)) continue
    if (
      sample.tokenUsage !== undefined &&
      !isPositiveNumber(sample.tokenUsage)
    ) {
      continue
    }
    if (
      sample.durationMinutes !== undefined &&
      sample.durationMinutes !== null &&
      !isPositiveNumber(sample.durationMinutes)
    ) {
      continue
    }

    damageValues.push(sample.damage)
    if (sample.tokenUsage !== undefined) {
      tokenUsage.push(sample.tokenUsage)
    }
    if (
      sample.durationMinutes !== undefined &&
      sample.durationMinutes !== null
    ) {
      timeToKill.push(sample.durationMinutes)
    }
  }

  return { damageValues, tokenUsage, timeToKill }
}

export function analyzeBossPerformanceAnomalies(
  input: BossAnomalyInput
): BossAnomalyResult {
  const minSampleSize = isPositiveNumber(input.minSampleSize)
    ? Math.floor(input.minSampleSize)
    : DEFAULT_MIN_SAMPLE_SIZE
  const historicalSeries = extractHistoricalSeries(
    input.historicalSamples ?? []
  )

  if (historicalSeries.damageValues.length < minSampleSize) {
    return {
      sampleSize: historicalSeries.damageValues.length,
      source: 'insufficient_data'
    }
  }

  const series = historicalSeries
  const safeTokenUsage =
    series.tokenUsage.length > 0
      ? series.tokenUsage
      : [Math.max(1, isFiniteNumber(input.hitCount) ? input.hitCount : 1)]
  const safeTimeToKill =
    series.timeToKill.length > 0
      ? series.timeToKill
      : isPositiveNumber(input.averageTimeToKill)
        ? [input.averageTimeToKill]
        : []

  const anomalyThreshold = input.anomalyThreshold ?? DEFAULT_ANOMALY_THRESHOLD
  const anomalyResult = detectAnomalies(series.damageValues, anomalyThreshold)
  const risk = generatePerformanceInsights({
    damageValues: series.damageValues,
    tokenUsage: safeTokenUsage,
    timeToKill: safeTimeToKill,
    anomalyThreshold
  })

  return {
    consistencyScore: calculateConsistencyScore(series.damageValues),
    trendAnalysis: analyzeTrend(series.damageValues),
    performanceStats: calculateStats(series.damageValues),
    hasAnomalies: anomalyResult.isCurrentAnomaly,
    riskLevel: risk.riskLevel,
    sampleSize: series.damageValues.length,
    source: 'historical'
  }
}
