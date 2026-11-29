import { describe, expect, it } from 'vitest'
import { buildBossMlInsight } from '@/app/lib/ml/performance-predictor'

describe('ML Performance Predictor Service', () => {
  it('produces a historical prediction with bounded interval and confidence', () => {
    const result = buildBossMlInsight({
      bossId: 'L4-Historical-0',
      averageDamagePerHit: 120_000,
      hitCount: 22,
      averageTimeToKill: 13,
      historicalSamples: [
        { damage: 110_000, tokenUsage: 6, durationMinutes: 14 },
        { damage: 119_000, tokenUsage: 6, durationMinutes: 13 },
        { damage: 122_000, tokenUsage: 7, durationMinutes: 12 },
        { damage: 118_000, tokenUsage: 6, durationMinutes: 13 },
        { damage: 121_000, tokenUsage: 7, durationMinutes: 13 },
        { damage: 123_000, tokenUsage: 6, durationMinutes: 12 }
      ]
    })

    expect(result.source).toBe('historical')
    expect(result.prediction.basis).toBe('historical')
    expect(result.prediction.confidence).toBeGreaterThanOrEqual(70)
    expect(result.prediction.confidenceInterval[0]).toBeGreaterThanOrEqual(0)
    expect(result.prediction.confidenceInterval[1]).toBeGreaterThanOrEqual(
      result.prediction.confidenceInterval[0]
    )
  })

  it('withholds sampleBonus and keeps wide uncertainty when historical coverage is insufficient', () => {
    const result = buildBossMlInsight({
      bossId: 'M1-Sparse-0',
      averageDamagePerHit: 180_000,
      hitCount: 12,
      averageTimeToKill: 10,
      historicalSamples: [
        { damage: 170_000 },
        { damage: 180_000 },
        { damage: 190_000 }
      ]
    })

    expect(result.source).toBe('insufficient_data')
    expect(result.sampleSize).toBe(3)
    expect(result.prediction.basis).toBe('insufficient_data')
    expect(result.prediction.sampleSize).toBe(3)
    expect(result.prediction.expectedDamagePerHit).toBe(180_000)
    expect(result.prediction.confidence).toBe(20)
    expect(result.prediction.confidenceInterval[0]).toBeLessThan(180_000)
    expect(result.prediction.confidenceInterval[1]).toBeGreaterThan(180_000)
  })

  it('rejects non-finite averageDamagePerHit inputs cleanly', () => {
    for (const invalidDamage of [
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.NEGATIVE_INFINITY
    ]) {
      const result = buildBossMlInsight({
        bossId: 'L1-NonFinite-0',
        averageDamagePerHit: invalidDamage,
        hitCount: 10,
        averageTimeToKill: 12,
        historicalSamples: [
          { damage: 100_000 },
          { damage: 100_000 },
          { damage: 100_000 },
          { damage: 100_000 },
          { damage: 100_000 },
          { damage: 100_000 }
        ]
      })

      expect(result.prediction.expectedDamagePerHit).toBe(0)
      expect(result.prediction.confidenceInterval).toEqual([0, 0])
      expect(result.prediction.confidence).toBe(0)
    }
  })

  it('enforces a non-degenerate minimum uncertainty spread when sample variance is zero', () => {
    const result = buildBossMlInsight({
      bossId: 'L4-ZeroVariance-0',
      averageDamagePerHit: 100_000,
      hitCount: 18,
      averageTimeToKill: 12,
      historicalSamples: [
        { damage: 100_000, tokenUsage: 3, durationMinutes: 12 },
        { damage: 100_000, tokenUsage: 3, durationMinutes: 12 },
        { damage: 100_000, tokenUsage: 3, durationMinutes: 12 },
        { damage: 100_000, tokenUsage: 3, durationMinutes: 12 },
        { damage: 100_000, tokenUsage: 3, durationMinutes: 12 },
        { damage: 100_000, tokenUsage: 3, durationMinutes: 12 }
      ]
    })

    expect(result.source).toBe('historical')
    expect(result.prediction.expectedDamagePerHit).toBe(100_000)
    expect(result.prediction.confidenceInterval[0]).toBeLessThan(100_000)
    expect(result.prediction.confidenceInterval[1]).toBeGreaterThan(100_000)
  })

  it('returns zeroed prediction when expected damage is unavailable', () => {
    const result = buildBossMlInsight({
      bossId: 'L1-Zero-0',
      averageDamagePerHit: 0,
      hitCount: 0,
      averageTimeToKill: null,
      historicalSamples: []
    })

    expect(result.source).toBe('insufficient_data')
    expect(result.prediction.expectedDamagePerHit).toBe(0)
    expect(result.prediction.confidenceInterval).toEqual([0, 0])
    expect(result.prediction.confidence).toBe(0)
  })
})
