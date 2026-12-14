// Shared by client and server: keep free of 'use client' and 'server-only'.

import { lapFeasibilityTone } from './boss-feasibility-math'
import type { SeasonForecastLapProjection } from '@/app/lib/season-forecast/forecast-service'
import type { SeasonOutlookProjection } from '@/app/lib/season-forecast/season-outlook-reduce'

export interface MergedLapProjection extends SeasonForecastLapProjection {
  finish_source?: 'rotation_sim'
}

/** The sim owns `projected_finish_*` + `confidence`; the envelope owns the rest. */
export function mergeLapProjection(
  envLp: SeasonForecastLapProjection | null,
  outlook: SeasonOutlookProjection | null
): MergedLapProjection | null {
  if (!envLp) return null
  if (!outlook?.finish) return envLp
  return {
    ...envLp,
    projected_finish_lap: outlook.finish.loopIndex,
    projected_finish_pct: outlook.finish.pctIntoFinalStage,
    confidence: outlook.confidence,
    finish_source: 'rotation_sim'
  }
}

export function finishFromRotationSim(
  lp: SeasonForecastLapProjection
): boolean {
  return 'finish_source' in lp && lp.finish_source === 'rotation_sim'
}

/** The sim is cached ~15min, so live `current_lap` can overtake its finish; never true for raw RPC data. */
export function finishIsStale(lp: SeasonForecastLapProjection): boolean {
  return finishFromRotationSim(lp) && lp.current_lap > lp.projected_finish_lap
}

/** 0-based. On shortfall the RPC reports `current_lap − 1` with the current lap's pct, so clamp. */
export function displayFinishLap(lp: SeasonForecastLapProjection): number {
  return Math.max(lp.current_lap, lp.projected_finish_lap)
}

/** The two sources put different units in projected_finish_pct. Keep the unit
 * with the value, even when the caller has no boss metadata. */
export function finishProgress(lp: SeasonForecastLapProjection) {
  if (finishIsStale(lp) || !Number.isFinite(lp.projected_finish_pct))
    return null
  const fraction = Math.max(0, Math.min(1, lp.projected_finish_pct))
  const rounded = Math.round(100 * fraction)
  const pct =
    fraction > 0 && rounded === 0
      ? '<1%'
      : fraction < 1 && rounded === 100
        ? '>99%'
        : rounded + '%'
  const lapNumber = displayFinishLap(lp) + 1
  const rotation = finishFromRotationSim(lp)
  // In a shortfall the token envelope counts progress in the current lap.
  // Once that cost is covered it counts tokens left for the following lap.
  const description = rotation
    ? pct + ' of stage boss HP dealt'
    : lp.projected_finish_lap < lp.current_lap
      ? pct + ' of lap cost covered'
      : pct + ' of lap cost available for Lap ' + (lapNumber + 1)
  return {
    lapNumber,
    fraction,
    description,
    tone: rotation ? null : lapFeasibilityTone(lp)
  }
}

export function lapSpend(lp: SeasonForecastLapProjection): string {
  const tokens = lp.tokens_into_current_lap
  const cost = Math.round(lp.projected_lap_cost)
  return (
    tokens +
    (tokens === 1 ? ' token used' : ' tokens used') +
    (cost > 0 ? ' · ' + cost + ' estimated' : '')
  )
}
