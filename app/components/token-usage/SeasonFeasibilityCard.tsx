'use client'

/**
 * Forecast summary: spendable tokens before season end and how far down the rotation
 * that reaches. "In bank now" is always the envelope's live fact.
 */

import { memo } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { ArrowUpRight, Clock3 } from 'lucide-react'
import { BossPortrait } from '@/app/components/ui/BossPortrait'
import { formatNumber } from '@tacticus/app-core/formatters'
import { formatShortDuration } from './utils'
import type { SeasonForecastEnvelope } from '@/app/lib/season-forecast/forecast-service'
import {
  spendableTokensByEnd,
  lapFeasibilityTone,
  type FeasibilityTone
} from '@/app/lib/season-forecast/boss-feasibility-math'
import {
  displayFinishLap,
  finishIsStale,
  finishFromRotationSim
} from '@/app/lib/season-forecast/lap-projection-display'
import { selectSpendableCapFigures } from '@/app/lib/season-forecast/pace-figures'
import type { SeasonOutlookProjection } from '@/app/lib/season-forecast/season-outlook-reduce'

interface SeasonFeasibilityCardProps {
  forecast: SeasonForecastEnvelope | null
  /** Null → envelope fallback. */
  outlook?: SeasonOutlookProjection | null
}

// Styling per tone; the decision lives in lapFeasibilityTone.
const TONE_STYLE: Record<
  FeasibilityTone,
  { label: string; className: string }
> = {
  on_track: {
    label: 'On track',
    className: 'border-emerald-500/60 bg-emerald-500/10'
  },
  watch: {
    label: 'Watch',
    className: 'border-amber-500/60 bg-amber-500/10'
  },
  at_risk: {
    label: 'At risk',
    className: 'border-red-500/60 bg-red-500/10'
  }
}

function SeasonFeasibilityCard({
  forecast,
  outlook = null
}: SeasonFeasibilityCardProps) {
  if (!forecast) return null

  const { season, tokens, lap_projection: lap } = forecast
  const figures = selectSpendableCapFigures({
    outlook,
    envelope: {
      spendableByEnd: spendableTokensByEnd(tokens),
      capBoundPlayers: tokens.cap_bound_players,
      estimatedCapWaste: tokens.estimated_cap_waste
    }
  })
  const countdown = formatShortDuration(season.seconds_remaining)
  const seasonEnded = season.seconds_remaining <= 0

  // Shared clamp keeps header and pct on one lap; +1 makes the index 1-based.
  const finishLapDisplay = lap ? displayFinishLap(lap) + 1 : null
  const finishPct = lap
    ? Math.round(Math.min(1, Math.max(0, lap.projected_finish_pct)) * 100)
    : null
  // Cache skew can push current_lap past a cached sim finish, so clamp for sim merges
  // only; a genuine RPC shortfall must still tone at_risk.
  const tone = lap
    ? TONE_STYLE[
        lapFeasibilityTone(
          finishFromRotationSim(lap)
            ? { ...lap, projected_finish_lap: displayFinishLap(lap) }
            : lap
        )
      ]
    : null

  const stale = lap && finishIsStale(lap)
  const stage = lap && finishFromRotationSim(lap) ? outlook?.finish : null
  const pace = figures.source === 'pace'
  return (
    <section
      data-testid="season-feasibility-card"
      aria-label="Season token feasibility"
      className="overflow-hidden rounded-xl border border-(--card-border) bg-(--card-bg) text-primary-wh40k tabular-nums"
    >
      <div className="grid items-center gap-(--kit-gap) bg-[radial-gradient(ellipse_at_top_left,color-mix(in_srgb,var(--accent)_12%,transparent),transparent_72%)] p-(--kit-pad) lg:grid-cols-2">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
            <h2 className="text-base font-semibold">
              {seasonEnded ? 'Season closed' : 'Season forecast'}
            </h2>
            {!seasonEnded && (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-secondary-wh40k">
                <Clock3 size={15} aria-hidden />
                {countdown} left
              </span>
            )}
          </div>
          <div className="flex items-center gap-3">
            <Image
              src="/images/tokens/ui_icon_resource_token_battle_guildboss.png"
              width={48}
              height={48}
              className="size-12 object-contain drop-shadow-sm"
              alt=""
              unoptimized
            />
            <div className="min-w-0">
              <p className="flex flex-wrap items-baseline gap-x-2 text-sm font-medium">
                <strong className="text-3xl leading-tight tracking-tight">
                  {formatNumber(
                    seasonEnded ? tokens.available_now : figures.spendableByEnd,
                    0
                  )}
                </strong>
                {seasonEnded
                  ? 'in the saved balance'
                  : pace
                    ? 'to spend by season end'
                    : 'if balances refill'}
              </p>
              {!seasonEnded && (
                <p className="text-sm text-secondary-wh40k">
                  {formatNumber(tokens.available_now, 0)} ready now
                  {!pace &&
                    ' · ' +
                      formatNumber(tokens.yet_to_regen, 0) +
                      ' due to refill'}
                </p>
              )}
            </div>
          </div>
          {pace && !seasonEnded && (
            <p className="text-xs text-secondary-wh40k">
              Up to {formatNumber(tokens.yet_to_regen, 0)} tokens can refill
              without spending. Using tokens frees up more refills, within each
              player’s season limit.
            </p>
          )}
        </div>
        {!seasonEnded && (
          <div className="min-w-0 rounded-lg border border-(--card-border) bg-(--dropdown-bg-solid) p-3">
            {lap &&
            !stale &&
            finishLapDisplay !== null &&
            finishPct !== null ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <p className="text-xs font-medium text-secondary-wh40k">
                    Projected finish · On lap {lap.current_lap + 1} now
                  </p>
                  {tone && (
                    <span
                      className={
                        'rounded-full border px-2 py-0.5 text-xs font-semibold ' +
                        tone.className
                      }
                    >
                      {tone.label}
                    </span>
                  )}
                </div>
                <div className="mt-1 flex items-center gap-2">
                  {stage && (
                    <span aria-hidden>
                      <BossPortrait bossName={stage.bossName} size="small" />
                    </span>
                  )}
                  <div className="flex flex-wrap items-baseline gap-x-2">
                    <h3 className="text-xl font-bold tracking-tight">
                      Lap {finishLapDisplay}
                    </h3>
                    {stage && (
                      <span className="text-sm font-semibold wrap-anywhere">
                        {stage.stageCode} · {stage.bossName}
                      </span>
                    )}
                  </div>
                </div>
                <div
                  aria-hidden
                  className="my-2 h-2 overflow-hidden rounded-full bg-(--hover-bg)"
                >
                  <div
                    className="h-full rounded-full bg-(--accent)"
                    style={{ width: finishPct + '%' }}
                  />
                </div>
                <p className="flex flex-wrap justify-between gap-x-2 text-xs text-secondary-wh40k">
                  <span>
                    {finishPct}% of {stage ? 'stage' : 'lap'}
                  </span>
                  <span className="first-letter:uppercase">
                    {lap.confidence} confidence
                  </span>
                </p>
              </>
            ) : (
              <p className="text-sm text-secondary-wh40k">
                {stale && lap
                  ? 'The finish projection is updating. Currently on lap ' +
                    (lap.current_lap + 1) +
                    '.'
                  : 'Complete a lap this season to get a finish projection.'}
              </p>
            )}
          </div>
        )}
      </div>
      <div className="border-t border-(--card-border) px-(--kit-pad)">
        <Link
          href={'/boss-assignments/season?season=' + season.number}
          className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold hover:underline"
        >
          Season planner <ArrowUpRight size={16} aria-hidden />
        </Link>
      </div>
    </section>
  )
}

export default memo(SeasonFeasibilityCard)
