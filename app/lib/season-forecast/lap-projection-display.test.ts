import { describe, it, expect } from 'vitest'
import {
  displayFinishLap,
  finishProgress,
  finishFromRotationSim,
  finishIsStale,
  mergeLapProjection
} from '@/app/lib/season-forecast/lap-projection-display'
import { lapFeasibilityTone } from '@/app/lib/season-forecast/boss-feasibility-math'
import type { SeasonForecastLapProjection } from '@/app/lib/season-forecast/forecast-service'
import type { SeasonOutlookProjection } from '@/app/lib/season-forecast/season-outlook-reduce'

function lp(
  over: Partial<SeasonForecastLapProjection> = {}
): SeasonForecastLapProjection {
  return {
    current_lap: 4,
    tokens_into_current_lap: 6,
    projected_lap_cost: 10,
    basis: 'last_n_laps',
    n: 2,
    projected_finish_lap: 4,
    projected_finish_pct: 0.6,
    confidence: 'medium',
    ...over
  }
}

function outlook(
  over: Partial<SeasonOutlookProjection> = {}
): SeasonOutlookProjection {
  return {
    guildCode: 'ABCD',
    season: 105,
    generatedAt: '2026-06-19T00:00:00.000Z',
    secondsRemaining: 8 * 24 * 3600,
    memberCount: 30,
    seasonMaxTokensPerPlayer: 28,
    seasonBudget: 840,
    tokensUsed: 190,
    tokensRemaining: 650,
    projectedWaste: 120,
    playersAtCapRisk: 4,
    projectedForwardSpend: 530,
    finish: {
      stageCode: 'C4',
      bossName: 'Screamer Killer',
      loopIndex: 5,
      pctIntoFinalStage: 0.42,
      bossesDefeatedForward: 12
    },
    confidence: 'high',
    ...over
  }
}

describe('displayFinishLap', () => {
  it('clamps the shortfall (finish_lap = cur-1) up to the current lap', () => {
    expect(
      displayFinishLap(lp({ current_lap: 4, projected_finish_lap: 3 }))
    ).toBe(4)
  })
  it('passes through finish_lap when it equals the current lap', () => {
    expect(
      displayFinishLap(lp({ current_lap: 4, projected_finish_lap: 4 }))
    ).toBe(4)
  })
  it('passes through a finish ahead of the current lap', () => {
    expect(
      displayFinishLap(lp({ current_lap: 4, projected_finish_lap: 9 }))
    ).toBe(9)
  })
  it('every surface renders the 0-based value as +1 ("lap N")', () => {
    // The SeasonFeasibilityCard bug was rendering the 0-based lap bare.
    expect(
      displayFinishLap(lp({ current_lap: 5, projected_finish_lap: 6 })) + 1
    ).toBe(7)
  })
})

describe('mergeLapProjection', () => {
  it('returns null when there is no envelope lap projection to anchor on', () => {
    expect(mergeLapProjection(null, outlook())).toBeNull()
  })

  it('keeps the envelope unchanged when the sim has no finish', () => {
    const env = lp()
    expect(mergeLapProjection(env, outlook({ finish: null }))).toBe(env)
    expect(mergeLapProjection(env, null)).toBe(env)
  })

  it('overrides finish lap + pct + confidence from the sim, keeps current-lap fields', () => {
    const env = lp({
      current_lap: 1,
      tokens_into_current_lap: 30,
      projected_lap_cost: 147
    })
    const merged = mergeLapProjection(env, outlook())!
    expect(merged.projected_finish_lap).toBe(5)
    expect(merged.projected_finish_pct).toBeCloseTo(0.42)
    expect(merged.confidence).toBe('high')
    expect(merged.current_lap).toBe(1)
    expect(merged.tokens_into_current_lap).toBe(30)
    expect(merged.projected_lap_cost).toBe(147)
  })

  it('shortfall after merge: sim finish behind the live lap still clamps for display', () => {
    const env = lp({ current_lap: 7, projected_finish_lap: 6 })
    const merged = mergeLapProjection(
      env,
      outlook({ finish: { ...outlook().finish!, loopIndex: 6 } })
    )!
    expect(merged.projected_finish_lap).toBe(6)
    expect(displayFinishLap(merged)).toBe(7)
  })

  it('marks a merged projection as rotation-sim sourced; passthrough stays unmarked', () => {
    const env = lp()
    const merged = mergeLapProjection(env, outlook())!
    expect(finishFromRotationSim(merged)).toBe(true)
    expect(finishFromRotationSim(mergeLapProjection(env, null)!)).toBe(false)
    expect(finishFromRotationSim(env)).toBe(false)
  })
})

describe('finishIsStale', () => {
  it('true only for a rotation-sim merge whose finish fell behind the live lap', () => {
    const env = lp({ current_lap: 7, projected_finish_lap: 6 })
    const merged = mergeLapProjection(
      env,
      outlook({ finish: { ...outlook().finish!, loopIndex: 6 } })
    )!
    expect(finishIsStale(merged)).toBe(true)
  })

  it('false for a fresh merge and for a raw RPC shortfall', () => {
    expect(finishIsStale(mergeLapProjection(lp(), outlook())!)).toBe(false)
    expect(finishIsStale(lp({ current_lap: 7, projected_finish_lap: 6 }))).toBe(
      false
    )
  })
})

describe('finishProgress', () => {
  it('preserves a genuine token shortfall and distinguishes next-lap capacity', () => {
    const short = lp({
      current_lap: 7,
      projected_finish_lap: 6,
      projected_finish_pct: 0.8
    })
    expect(lapFeasibilityTone(short)).toBe('at_risk')
    expect(finishProgress(short)).toMatchObject({
      lapNumber: 8,
      description: '80% of lap cost covered',
      tone: 'at_risk',
      fraction: 0.8
    })
    expect(finishProgress({ ...short, projected_finish_lap: 7 })).toMatchObject(
      {
        lapNumber: 8,
        description: '80% of lap cost available for Lap 9',
        tone: 'watch'
      }
    )
  })
  it('treats a rotation finish as stage damage even without boss metadata', () => {
    const merged = mergeLapProjection(lp({ current_lap: 5 }), outlook())!
    expect(finishProgress(merged)).toEqual({
      lapNumber: 6,
      description: '42% of stage boss HP dealt',
      tone: null,
      fraction: 0.42
    })
    expect(finishProgress({ ...merged, current_lap: 7 })).toBeNull()
  })
  it.each([
    [0, '0%'],
    [0.001, '<1%'],
    [0.42, '42%'],
    [0.99, '99%'],
    [0.996, '>99%'],
    [0.999, '>99%'],
    [1, '100%']
  ] as const)('keeps %s distinct from the endpoints', (fraction, label) => {
    const merged = mergeLapProjection(lp(), outlook())!
    expect(
      finishProgress({ ...merged, projected_finish_pct: fraction })?.description
    ).toBe(label + ' of stage boss HP dealt')
  })
  it('does not promote the token model cap of 0.999 to a completed lap', () => {
    expect(
      finishProgress(lp({ projected_finish_pct: 0.999 }))?.description
    ).toMatch(/^>99% of lap cost/)
  })
})
