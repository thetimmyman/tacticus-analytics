import type {
  BossDifficultyResult,
  BossPerformanceMetric,
  DamageByBossLoopResult
} from '@/app/lib/hooks/queries'
import type { StageReport } from '../boss-performance/report-laps'
import { buildBossMlInsight } from '@/app/lib/ml/performance-predictor'
import { changeDirection } from './target-laps'
import type { BossMetrics } from './boss-performance-trends-types'

export interface TargetSource {
  stage?: StageReport
  levelFilter?: string
  bossPerformanceData: BossPerformanceMetric[]
  bossTimeData?: BossDifficultyResult[]
  damageByLoopData?: DamageByBossLoopResult
}

export function targetMetrics(
  {
    stage,
    levelFilter,
    bossPerformanceData,
    bossTimeData,
    damageByLoopData
  }: TargetSource,
  displayLap: (loop: number) => number
): BossMetrics[] {
  return bossPerformanceData.map((boss): BossMetrics => {
    const bossName = boss.bossName || boss.Name || 'Unknown target'
    const encounterId = boss.encounterId ?? 0
    const isTarget = encounterId ? 'prime' : 'boss'
    const level =
      levelFilter ??
      (boss.rarity === 'Mythic' ? 'M' : 'L') + ((boss.set ?? 0) + 1)
    const measured = stage?.metrics.find(
      (item) => item.encounterId === encounterId
    )
    const history = stage
      ? stage.damage.detailedData.filter(
          (row) => row.encounterId === encounterId
        )
      : (damageByLoopData?.detailedData ?? []).filter(
          (row) =>
            row.bossName === level + ' ' + bossName &&
            Boolean(row.isPrime) === Boolean(encounterId)
        )
    history.sort((a, b) => a.loop - b.loop)
    // The season RPC counts all battle attempts but averages only positive damage.
    // The stage report counts scored hits separately from all tokens.
    const samples = history.filter((row) => row.totalDamage > 0)
    const rows = samples.map((row, index) => {
      const duration =
        row.startTime && row.endTime
          ? (Date.parse(row.endTime) - Date.parse(row.startTime)) / 60000
          : 0
      return {
        ...row,
        lap: displayLap(row.loop),
        tokenCount: measured?.tokensByLoop[row.loop] ?? row.hitCount,
        trend: changeDirection(row.avgDamage, samples[index - 1]?.avgDamage),
        durationMinutes: duration > 0 ? duration : null
      }
    })
    const matched =
      history.length > 0 &&
      history.reduce((sum, item) => sum + item.totalDamage, 0) ===
        boss.totalDamage
    const tokenCount =
      measured?.tokenCount ??
      (matched ? history.reduce((sum, item) => sum + item.hitCount, 0) : null)
    const time = bossTimeData?.find(
      (item) =>
        item.name === bossName &&
        item.rarity === boss.rarity &&
        item.set === boss.set &&
        (item.encounterId ?? 0) === encounterId
    )
    const averageTimeToKill = measured
      ? measured.averageClear
      : time && time.completedLoops > 0 && time.timeMinutes > 0
        ? time.timeMinutes
        : null
    const clears = rows.flatMap(
      (item) => measured?.clearByLoop[item.loop] ?? []
    )
    const latest = rows.at(-1),
      previous = rows.at(-2)
    const timeTrend = latest?.trend ?? 'unavailable'
    const tokenTrend = changeDirection(
      latest?.tokenCount,
      previous?.tokenCount,
      true
    )
    const durationTrend = changeDirection(clears.at(-1), clears.at(-2), true)
    // A whole-season numerator is valid only with all clears accounted for.
    const hourly =
      time &&
      time.totalLoops === time.completedLoops &&
      time.totalDamage === boss.totalDamage &&
      averageTimeToKill
        ? (time.totalDamage * 60) / (time.completedLoops * averageTimeToKill)
        : null
    const avgDamagePerHour = measured ? measured.damagePerHour : hourly
    const averageDamagePerHit = boss.avgDamage,
      hitCount = boss.hitCount
    const damageEfficiencyPct =
      boss.maxDamage > 0 ? (100 * averageDamagePerHit) / boss.maxDamage : 0
    const historicalSamples = rows.map((row) => ({
      damage: row.avgDamage,
      tokenUsage: row.tokenCount,
      loopIndex: row.loop,
      durationMinutes: row.durationMinutes
    }))
    const mlInsight = buildBossMlInsight({
      bossId: `${level}-${bossName}-${boss.encounterId ?? 0}`,
      averageDamagePerHit,
      hitCount,
      averageTimeToKill,
      historicalSamples
    })

    const enhancedMetrics =
      mlInsight.source === 'insufficient_data' ||
      mlInsight.source === 'fallback'
        ? {}
        : {
            consistencyScore: mlInsight.consistencyScore,
            trendAnalysis: mlInsight.trendAnalysis,
            performanceStats: mlInsight.performanceStats,
            hasAnomalies: mlInsight.hasAnomalies,
            riskLevel: mlInsight.riskLevel
          }

    return {
      name: bossName,
      level,
      encounterId,
      isTarget,
      rows,
      averageDamagePerHit,
      hitCount,
      tokenCount,
      totalDamage: boss.totalDamage,
      maxDamage: boss.maxDamage,
      damageEfficiencyPct,
      averageTimeToKill,
      lastLoopTimeToKill: measured?.lastClear ?? null,
      avgDamagePerHour,
      timeTrend,
      tokenTrend,
      durationTrend,
      problemSeverity:
        damageEfficiencyPct < 60
          ? 'high'
          : damageEfficiencyPct < 80
            ? 'medium'
            : 'low',
      ...enhancedMetrics
    }
  })
}
