import { analyzeBossPerformanceAnomalies } from '@/app/lib/ml/anomaly-detection'
import type { BossAnomalyInput, BossMlInsight } from '@/app/lib/ml/types'

const MIN_RELATIVE_STD = 0.05

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function emptyPrediction(
  anomalyInsight: ReturnType<typeof analyzeBossPerformanceAnomalies>
): BossMlInsight {
  return {
    ...anomalyInsight,
    prediction: {
      expectedDamagePerHit: 0,
      confidenceInterval: [0, 0],
      confidence: 0,
      basis: anomalyInsight.source,
      sampleSize: anomalyInsight.sampleSize
    }
  }
}

export function buildBossMlInsight(input: BossAnomalyInput): BossMlInsight {
  const anomalyInsight = analyzeBossPerformanceAnomalies(input)
  if (!Number.isFinite(input.averageDamagePerHit)) {
    return emptyPrediction(anomalyInsight)
  }

  const mean =
    input.averageDamagePerHit > 0
      ? input.averageDamagePerHit
      : (anomalyInsight.performanceStats?.mean ?? 0)

  if (!Number.isFinite(mean) || mean <= 0) {
    return emptyPrediction(anomalyInsight)
  }

  const statsStd = anomalyInsight.performanceStats?.standardDeviation
  const rawStandardDeviation =
    typeof statsStd === 'number' && Number.isFinite(statsStd)
      ? statsStd
      : mean * 0.15
  // Keep a minimum relative spread when historical variance is zero so CIs stay non-degenerate.
  const standardDeviation = Math.max(
    rawStandardDeviation,
    mean * MIN_RELATIVE_STD
  )
  const spreadMultiplier =
    anomalyInsight.source === 'historical'
      ? 1.5
      : anomalyInsight.source === 'fallback'
        ? 2
        : 2.5

  const lowerBound = Math.max(0, mean - standardDeviation * spreadMultiplier)
  const upperBound = Math.max(
    lowerBound,
    mean + standardDeviation * spreadMultiplier
  )

  const baseConfidence =
    anomalyInsight.source === 'historical'
      ? 70
      : anomalyInsight.source === 'fallback'
        ? 45
        : 20
  const sampleBonus =
    anomalyInsight.source === 'historical'
      ? Math.min(20, anomalyInsight.sampleSize)
      : 0
  const confidence = clamp(Math.round(baseConfidence + sampleBonus), 0, 95)

  return {
    ...anomalyInsight,
    prediction: {
      expectedDamagePerHit: mean,
      confidenceInterval: [Math.floor(lowerBound), Math.ceil(upperBound)],
      confidence,
      basis: anomalyInsight.source,
      sampleSize: anomalyInsight.sampleSize
    }
  }
}
