import {
  formatDuration,
  formatNumber,
  formatPercentage
} from '@tacticus/app-core/formatters'

export type TrendDirection =
  'unavailable' | 'improving' | 'declining' | 'stable'
type ProblemSeverity = 'low' | 'medium' | 'high'

const trendDescriptions: Record<TrendDirection, string> = {
  unavailable: 'Two measured laps are needed to show a change.',
  improving: 'The average hit went up.',
  declining: 'The average hit went down.',
  stable: 'The average hit is steady.'
}

const tokenTrendDescriptions: Record<TrendDirection, string> = {
  unavailable: 'Two measured laps are needed to show a change.',
  improving: 'Token usage is trending down',
  declining: 'Token usage is increasing',
  stable: 'Token usage is steady'
}

const durationTrendDescriptions: Record<TrendDirection, string> = {
  unavailable: 'Two measured laps are needed to show a change.',
  improving: 'Kill times are getting faster',
  declining: 'Kill times are slowing down',
  stable: 'Kill times are steady'
}

const severityDescriptions: Record<ProblemSeverity, string> = {
  high: 'Immediate attention required',
  medium: 'Review teams and efficiency',
  low: 'Healthy performance'
}

const joinLines = (lines: Array<string | null | undefined>): string =>
  lines.filter(Boolean).join('\n')

export const summaryTooltips = {
  problemBosses: (count: number) =>
    joinLines([
      'Needs attention',
      'Average hit below 60% of the target’s best hit.',
      formatNumber(count, 0) + ' in this selection.'
    ]),
  performingWell: (count: number) =>
    joinLines([
      'Performing well',
      'Average hit at least 80% of the target’s best hit. Review covers the range in between.',
      formatNumber(count, 0) + ' in this selection.'
    ]),
  averageTokens: (averageTokens: number | null) =>
    joinLines([
      'Average tokens per target',
      'All recorded tokens for the selection divided by the number of targets, across all laps.',
      averageTokens == null
        ? 'Complete token counts are unavailable.'
        : formatNumber(averageTokens, 1) + ' tokens per target.'
    ]),
  damageEfficiency: (
    averageDamage: number,
    averageEfficiencyPct: number
  ): string => {
    const efficiencyRatio = averageEfficiencyPct / 100
    const category =
      efficiencyRatio >= 0.8
        ? 'High efficiency'
        : efficiencyRatio >= 0.6
          ? 'Moderate efficiency'
          : 'Low efficiency'

    return joinLines([
      'Average damage per hit',
      'High efficiency: >=80% of max hit',
      'Moderate efficiency: 60-79% of max hit',
      'Low efficiency: <60% of max hit',
      `Current average: ${formatNumber(averageDamage, 0)} damage`,
      `Efficiency: ${formatPercentage(efficiencyRatio, 1)} (${category})`
    ])
  }
}

type BossForDamageTooltip = {
  averageDamagePerHit: number
  damageEfficiencyPct: number
  maxDamage: number
  timeTrend: TrendDirection
}

type BossForTokenTooltip = {
  tokenCount: number | null
  tokenTrend: TrendDirection
}

type BossForTimeTooltip = {
  averageTimeToKill: number | null
  lastLoopTimeToKill: number | null
  durationTrend: TrendDirection
}

type BossForDamagePerHourTooltip = {
  avgDamagePerHour: number | null
}

type BossForAnalyticsTooltip = {
  consistencyScore?: {
    rating: string
    score: number
    description: string
  }
  trendAnalysis?: {
    direction: string
    strength: string
    confidence: number
  }
  hasAnomalies?: boolean
  riskLevel?: ProblemSeverity | null
}

type BossForPriorityTooltip = {
  problemSeverity: ProblemSeverity
}

const describeEfficiency = (ratio: number): string => {
  if (ratio >= 80) return 'High efficiency (>=80% of the best hit)'
  if (ratio >= 60) return 'Moderate efficiency (60-79% of the best hit)'
  return 'Low efficiency (<60% of the best hit)'
}

const describeDamagePerHour = (damagePerHour: number): string => {
  if (damagePerHour > 1_000_000) return 'High output (>1M damage/hour)'
  if (damagePerHour > 500_000) return 'Moderate output (0.5M-1M damage/hour)'
  return 'Low output (<0.5M damage/hour)'
}

const describeRiskLevel = (severity: ProblemSeverity): string => {
  switch (severity) {
    case 'high':
      return 'High priority boss'
    case 'medium':
      return 'Medium priority boss'
    case 'low':
      return 'Low priority boss'
  }
}

export const bossMetricTooltips = {
  damageEfficiency: (boss: BossForDamageTooltip): string => {
    const ratio = boss.damageEfficiencyPct
    return joinLines([
      'Damage efficiency',
      `Average damage per hit: ${formatNumber(boss.averageDamagePerHit, 0)}`,
      `Share of max hit: ${formatPercentage(ratio / 100, 1)}`,
      describeEfficiency(ratio),
      trendDescriptions[boss.timeTrend]
    ])
  },
  tokenUsage: (boss: BossForTokenTooltip): string =>
    joinLines([
      'Token usage',
      boss.tokenCount == null
        ? 'A complete count is unavailable.'
        : formatNumber(boss.tokenCount, 0) + ' tokens across all laps.',
      tokenTrendDescriptions[boss.tokenTrend]
    ]),
  timeToKill: (boss: BossForTimeTooltip): string => {
    const average =
      boss.averageTimeToKill != null
        ? formatDuration(boss.averageTimeToKill * 60)
        : 'Not available'
    const last =
      boss.lastLoopTimeToKill != null
        ? formatDuration(boss.lastLoopTimeToKill * 60)
        : 'Not available'

    return joinLines([
      'Time to kill',
      'Measured from the first recorded attack to the last on completed laps.',
      `Average: ${average}`,
      `Most recent clear: ${last}`,
      durationTrendDescriptions[boss.durationTrend]
    ])
  },
  damagePerHour: (boss: BossForDamagePerHourTooltip): string => {
    if (boss.avgDamagePerHour == null) {
      return joinLines(['Damage per hour', 'Complete timing is unavailable.'])
    }

    return joinLines([
      'Damage per hour',
      'Counted damage on timed clears divided by their combined time.',
      `Output: ${formatNumber(boss.avgDamagePerHour, 0)} damage/hour`,
      describeDamagePerHour(boss.avgDamagePerHour)
    ])
  },
  analytics: (boss: BossForAnalyticsTooltip): string => {
    if (!boss.consistencyScore) {
      return 'Performance analytics will appear once enough data is available.'
    }

    const { consistencyScore, trendAnalysis, hasAnomalies, riskLevel } = boss

    return joinLines([
      'Performance analytics',
      `Consistency: ${consistencyScore.rating} (${consistencyScore.score}/100)`,
      consistencyScore.description,
      trendAnalysis
        ? `Trend: ${trendAnalysis.direction} (${Math.round(trendAnalysis.confidence)}% confidence)`
        : null,
      trendAnalysis ? `Trend strength: ${trendAnalysis.strength}` : null,
      hasAnomalies
        ? 'Alert: recent results look unusual'
        : 'No anomalies detected',
      riskLevel ? `Risk level: ${severityDescriptions[riskLevel]}` : null
    ])
  },
  priority: (boss: BossForPriorityTooltip): string =>
    joinLines([
      'Review priority',
      describeRiskLevel(boss.problemSeverity),
      'Based on the average hit as a share of the best hit across all laps.'
    ])
}
