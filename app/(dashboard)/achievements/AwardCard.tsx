import { Panel } from '@tacticus/ui-kit'
import { CheckCircle2, ChevronRight, LockKeyhole, Sparkles } from 'lucide-react'
import { BarMeter } from '@/app/components/ui/BarMeter'
import { AwardMedal } from './AwardMedal'
import {
  nextLabel,
  number,
  tierDescription,
  type AwardResult,
  type InspectAward
} from './award-progress'
import { useRecentAchievementUnlock } from './useRecentAchievementUnlock'

export function AwardCard({
  row,
  inspect,
  mounted
}: {
  row: AwardResult
  inspect: InspectAward
  mounted: boolean
}) {
  const { series, highest, next, match, latest } = row
  const {
    displayName,
    pointsEarned,
    pointsAvailable,
    unlockedTiers,
    totalTiers,
    category,
    categoryLabel,
    metricLabel,
    currentValue
  } = series
  const single = totalTiers === 1
  const maxed = !next
  const recent = useRecentAchievementUnlock(latest?.unlockedAt ?? null, mounted)
  const medal = highest ?? next
  if (!medal) return null
  const details = match
    ? 'View ' + match.displayName
    : single
      ? 'View award'
      : 'View tiers'
  return (
    <Panel
      as="article"
      flush
      aria-label={displayName + ' achievement'}
      className={`group relative grid text-primary-wh40k hover:border-(--accent) focus-within:ring-2 focus-within:ring-(--accent) ${maxed ? 'border-amber-400/60' : ''} ${recent ? 'motion-safe:animate-[achievement-glow_3s_ease-in-out_3]' : ''}`}
    >
      <div className="flex h-full min-w-0 flex-col">
        <div className="flex grow flex-col gap-2.5 p-(--kit-pad) text-sm">
          <div className="flex items-center gap-2.5">
            <AwardMedal
              category={category}
              metric={series.metric}
              rarity={medal.rarity}
              muted={!highest}
            />
            <div className="min-w-0 grow">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-secondary-wh40k">
                <span>{categoryLabel}</span>
                {recent && (
                  <span className="relative pl-4 font-semibold text-primary-wh40k">
                    <Sparkles
                      aria-hidden
                      className="absolute top-0.5 left-0 size-3.5 text-(--accent) motion-safe:animate-[pulse_2s_ease-in-out_3]"
                    />
                    Just unlocked
                  </span>
                )}
              </div>
              <h2 className="my-0.5 text-base leading-5 font-bold wrap-anywhere">
                {displayName}
              </h2>
              <div className="flex flex-wrap items-center gap-x-1.5 text-xs text-secondary-wh40k">
                {highest ? (
                  <CheckCircle2
                    aria-hidden
                    className="size-3.5 text-(--success)"
                  />
                ) : (
                  <LockKeyhole aria-hidden className="size-3.5" />
                )}
                {maxed ? (
                  <span className="font-semibold text-primary-wh40k">
                    Maxed
                  </span>
                ) : !highest ? (
                  <span>Locked</span>
                ) : null}
                {!single && (
                  <span className="tabular-nums">
                    {unlockedTiers} / {totalTiers} tiers
                  </span>
                )}
                <span>·</span>
                <span className="capitalize">{medal.rarity}</span>
              </div>
            </div>
          </div>

          {single ? (
            <p className="text-sm text-secondary-wh40k">
              {tierDescription(medal)}
            </p>
          ) : (
            <div className="mt-auto space-y-1.5">
              <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5 text-xs text-secondary-wh40k">
                <span>{metricLabel}</span>
                <span className="text-sm font-semibold tabular-nums text-primary-wh40k">
                  {number(currentValue)}
                  {next && (
                    <span className="text-xs font-normal text-secondary-wh40k">
                      {' '}
                      / {number(next.threshold)}
                    </span>
                  )}
                </span>
              </div>
              <BarMeter
                ariaLabel={
                  maxed
                    ? displayName + ' earned'
                    : displayName +
                      ' from ' +
                      number(row.previous) +
                      ' to ' +
                      number(next.threshold)
                }
                value={row.percent}
                size="sm"
                tone={maxed ? 'success' : 'accent'}
                animate={false}
              />
              <div className="flex flex-wrap items-baseline justify-between gap-x-1.5 font-medium tabular-nums">
                <span>{nextLabel(row)}</span>
                <span className="text-xs font-normal text-secondary-wh40k">
                  {maxed
                    ? 'All tiers'
                    : (row.fraction > 0 && row.percent === 0
                        ? '<1'
                        : row.percent) +
                      (row.previous > 0
                        ? '% since ' + number(row.previous)
                        : '% to next')}
                </span>
              </div>
            </div>
          )}
        </div>
        <div className="flex items-center justify-between gap-2 border-t border-(--card-border) bg-(--bg-secondary)/40 px-(--kit-pad) text-xs text-secondary-wh40k group-hover:bg-(--hover-bg)">
          <span className="shrink-0 tabular-nums">
            <strong className="text-primary-wh40k">
              {number(pointsEarned)}
            </strong>{' '}
            / {number(pointsAvailable)} pts
          </span>
          <button
            type="button"
            aria-haspopup="dialog"
            aria-label={details + ' · ' + displayName}
            className="inline-flex min-h-11 min-w-11 items-center justify-end gap-1 text-right text-xs font-semibold wrap-anywhere text-primary-wh40k after:absolute after:inset-0 group-hover:underline focus-visible:outline-hidden sm:text-sm"
            onClick={() => inspect(row, match)}
          >
            {details}
            <ChevronRight
              aria-hidden
              className="size-4 shrink-0 text-(--accent)"
            />
          </button>
        </div>
      </div>
    </Panel>
  )
}
