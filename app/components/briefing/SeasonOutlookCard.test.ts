import { describe, it, expect } from 'vitest'
import { buildLapPath } from '@/app/components/briefing/SeasonOutlookCard'
import {
  mergeLapProjection,
  lapSpend
} from '@/app/lib/season-forecast/lap-projection-display'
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

describe('Lap path', () => {
  it('anchors a rotation forecast to the current lap and keeps the finish in view', () => {
    const merged = mergeLapProjection(
      lp({
        current_lap: 1,
        tokens_into_current_lap: 30,
        projected_lap_cost: 147
      }),
      outlook()
    )!
    expect(buildLapPath(merged)).toEqual([
      { lap: 2, kind: 'now' },
      { lap: 3, kind: 'next' },
      { lap: 4, kind: 'next' },
      { lap: 5, kind: 'next' },
      { lap: 6, kind: 'finish' }
    ])
    expect(lapSpend(merged)).toBe('30 tokens used · 147 estimated')
  })

  it('uses one marker if the guild is projected to finish on its current lap', () => {
    expect(buildLapPath(lp())).toEqual([
      { lap: 1, kind: 'past' },
      { lap: 2, kind: 'past' },
      { lap: 3, kind: 'past' },
      { lap: 4, kind: 'past' },
      { lap: 5, kind: 'now' }
    ])
    expect(
      buildLapPath(lp({ current_lap: 0, projected_finish_lap: 0 }))
    ).toEqual([{ lap: 1, kind: 'now' }])
  })
  it('includes only completed laps before the current one, including a shortfall or superseded forecast', () => {
    for (const projection of [
      lp({ current_lap: 1, projected_finish_lap: 0 }),
      mergeLapProjection(lp({ current_lap: 8 }), outlook())!
    ]) {
      const route = buildLapPath(projection)
      expect(route.at(-1)).toEqual({
        kind: 'now',
        lap: projection.current_lap + 1
      })
      expect(route.slice(0, -1).every((node) => node.kind === 'past')).toBe(
        true
      )
      expect(route).toHaveLength(Math.min(5, projection.current_lap + 1))
    }
  })
  it('marks omitted laps explicitly and preserves both ends for a distant finish', () => {
    const route = buildLapPath(
      lp({
        current_lap: 0,
        projected_finish_lap: 12,
        projected_finish_pct: 0.1
      })
    )
    expect(route).toEqual([
      { lap: 1, kind: 'now' },
      { lap: 2, kind: 'next' },
      { kind: 'gap' },
      { lap: 12, kind: 'next' },
      { lap: 13, kind: 'finish' }
    ])
  })
  it('does not fabricate a denominator for an unknown lap cost', () => {
    expect(
      lapSpend(lp({ projected_lap_cost: 0, tokens_into_current_lap: 3 }))
    ).toBe('3 tokens used')
    expect(
      lapSpend(lp({ projected_lap_cost: 10.7, tokens_into_current_lap: 1 }))
    ).toBe('1 token used · 11 estimated')
  })
})
