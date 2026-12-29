import { describe, expect, it } from 'vitest'
import { analyzeBossPerformanceAnomalies } from '@/app/lib/ml/anomaly-detection'

describe('ML Anomaly Detection Service', () => {
  it('keeps tied and missing loops stable without reordering the caller history', () => {
    const historicalSamples = [
      { damage: 100 },
      { damage: 110, loopIndex: 2 },
      { damage: 100, loopIndex: 1 },
      { damage: 90, loopIndex: 2 },
      { damage: 100, loopIndex: NaN },
      { damage: 500 },
      { damage: 200, durationMinutes: 0 }
    ]
    const original = [...historicalSamples]
    const input = {
      bossId: 'example',
      averageDamagePerHit: 100,
      hitCount: 6,
      averageTimeToKill: null
    }
    const result = analyzeBossPerformanceAnomalies({
      ...input,
      historicalSamples
    })
    expect(result).toMatchObject({ sampleSize: 6, hasAnomalies: true })
    expect(result).toEqual(
      analyzeBossPerformanceAnomalies({
        ...input,
        historicalSamples: [100, 110, 90, 100, 100, 500].map((damage) => ({
          damage
        }))
      })
    )
    expect(historicalSamples).toEqual(original)
  })

  it('prefers historical samples when enough valid data exists', () => {
    const result = analyzeBossPerformanceAnomalies({
      bossId: 'L1-Mortarion-0',
      averageDamagePerHit: 100_000,
      hitCount: 24,
      averageTimeToKill: 14,
      historicalSamples: [
        { damage: 96_000, tokenUsage: 6, durationMinutes: 14 },
        { damage: 101_000, tokenUsage: 7, durationMinutes: 13 },
        { damage: 98_000, tokenUsage: 6, durationMinutes: 15 },
        { damage: 103_000, tokenUsage: 7, durationMinutes: 14 },
        { damage: 99_000, tokenUsage: 6, durationMinutes: 14 },
        { damage: 100_500, tokenUsage: 6, durationMinutes: 14 }
      ]
    })

    expect(result.source).toBe('historical')
    expect(result.sampleSize).toBeGreaterThanOrEqual(6)
    expect(result.consistencyScore?.score).toBeGreaterThan(0)
    expect(result.trendAnalysis).toBeDefined()
    expect(result.performanceStats).toBeDefined()
  })

  it('returns insufficient_data without synthesizing fallback points when historical loops are sparse', () => {
    const result = analyzeBossPerformanceAnomalies({
      bossId: 'M3-Szarekh-1',
      averageDamagePerHit: 210_000,
      hitCount: 18,
      averageTimeToKill: 11,
      historicalSamples: [{ damage: 200_000 }, { damage: 215_000 }]
    })

    expect(result).toEqual({
      sampleSize: 2,
      source: 'insufficient_data'
    })
  })

  it('returns insufficient_data for low-hit cold starts', () => {
    const result = analyzeBossPerformanceAnomalies({
      bossId: 'L2-ColdStart-0',
      averageDamagePerHit: 50_000,
      hitCount: 3,
      averageTimeToKill: null,
      historicalSamples: []
    })

    expect(result.source).toBe('insufficient_data')
    expect(result.sampleSize).toBe(0)
    expect(result.consistencyScore).toBeUndefined()
    expect(result.performanceStats).toBeUndefined()
    expect(result.trendAnalysis).toBeUndefined()
  })

  it('sorts historical samples chronologically by loopIndex before trend and anomaly checks', () => {
    const shuffled = analyzeBossPerformanceAnomalies({
      bossId: 'L3-OutOfOrder-0',
      averageDamagePerHit: 120_000,
      hitCount: 36,
      averageTimeToKill: 14,
      historicalSamples: [
        { damage: 500_000, tokenUsage: 6, durationMinutes: 14, loopIndex: 5 },
        { damage: 100_000, tokenUsage: 6, durationMinutes: 14, loopIndex: 2 },
        { damage: 100_000, tokenUsage: 6, durationMinutes: 14, loopIndex: 0 },
        { damage: 100_000, tokenUsage: 6, durationMinutes: 14, loopIndex: 4 },
        { damage: 100_000, tokenUsage: 6, durationMinutes: 14, loopIndex: 1 },
        { damage: 100_000, tokenUsage: 6, durationMinutes: 14, loopIndex: 3 }
      ]
    })

    expect(shuffled.source).toBe('historical')
    expect(shuffled.hasAnomalies).toBe(true)
    expect(shuffled.trendAnalysis?.direction).toBe('improving')
  })

  it('filters invalid historical rows atomically without leaking partial series values', () => {
    const result = analyzeBossPerformanceAnomalies({
      bossId: 'L5-InvalidRows-0',
      averageDamagePerHit: 100_000,
      hitCount: 24,
      averageTimeToKill: 15,
      historicalSamples: [
        { damage: 100_000, tokenUsage: 5, durationMinutes: 14, loopIndex: 0 },
        {
          damage: Number.NaN,
          tokenUsage: 20,
          durationMinutes: 99,
          loopIndex: 1
        },
        { damage: -1, tokenUsage: 40, durationMinutes: 99, loopIndex: 2 },
        {
          damage: 100_000,
          tokenUsage: Number.NaN,
          durationMinutes: 20,
          loopIndex: 3
        },
        { damage: 100_000, tokenUsage: 5, durationMinutes: 14, loopIndex: 4 },
        { damage: 100_000, tokenUsage: 5, durationMinutes: 14, loopIndex: 5 },
        { damage: 100_000, tokenUsage: 5, durationMinutes: 14, loopIndex: 6 },
        { damage: 100_000, tokenUsage: 5, durationMinutes: 14, loopIndex: 7 },
        { damage: 100_000, tokenUsage: 5, durationMinutes: 14, loopIndex: 8 }
      ]
    })

    expect(result.source).toBe('historical')
    expect(result.sampleSize).toBe(6)
    expect(result.riskLevel).toBe('low')
    expect(result.hasAnomalies).toBe(false)
  })

  it('computes trendAnalysis strictly on damageValues without mixing token polarity', () => {
    const improvingBoss = analyzeBossPerformanceAnomalies({
      bossId: 'L4-Improving-0',
      averageDamagePerHit: 105_000,
      hitCount: 52,
      averageTimeToKill: 12,
      historicalSamples: [
        { damage: 80_000, tokenUsage: 12, durationMinutes: 14, loopIndex: 0 },
        { damage: 90_000, tokenUsage: 10, durationMinutes: 13, loopIndex: 1 },
        { damage: 100_000, tokenUsage: 9, durationMinutes: 12, loopIndex: 2 },
        { damage: 110_000, tokenUsage: 8, durationMinutes: 12, loopIndex: 3 },
        { damage: 120_000, tokenUsage: 7, durationMinutes: 11, loopIndex: 4 },
        { damage: 130_000, tokenUsage: 6, durationMinutes: 10, loopIndex: 5 }
      ]
    })

    expect(improvingBoss.trendAnalysis?.direction).toBe('improving')
    expect(improvingBoss.riskLevel).toBe('low')

    const decliningBoss = analyzeBossPerformanceAnomalies({
      bossId: 'L4-Declining-0',
      averageDamagePerHit: 105_000,
      hitCount: 52,
      averageTimeToKill: 16,
      historicalSamples: [
        { damage: 130_000, tokenUsage: 6, durationMinutes: 12, loopIndex: 0 },
        { damage: 120_000, tokenUsage: 7, durationMinutes: 13, loopIndex: 1 },
        { damage: 110_000, tokenUsage: 8, durationMinutes: 14, loopIndex: 2 },
        { damage: 100_000, tokenUsage: 9, durationMinutes: 15, loopIndex: 3 },
        { damage: 90_000, tokenUsage: 10, durationMinutes: 16, loopIndex: 4 },
        { damage: 80_000, tokenUsage: 12, durationMinutes: 17, loopIndex: 5 }
      ]
    })

    expect(decliningBoss.trendAnalysis?.direction).toBe('declining')
    expect(decliningBoss.riskLevel).toBe('high')
  })

  it('propagates anomalyThreshold into risk evaluation so hasAnomalies and riskLevel agree', () => {
    const baseInput = {
      bossId: 'L3-Threshold-0',
      averageDamagePerHit: 100_000,
      hitCount: 30,
      averageTimeToKill: 12,
      minSampleSize: 5,
      historicalSamples: [
        { damage: 98, tokenUsage: 5, durationMinutes: 12, loopIndex: 0 },
        { damage: 100, tokenUsage: 5, durationMinutes: 12, loopIndex: 1 },
        { damage: 99, tokenUsage: 5, durationMinutes: 12, loopIndex: 2 },
        { damage: 101, tokenUsage: 5, durationMinutes: 12, loopIndex: 3 },
        { damage: 102, tokenUsage: 5, durationMinutes: 12, loopIndex: 4 }
      ]
    }

    const defaultResult = analyzeBossPerformanceAnomalies(baseInput)
    expect(defaultResult.hasAnomalies).toBe(false)
    expect(defaultResult.riskLevel).toBe('low')

    const strictResult = analyzeBossPerformanceAnomalies({
      ...baseInput,
      anomalyThreshold: 1.5
    })
    expect(strictResult.hasAnomalies).toBe(true)
    expect(strictResult.riskLevel).toBe('medium')
  })
})
