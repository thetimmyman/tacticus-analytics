export interface PerformanceStats {
  mean: number
  median: number
  standardDeviation: number
  variance: number
  coefficient_of_variation: number
}

export interface TrendAnalysis {
  direction: 'improving' | 'declining' | 'stable'
  strength: 'weak' | 'moderate' | 'strong'
  confidence: number
  changeRate: number
}

export interface ConsistencyScore {
  score: number // 0-100, higher is more consistent
  rating: 'excellent' | 'good' | 'fair' | 'poor'
  description: string
}

export function calculateStats(values: number[]): PerformanceStats {
  if (values.length === 0) {
    return {
      mean: 0,
      median: 0,
      standardDeviation: 0,
      variance: 0,
      coefficient_of_variation: 0
    }
  }

  const sorted = [...values].sort((a, b) => a - b)
  const mean = values.reduce((sum, val) => sum + val, 0) / values.length

  const midIndex = Math.floor(sorted.length / 2)
  const midHigh = sorted[midIndex] ?? 0
  const midLow = sorted[midIndex - 1] ?? midHigh
  const median = sorted.length % 2 === 0 ? (midLow + midHigh) / 2 : midHigh

  const variance =
    values.reduce((sum, val) => sum + Math.pow(val - mean, 2), 0) /
    values.length
  const standardDeviation = Math.sqrt(variance)
  const coefficient_of_variation =
    mean > 0 ? (standardDeviation / mean) * 100 : 0

  return {
    mean,
    median,
    standardDeviation,
    variance,
    coefficient_of_variation
  }
}

export function analyzeTrend(
  values: number[],
  timePoints?: number[]
): TrendAnalysis {
  if (values.length < 2) {
    return {
      direction: 'stable',
      strength: 'weak',
      confidence: 0,
      changeRate: 0
    }
  }

  const x =
    timePoints && timePoints.length === values.length
      ? timePoints
      : values.map((_, i) => i)
  const n = values.length

  const sumX = x.reduce((sum, val) => sum + val, 0)
  const sumY = values.reduce((sum, val) => sum + val, 0)
  const meanX = sumX / n
  const meanY = sumY / n

  let ssX = 0
  let ssY = 0
  let sxy = 0
  for (let i = 0; i < n; i += 1) {
    const dx = x[i]! - meanX
    const dy = values[i]! - meanY
    ssX += dx * dx
    ssY += dy * dy
    sxy += dx * dy
  }

  if (ssX === 0 || !Number.isFinite(ssX) || !Number.isFinite(sxy)) {
    return {
      direction: 'stable',
      strength: 'weak',
      confidence: 0,
      changeRate: 0
    }
  }

  const slope = sxy / ssX
  if (!Number.isFinite(slope)) {
    return {
      direction: 'stable',
      strength: 'weak',
      confidence: 0,
      changeRate: 0
    }
  }

  const changeRate = slope
  const denomX = Math.sqrt(ssX)
  const denomY = Math.sqrt(ssY)
  const correlation = denomX > 0 && denomY > 0 ? sxy / (denomX * denomY) : 0
  const rawConfidence = Math.min(100, Math.abs(correlation) * 100)
  // Two points have zero residual degrees of freedom, so cap certainty below moderate/strong.
  const confidence = n === 2 ? Math.min(rawConfidence, 25) : rawConfidence

  const absMeanY = Math.abs(meanY)
  const slopeDeadzone = absMeanY > 0 ? absMeanY * 0.01 : 0.1

  let direction: 'improving' | 'declining' | 'stable'
  if (Math.abs(slope) < slopeDeadzone) {
    direction = 'stable'
  } else if (slope > 0) {
    direction = 'improving'
  } else {
    direction = 'declining'
  }

  let strength: 'weak' | 'moderate' | 'strong'
  if (confidence < 30) {
    strength = 'weak'
  } else if (confidence < 70) {
    strength = 'moderate'
  } else {
    strength = 'strong'
  }

  return {
    direction,
    strength,
    confidence,
    changeRate
  }
}

export function calculateConsistencyScore(values: number[]): ConsistencyScore {
  return consistencyFromStats(calculateStats(values), values.length)
}

function consistencyFromStats(
  stats: PerformanceStats,
  count: number
): ConsistencyScore {
  if (count === 0) {
    return {
      score: 0,
      rating: 'poor',
      description: 'No data available'
    }
  }

  // Inverted coefficient of variation: higher score = more consistent.
  let score = Math.max(0, 100 - stats.coefficient_of_variation)

  if (count < 5) {
    score = score * 0.8
  }

  let rating: 'excellent' | 'good' | 'fair' | 'poor'
  let description: string

  if (score >= 85) {
    rating = 'excellent'
    description = 'Very consistent performance with minimal variation'
  } else if (score >= 70) {
    rating = 'good'
    description = 'Good consistency with occasional variation'
  } else if (score >= 50) {
    rating = 'fair'
    description = 'Moderate consistency with noticeable variation'
  } else {
    rating = 'poor'
    description = 'High variation, inconsistent performance'
  }

  return {
    score: Math.round(score),
    rating,
    description
  }
}

// Evaluate one point against its peers in input order. Keep the two passes
// separate to preserve rounding near the strict sample-deviation threshold.
function isOutlierAt(values: number[], index: number, threshold: number) {
  const value = values[index]!
  if (
    values.length < 3 ||
    !Number.isFinite(threshold) ||
    !Number.isFinite(value)
  )
    return false

  let sum = 0
  const first = values[index === 0 ? 1 : 0]!
  let equal = true
  for (let j = 0; j < values.length; j++) {
    if (j === index) continue
    const candidate = values[j]!
    if (!Number.isFinite(candidate)) return false
    if (candidate !== first) equal = false
    sum += candidate
  }
  if (equal) return value !== first

  const count = values.length - 1
  const mean = sum / count
  let squaredDiffSum = 0
  for (let j = 0; j < values.length; j++) {
    if (j === index) continue
    const diff = values[j]! - mean
    squaredDiffSum += diff * diff
  }
  const std = Math.sqrt(squaredDiffSum / (count - 1))
  return std === 0 ? value !== mean : Math.abs(value - mean) / std > threshold
}

export function detectAnomalies(
  values: number[],
  threshold: number = 2
): {
  outliers: number[]
  outlierIndices: number[]
  isCurrentAnomaly: boolean
} {
  if (values.length < 3 || !Number.isFinite(threshold)) {
    return {
      outliers: [],
      outlierIndices: [],
      isCurrentAnomaly: false
    }
  }

  const outliers: number[] = []
  const outlierIndices: number[] = []
  for (let index = 0; index < values.length; index++) {
    if (isOutlierAt(values, index, threshold)) {
      outliers.push(values[index]!)
      outlierIndices.push(index)
    }
  }
  const isCurrentAnomaly = outlierIndices.includes(values.length - 1)

  return {
    outliers,
    outlierIndices,
    isCurrentAnomaly
  }
}

export function calculateOptimalUsageTiming(
  usageHistory: Array<{
    timestamp: Date
    tokensUsed: number
    efficiency: number
  }>
): {
  optimalHour: number
  confidence: number
  reasoning: string
} {
  if (usageHistory.length < 5) {
    return {
      optimalHour: 12, // Default to noon
      confidence: 0,
      reasoning: 'Insufficient historical data for optimization'
    }
  }

  const hourlyStats: Record<number, { efficiency: number[]; count: number }> =
    {}

  usageHistory.forEach((entry) => {
    const hour = entry.timestamp.getHours()
    if (!hourlyStats[hour]) {
      hourlyStats[hour] = { efficiency: [], count: 0 }
    }
    hourlyStats[hour].efficiency.push(entry.efficiency)
    hourlyStats[hour].count++
  })

  let bestHour = 12
  let bestEfficiency = 0
  let confidence = 0

  Object.entries(hourlyStats).forEach(([hour, stats]) => {
    if (stats.count >= 2) {
      const avgEfficiency =
        stats.efficiency.reduce((sum, val) => sum + val, 0) /
        stats.efficiency.length
      if (avgEfficiency > bestEfficiency) {
        bestEfficiency = avgEfficiency
        bestHour = parseInt(hour)
        confidence = Math.min(100, (stats.count / usageHistory.length) * 100)
      }
    }
  })

  const reasoning =
    confidence > 50
      ? `Based on ${hourlyStats[bestHour]?.count || 0} historical uses at ${bestHour}:00`
      : 'Limited data - using statistical best guess'

  return {
    optimalHour: bestHour,
    confidence,
    reasoning
  }
}

interface PerformanceHistory {
  damageValues: number[]
  tokenUsage: number[]
  anomalyThreshold?: number
}

export function analyzePerformanceRisk({
  damageValues,
  tokenUsage,
  anomalyThreshold = 2
}: PerformanceHistory) {
  const performanceStats = calculateStats(damageValues)
  const consistencyScore = consistencyFromStats(
    performanceStats,
    damageValues.length
  )
  const hasAnomalies = isOutlierAt(
    damageValues,
    damageValues.length - 1,
    anomalyThreshold
  )
  const tokenTrend = analyzeTrend(tokenUsage)
  let riskLevel: 'low' | 'medium' | 'high' = 'low'
  if (tokenTrend.direction === 'improving' && tokenTrend.confidence > 70) {
    riskLevel = 'high'
  } else if (consistencyScore.score < 50 || hasAnomalies) {
    riskLevel = 'medium'
  }
  return {
    performanceStats,
    consistencyScore,
    hasAnomalies,
    tokenTrend,
    riskLevel
  }
}

export function generatePerformanceInsights(
  data: PerformanceHistory & { timeToKill: number[] }
): {
  insights: string[]
  recommendations: string[]
  riskLevel: 'low' | 'medium' | 'high'
} {
  const insights: string[] = []
  const recommendations: string[] = []

  const {
    consistencyScore: damageConsistency,
    tokenTrend: rawTokenTrend,
    hasAnomalies,
    riskLevel
  } = analyzePerformanceRisk(data)
  insights.push(
    `Damage consistency: ${damageConsistency.rating} (${damageConsistency.score}/100)`
  )

  if (damageConsistency.score < 70) {
    recommendations.push(
      'Consider standardizing team compositions for more consistent damage output'
    )
  }

  // Lower token count is better, so invert raw slope direction for token efficiency.
  const tokenTrendDirection: TrendAnalysis['direction'] =
    rawTokenTrend.direction === 'improving'
      ? 'declining'
      : rawTokenTrend.direction === 'declining'
        ? 'improving'
        : 'stable'
  const isTokenUsageIncreasing = rawTokenTrend.direction === 'improving'

  insights.push(
    `Token usage trend: ${tokenTrendDirection} (${rawTokenTrend.confidence.toFixed(0)}% confidence)`
  )

  if (isTokenUsageIncreasing && rawTokenTrend.confidence > 60) {
    recommendations.push(
      'Token usage is increasing - review team strength and strategy'
    )
  }

  const timeStats = calculateStats(data.timeToKill)
  if (timeStats.mean > 20) {
    insights.push('Kill times are above optimal range (>20 minutes)')
    recommendations.push(
      'Focus on improving damage output or team coordination'
    )
  }

  if (hasAnomalies) {
    insights.push('Recent performance shows unusual pattern')
    recommendations.push(
      'Investigate recent changes in team composition or strategy'
    )
  }

  return {
    insights,
    recommendations,
    riskLevel
  }
}
