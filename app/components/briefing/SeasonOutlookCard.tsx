'use client'

import { AlertTriangle, Check, ChevronRight, TrendingUp } from 'lucide-react'
import { Panel, Stat } from '@tacticus/ui-kit'
import { formatNumber } from '@tacticus/app-core/formatters'
import { ChromeLink as Link } from '@/app/components/navigation/ChromeLink'
import { BossPortrait } from '@/app/components/ui/BossPortrait'
import { getHrefWithSeason } from '@/app/lib/utils/navigation'
import { SEASON_ACTIVE_SECONDS } from '@/app/lib/season-forecast/forecast-math'
import type {
  SeasonForecastEnvelope,
  SeasonForecastLapProjection
} from '@/app/lib/season-forecast/forecast-service'
import type { SeasonOutlookProjection } from '@/app/lib/season-forecast/season-outlook-reduce'
import {
  mergeLapProjection,
  displayFinishLap,
  finishProgress,
  lapSpend
} from '@/app/lib/season-forecast/lap-projection-display'

interface SeasonOutlookCardProps {
  forecast: SeasonForecastEnvelope | null
  outlook: SeasonOutlookProjection | null
  isOfficer: boolean
  guildCode: string
}

type LapMarker =
  { lap: number; kind: 'past' | 'now' | 'next' | 'finish' } | { kind: 'gap' }

/** At most five markers, even for a narrow card. Never truncate the destination. */
export function buildLapPath(lp: SeasonForecastLapProjection): LapMarker[] {
  const now = lp.current_lap + 1
  const finish = displayFinishLap(lp) + 1
  if (finish - now > 4) {
    return [
      { lap: now, kind: 'now' },
      { lap: now + 1, kind: 'next' },
      { kind: 'gap' },
      { lap: finish - 1, kind: 'next' },
      { lap: finish, kind: 'finish' }
    ]
  }
  const markers: LapMarker[] = []
  for (let lap = Math.max(1, finish - 4); lap <= finish; lap++) {
    const kind =
      lap < now
        ? 'past'
        : lap === now
          ? 'now'
          : lap === finish
            ? 'finish'
            : 'next'
    markers.push({ lap, kind })
  }
  return markers
}

const markerClass = {
  past: 'border-transparent bg-(--card-bg) text-secondary-wh40k',
  now: 'border-(--primary) bg-(--dropdown-bg-solid) text-primary-wh40k ring-3 ring-[color-mix(in_srgb,var(--primary)_18%,transparent)]',
  next: 'border-(--card-border) bg-(--dropdown-bg-solid) text-secondary-wh40k',
  finish:
    'border-dashed border-(--primary) bg-(--dropdown-bg-solid) text-primary-wh40k'
}

function LapPath({ lap }: { lap: SeasonForecastLapProjection }) {
  const now = lap.current_lap + 1
  const destination = displayFinishLap(lap) + 1
  const markers = buildLapPath(lap)
  return (
    <div className="space-y-1.5">
      <div
        role="img"
        aria-label={
          'Lap ' +
          now +
          ' now, projected finish on ' +
          (now === destination ? 'this lap' : 'Lap ' + destination)
        }
        className="flex justify-center px-1 pt-1 text-center text-xs font-semibold tabular-nums"
      >
        {markers.map((point, index) => {
          const past = point.kind === 'past'
          const last = index === markers.length - 1
          return (
            <div
              key={point.kind === 'gap' ? 'gap' : point.lap}
              className="relative flex min-w-0 flex-1 flex-col items-center gap-1"
            >
              {!last && (
                <span
                  className={
                    'absolute top-3.5 left-1/2 w-full border-t-2 ' +
                    (past
                      ? 'border-(--card-border)'
                      : 'border-dashed border-[color-mix(in_srgb,var(--primary)_52%,transparent)]')
                  }
                />
              )}
              {point.kind === 'gap' ? (
                <span className="z-1 bg-(--card-bg) px-1 leading-7">…</span>
              ) : (
                <>
                  <span
                    className={
                      'z-1 inline-flex h-7 min-w-7 items-center justify-center rounded-full border-2 px-0.5 ' +
                      markerClass[point.kind]
                    }
                  >
                    {past ? (
                      <Check size={16} aria-hidden />
                    ) : point.kind === 'next' ? (
                      <span className="size-1.5 rounded-full bg-current" />
                    ) : (
                      point.lap
                    )}
                  </span>
                  <span
                    className={
                      point.kind === 'now' || point.kind === 'finish'
                        ? 'text-primary-wh40k'
                        : 'text-secondary-wh40k'
                    }
                  >
                    {point.kind === 'now'
                      ? 'Now'
                      : point.kind === 'finish'
                        ? 'Finish'
                        : 'Lap ' + point.lap}
                  </span>
                </>
              )}
            </div>
          )
        })}
      </div>
      <p className="text-center text-xs text-secondary-wh40k">
        {'Lap ' + now + ' · ' + lapSpend(lap)}
      </p>
    </div>
  )
}

function Meter({ fraction }: { fraction: number }) {
  return (
    <div
      aria-hidden
      className="h-1.5 overflow-hidden rounded-full bg-[color-mix(in_srgb,var(--text-secondary)_18%,transparent)]"
    >
      <div
        className="h-full rounded-full bg-(--primary)"
        style={{ width: fraction * 100 + '%' }}
      />
    </div>
  )
}

function seasonElapsed(
  forecast: SeasonForecastEnvelope | null,
  remaining: number
) {
  const start = Date.parse(forecast?.season.starts_at ?? '')
  const end = Date.parse(forecast?.season.ends_at ?? '')
  const duration =
    Number.isFinite(end - start) && end > start
      ? (end - start) / 1000
      : SEASON_ACTIVE_SECONDS
  return Math.max(0, Math.min(1, 1 - remaining / duration))
}

function TokenPlan({ outlook }: { outlook: SeasonOutlookProjection }) {
  const { budget, playersAtCapRisk: atRisk } = outlook
  const delta = budget?.projectedSpendVsBudgetTokens ?? 0
  return (
    <>
      <div className="grid grid-cols-3 gap-1 border-y border-(--card-border) py-2 tabular-nums [&>div+div]:border-l [&>div+div]:border-(--card-border) [&>div+div]:pl-2 sm:[&>div+div]:pl-3">
        <Stat
          label="Tokens used"
          value={
            formatNumber(
              Math.min(outlook.tokensUsed, outlook.seasonBudget),
              0
            ) +
            ' / ' +
            formatNumber(outlook.seasonBudget, 0)
          }
        />
        <Stat
          label="Spendable"
          value={formatNumber(outlook.tokensRemaining, 0)}
        />
        <Stat
          label="Waste risk"
          value={formatNumber(outlook.projectedWaste, 0)}
        />
      </div>
      {budget && (
        <p className="text-sm text-secondary-wh40k">
          <span>
            {'Planned spend ' +
              formatNumber(budget.projectedSpendTokens, 0) +
              ' · Officer budget ' +
              formatNumber(budget.targetBudgetTokens, 0)}
          </span>
          <span>
            {delta === 0
              ? ' (on budget)'
              : ' (' + (delta > 0 ? '+' : '') + formatNumber(delta, 0) + ')'}
          </span>
        </p>
      )}
      {atRisk > 0 && (
        <p className="flex items-center gap-2 rounded-md border border-[color-mix(in_srgb,var(--warning)_40%,transparent)] bg-[color-mix(in_srgb,var(--warning)_9%,transparent)] px-2 py-1.5 text-sm text-primary-wh40k">
          <AlertTriangle size={16} className="shrink-0" aria-hidden />
          <span>
            {atRisk +
              (atRisk === 1 ? ' player' : ' players') +
              ' may cap tokens before season end'}
          </span>
        </p>
      )}
    </>
  )
}

export default function SeasonOutlookCard({
  forecast,
  outlook,
  isOfficer,
  guildCode
}: SeasonOutlookCardProps) {
  const lap = mergeLapProjection(forecast?.lap_projection ?? null, outlook)
  const remaining =
    forecast?.season.seconds_remaining ?? outlook?.secondsRemaining
  const closed = remaining != null && remaining <= 0
  const progress = seasonElapsed(forecast, remaining ?? 0)
  // A rotation estimate needs the envelope to check for an overtaken finish.
  // Hide snapshot-model projections here, even when the simulation is missing.
  const finish = !closed && lap && outlook?.finish ? finishProgress(lap) : null
  const boss = outlook?.finish
  return (
    <Panel
      aria-label="Season outlook"
      data-testid="season-outlook-card"
      flush
      className="text-primary-wh40k"
    >
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-2 gap-y-1 border-b border-(--card-border) px-(--kit-pad) py-2">
        <h2 className="flex items-center gap-2 text-base font-semibold tracking-tight">
          <TrendingUp size={17} aria-hidden />
          Season outlook
        </h2>
        {finish && lap && (
          <span className="text-xs font-medium text-secondary-wh40k first-letter:uppercase">
            {lap.confidence + ' confidence'}
          </span>
        )}
      </div>
      {remaining == null ? (
        <p className="p-(--kit-pad) text-sm text-secondary-wh40k">
          Forecast unavailable. Check back after the guild’s next raid update.
        </p>
      ) : (
        <div className="bg-[radial-gradient(ellipse_at_top_left,color-mix(in_srgb,var(--primary)_9%,transparent),transparent_54%)] p-(--kit-pad)">
          <div className="space-y-(--kit-gap)">
            {closed ? (
              <div>
                <h3 className="font-semibold">Season closed</h3>
                {outlook && (
                  <p className="text-sm text-secondary-wh40k">
                    {formatNumber(outlook.tokensUsed, 0) +
                      ' tokens used this season'}
                  </p>
                )}
              </div>
            ) : finish && boss && lap ? (
              <>
                <div className="flex items-center gap-3">
                  <div
                    aria-hidden
                    className="pointer-events-none inline-flex shrink-0 rounded-full bg-[color-mix(in_srgb,var(--primary)_20%,transparent)] p-1"
                  >
                    <BossPortrait
                      key={boss.bossName}
                      bossName={boss.bossName}
                      size="medium"
                      lazy={false}
                      className="rounded-full!"
                    />
                  </div>
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <p className="text-xs font-semibold text-secondary-wh40k">
                      {'Projected finish · Stage ' + boss.stageCode}
                    </p>
                    <h3 className="text-xl leading-tight font-bold tracking-tight wrap-anywhere sm:text-2xl">
                      {'Lap ' + finish.lapNumber + ' · ' + boss.bossName}
                    </h3>
                    <Meter fraction={finish.fraction} />
                    <p className="text-xs text-secondary-wh40k">
                      {finish.description}
                    </p>
                  </div>
                </div>
                <LapPath lap={lap} />
              </>
            ) : (
              <div className="space-y-2 text-sm text-secondary-wh40k">
                <h3 className="text-base font-semibold text-primary-wh40k">
                  {lap
                    ? 'Lap ' + (lap.current_lap + 1) + ' in progress'
                    : 'Season underway'}
                </h3>
                <p>
                  {lap
                    ? 'The finish projection is updating.'
                    : 'A finish estimate appears once the guild completes a lap and enough raid data is available.'}
                </p>
                <Meter fraction={progress} />
                <p className="text-xs">
                  {Math.floor(progress * 100) + '% of season elapsed'}
                </p>
              </div>
            )}
            {!closed && outlook && <TokenPlan outlook={outlook} />}
          </div>
          {isOfficer && guildCode && (
            <Link
              href={getHrefWithSeason(
                '/token-usage?guild=' + encodeURIComponent(guildCode),
                String(outlook?.season ?? forecast?.season.number ?? '') || null
              )}
              className="-mb-2 mt-1 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-primary-wh40k hover:underline"
            >
              Open forecast detail <ChevronRight size={15} aria-hidden />
            </Link>
          )}
        </div>
      )}
    </Panel>
  )
}
