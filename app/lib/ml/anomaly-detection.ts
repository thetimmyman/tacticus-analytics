import {
  analyzeTrend,
  analyzePerformanceRisk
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
  // Dashboard rows are already chronological. Only copy and stable-sort
  // unordered inputs, keeping missing loops last and ties in arrival order.
  const loop = (sample: BossHistoricalSample) =>
    isFiniteNumber(sample.loopIndex) ? sample.loopIndex : Infinity
  for (let i = 1; i < samples.length; i++) {
    if (loop(samples[i - 1]!) > loop(samples[i]!)) {
      return [...samples].sort((a, b) => loop(a) - loop(b))
    }
  }
  return samples
}

function extractHistoricalSeries(samples: BossHistoricalSample[]): Series {
  const ordered = sortHistoricalSamplesChronologically(samples)
  const damageValues: number[] = []
  const tokenUsage: number[] = []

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
  }

  return { damageValues, tokenUsage }
}

export function analyzeBossPerformanceAnomalies(
  input: BossAnomalyInput
): BossAnomalyResult {
  const minSampleSize = isPositiveNumber(input.minSampleSize)
    ? Math.floor(input.minSampleSize)
    : DEFAULT_MIN_SAMPLE_SIZE
  const series = extractHistoricalSeries(input.historicalSamples ?? [])

  if (series.damageValues.length < minSampleSize) {
    return {
      sampleSize: series.damageValues.length,
      source: 'insufficient_data'
    }
  }

  const safeTokenUsage =
    series.tokenUsage.length > 0
      ? series.tokenUsage
      : [Math.max(1, isFiniteNumber(input.hitCount) ? input.hitCount : 1)]
  const anomalyThreshold = input.anomalyThreshold ?? DEFAULT_ANOMALY_THRESHOLD
  const risk = analyzePerformanceRisk({
    damageValues: series.damageValues,
    tokenUsage: safeTokenUsage,
    anomalyThreshold
  })

  return {
    consistencyScore: risk.consistencyScore,
    trendAnalysis: analyzeTrend(series.damageValues),
    performanceStats: risk.performanceStats,
    hasAnomalies: risk.hasAnomalies,
    riskLevel: risk.riskLevel,
    sampleSize: series.damageValues.length,
    source: 'historical'
  }
}
