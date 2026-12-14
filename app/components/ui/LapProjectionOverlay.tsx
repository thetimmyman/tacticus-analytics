/**
 * Lap projection panel. Tokens left = available_now + yet_to_regen (do not subtract
 * tokens_into_current_lap again).
 */

import { Panel, Stat } from '@tacticus/ui-kit'
import { formatNumber } from '@tacticus/app-core/formatters'
import type {
  SeasonForecastLapProjection,
  SeasonForecastTokens
} from '@/app/lib/season-forecast/forecast-service'
import { computeForecastTokenContract } from '@/app/lib/season-forecast/forecast-math'
import {
  finishFromRotationSim,
  finishProgress,
  lapSpend
} from '@/app/lib/season-forecast/lap-projection-display'

interface LapProjectionOverlayProps {
  lapProjection: SeasonForecastLapProjection | undefined
  tokens: SeasonForecastTokens
  className?: string
}

const BASIS_LABEL: Record<SeasonForecastLapProjection['basis'], string> = {
  wi737_solver: 'Kill-time solver',
  last_n_laps: 'Recent lap average',
  manual: 'Manual estimate'
}

export function LapProjectionOverlay({
  lapProjection: lap,
  tokens,
  className
}: LapProjectionOverlayProps) {
  if (!lap) return null

  const forecast = finishProgress(lap)
  const rotation = finishFromRotationSim(lap)
  const tokenContract = computeForecastTokenContract({
    tokensAvailableNow: tokens.available_now,
    tokensExpectedToRegenerate: tokens.yet_to_regen,
    tokensSpentCurrentLap: lap.tokens_into_current_lap
  })
  return (
    <Panel
      className={className}
      data-testid="lap-projection-overlay"
      aria-label="Lap projection summary"
    >
      <div className="grid min-w-0 gap-(--kit-gap) sm:grid-cols-2 lg:grid-cols-[1fr_auto_1.2fr]">
        <div>
          <Stat
            label="Current position"
            value={'Lap ' + (lap.current_lap + 1)}
          />
          <p className="mt-1 text-sm text-secondary-wh40k">{lapSpend(lap)}</p>
        </div>
        <div className="lg:border-x lg:border-(--card-border) lg:px-5">
          <Stat
            label="Tokens left to spend"
            value={formatNumber(tokenContract.tokens_remaining_from_now, 0)}
          />
          <p className="mt-1 text-sm text-secondary-wh40k">
            In bank and due to refill
          </p>
        </div>
        <div className="sm:col-span-2 lg:col-span-1">
          <Stat
            label="Projected finish"
            value={
              forecast ? 'Lap ' + forecast.lapNumber : 'Projection updating'
            }
          />
          {forecast && (
            <p className="mt-1 text-sm text-secondary-wh40k">
              {forecast.description}
            </p>
          )}
        </div>
      </div>
      {forecast && (
        <p className="mt-3 border-t border-(--card-border) pt-2 text-xs text-secondary-wh40k">
          <span className="inline-block font-semibold first-letter:uppercase">
            {lap.confidence + ' confidence'}
          </span>
          <span>
            {' · ' +
              (rotation
                ? 'Boss rotation simulation'
                : BASIS_LABEL[lap.basis] +
                  (lap.basis === 'last_n_laps'
                    ? ' · ' +
                      lap.n +
                      (lap.n === 1 ? ' completed lap' : ' completed laps') +
                      ' at this difficulty'
                    : ''))}
          </span>
        </p>
      )}
    </Panel>
  )
}
