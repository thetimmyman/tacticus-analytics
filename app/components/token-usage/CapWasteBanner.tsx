'use client'

/**
 * Cap-waste warning: pace-model figures when present, else the envelope heuristic.
 * Dismissible per guild + season; memoized so availability updates skip the chart.
 */

import { memo, useEffect, useState } from 'react'
import { TriangleAlert, X } from 'lucide-react'
import type {
  SeasonForecastTokens,
  SeasonForecastEnvelope
} from '@/app/lib/season-forecast/forecast-service'
import { selectSpendableCapFigures } from '@/app/lib/season-forecast/pace-figures'
import type { SeasonOutlookProjection } from '@/app/lib/season-forecast/season-outlook-reduce'

interface CapWasteBannerProps {
  forecast: SeasonForecastEnvelope | null
  /** Rotation outlook for pace-model figures; null → envelope fallback. */
  outlook?: SeasonOutlookProjection | null
  guildCode: string
  season: string
}

const dismissalKey = (guild: string, season: string): string =>
  `wi767:cap-waste-banner-dismissed:${guild}:${season}`

function CapWasteBanner({
  forecast,
  outlook = null,
  guildCode,
  season
}: CapWasteBannerProps) {
  const [dismissed, setDismissed] = useState(false)

  useEffect(() => {
    try {
      const key = dismissalKey(guildCode, season)

      setDismissed(window.sessionStorage.getItem(key) === '1')
    } catch {
      setDismissed(false)
    }
  }, [guildCode, season])

  if (!forecast || dismissed || forecast.season.seconds_remaining <= 0)
    return null

  const { tokens } = forecast
  const figures = selectSpendableCapFigures({
    outlook,
    envelope: {
      spendableByEnd: tokens.available_now + tokens.yet_to_regen,
      capBoundPlayers: tokens.cap_bound_players ?? 0,
      estimatedCapWaste: tokens.estimated_cap_waste ?? 0
    }
  })
  const capBoundPlayers = figures.capBoundPlayers
  if (capBoundPlayers <= 0) return null

  const handleDismiss = () => {
    try {
      window.sessionStorage.setItem(dismissalKey(guildCode, season), '1')
    } catch {
      // sessionStorage unavailable: dismiss for this render only.
    }
    setDismissed(true)
    document.getElementById('usage-projections')?.focus({ preventScroll: true })
  }

  return (
    <aside
      role="status"
      className="flex items-start gap-2 rounded-xl border border-amber-500/50 bg-amber-500/10 py-2 pr-1 pl-3"
    >
      <TriangleAlert size={17} aria-hidden className="mt-0.5 shrink-0" />
      <div className="min-w-0 flex-1 text-sm">
        <p className="font-semibold">
          {capBoundPlayers} {capBoundPlayers === 1 ? 'player' : 'players'} may
          reach the token cap
        </p>
        <p className="mt-1 text-xs text-secondary-wh40k">
          {figures.estimatedCapWaste > 0
            ? 'The guild could miss about ' +
              figures.estimatedCapWaste +
              (figures.estimatedCapWaste === 1 ? ' refill. ' : ' refills. ')
            : ''}
          {figures.source === 'pace'
            ? 'Based on recent spending.'
            : 'Based on past time at the cap and expected refills.'}
        </p>
      </div>
      <button
        type="button"
        onClick={handleDismiss}
        aria-label="Dismiss for this session"
        title="Dismiss for this session"
        className="inline-flex size-11 shrink-0 items-center justify-center rounded-lg hover:bg-(--hover-bg)"
      >
        <X size={18} aria-hidden />
      </button>
    </aside>
  )
}
export default memo(CapWasteBanner)
export type { SeasonForecastTokens }
