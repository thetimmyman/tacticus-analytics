import { useId, useState } from 'react'
import Link from 'next/link'
import {
  ArrowUpRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  LockKeyhole
} from 'lucide-react'
import { Button } from '@tacticus/ui-kit'
import { ModalShell } from '@/app/components/ui/ModalShell'
import { useHasMounted } from '@/app/lib/hooks/useHasMounted'
import { formatShortDate } from '@/app/lib/season-date/date-format'
import type { AwardSeries, AwardTier } from '@/app/lib/achievements/collection'
import { AwardGoal } from './AwardGoal'
import { AwardMedal } from './AwardMedal'
import {
  number,
  pendingSetup,
  selectClass,
  tierDescription,
  type AwardProgress
} from './award-progress'

const DETAILS = 5
function earnedDate(tier: AwardTier, mounted: boolean) {
  const date = tier.unlockedAt
  if (!date || !tier.unlocked || !(Date.parse(date) <= Date.now())) return null
  return formatShortDate(date, mounted)
}

function setupLink(metric: AwardSeries['metric']) {
  switch (metric) {
    case 'hasDiscord':
      return {
        href: '/profile#connected-accounts',
        label: 'Connected accounts'
      }
    case 'hasApiKey':
    case 'hasShareUrl':
    case 'hasTimezone':
    case 'hasMetaTeams':
      return { href: '/profile/edit', label: 'Edit profile' }
    default:
      return null
  }
}

const explanations: Partial<Record<AwardSeries['metric'], string>> = {
  recentSubmissionCount: 'Counts submissions in the last 14 days.',
  nearMisses: 'Counts hits that leave a boss alive with 5% HP or less.',
  perfectHits:
    'Counts finishing hits that deal at least the target’s maximum HP.',
  linkedAccountCount:
    'Tracks an API key, Discord, a share link, a time zone, boss preferences and a team.',
  appBasicsCompleted: 'Tracks six account settings and a roster sync.',
  legendaryUnitCount: 'Includes Legendary and Mythic units.'
}

export function AwardDetails({
  row,
  initial,
  isSelf,
  viewerUserId,
  close
}: {
  row: AwardProgress
  initial: AwardTier
  isSelf: boolean
  viewerUserId?: string
  close: () => void
}) {
  const id = useId()
  const mounted = useHasMounted()
  const { series, next } = row
  const {
    displayName,
    tiers,
    unlockedTiers,
    totalTiers,
    pointsEarned,
    pointsAvailable,
    currentValue,
    metric,
    metricLabel
  } = series
  const [index, select] = useState(() =>
    Math.max(
      0,
      tiers.findIndex((t) => t.key === initial.key)
    )
  )
  const first = Math.floor(index / DETAILS) * DETAILS
  const selected = tiers[index] ?? initial
  const date = earnedDate(selected, mounted)
  const single = totalTiers === 1
  const unavailable = pendingSetup(selected)
  const action = isSelf && !selected.unlocked ? setupLink(metric) : null
  const explanation = explanations[metric]
  return (
    <ModalShell
      titleId={id}
      size="md"
      onClose={close}
      closeLabel="Close awards"
      contentClassName="space-y-3!"
    >
      <div className="pr-10">
        <h2 id={id} className="text-xl font-bold wrap-anywhere">
          {displayName}
        </h2>
        <p className="text-sm tabular-nums text-secondary-wh40k">
          {unlockedTiers} of {totalTiers} earned · {number(pointsEarned)} /{' '}
          {number(pointsAvailable)} pts
        </p>
      </div>
      <div
        className="space-y-1.5 rounded-xl border border-(--card-border) bg-(--bg-secondary) p-3"
        aria-live="polite"
        aria-atomic="true"
      >
        <div className="flex items-center gap-2">
          <AwardMedal
            category={series.category}
            metric={series.metric}
            rarity={selected.rarity}
            className="size-16 sm:size-20"
          />
          <div className="min-w-0">
            <div className="text-xs font-semibold text-secondary-wh40k">
              <span className="capitalize">{selected.rarity}</span> ·{' '}
              {number(selected.points)} pts
            </div>
            {!single && (
              <h3 className="text-base font-bold wrap-anywhere">
                {selected.displayName}
              </h3>
            )}
            <div className="flex items-center gap-1.5 text-sm">
              {selected.unlocked ? (
                <CheckCircle2
                  aria-hidden
                  className="size-4 shrink-0 text-(--success)"
                />
              ) : (
                <LockKeyhole aria-hidden className="size-4 shrink-0" />
              )}
              {selected.unlocked
                ? date
                  ? 'Earned ' + date
                  : 'Earned · date unknown'
                : unavailable
                  ? 'Unavailable'
                  : single
                    ? 'Locked'
                    : number(Math.max(0, selected.threshold - currentValue)) +
                      ' left'}
            </div>
          </div>
        </div>
        {single || unavailable ? (
          <p className="text-sm">{tierDescription(selected)}</p>
        ) : (
          <>
            <div className="flex flex-wrap items-baseline justify-between gap-x-2 text-sm">
              <span className="text-secondary-wh40k">{metricLabel}</span>
              <span className="font-semibold tabular-nums">
                {number(currentValue)} / {number(selected.threshold)}
              </span>
            </div>
            {selected.unlocked && currentValue < selected.threshold && (
              <p className="text-xs text-secondary-wh40k">
                This award stays earned when the current value drops.
              </p>
            )}
            {tiers.some(
              (t) => t !== selected && t.threshold === selected.threshold
            ) && (
              <p className="text-xs text-secondary-wh40k">
                Two awards share this target. Both count toward the score.
              </p>
            )}
          </>
        )}
        {explanation && (
          <p className="text-xs text-secondary-wh40k">{explanation}</p>
        )}
        {isSelf &&
          viewerUserId &&
          !single &&
          !unavailable &&
          !selected.unlocked && (
            <AwardGoal
              userId={viewerUserId}
              key={selected.key}
              series={series}
              tier={selected}
            />
          )}
        {action && (
          <Link
            href={action.href}
            className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold underline underline-offset-4"
          >
            {action.label}
            <ArrowUpRight aria-hidden className="size-4" />
          </Link>
        )}
      </div>
      {!single && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <select
              className={selectClass + ' grow basis-32'}
              value={index}
              onChange={(e) => select(Number(e.target.value))}
              aria-label="Selected tier"
            >
              {tiers.map((tier, i) => (
                <option key={tier.key} value={i}>
                  Tier {i + 1}
                </option>
              ))}
            </select>
            {next && (
              <Button
                className="min-h-11 grow gap-1 text-sm aria-disabled:opacity-70"
                variant="outline"
                type="button"
                aria-disabled={selected === next}
                onClick={() => {
                  if (selected !== next) select(tiers.indexOf(next))
                }}
              >
                Next target
              </Button>
            )}
          </div>
          <div className="divide-y divide-(--card-border) rounded-lg border border-(--card-border)">
            {tiers.slice(first, first + DETAILS).map((tier, i) => {
              const dateLabel = earnedDate(tier, mounted)
              return (
                <button
                  type="button"
                  key={tier.key}
                  aria-pressed={index === first + i}
                  onClick={() => select(first + i)}
                  className="flex min-h-11 w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-(--hover-bg) aria-pressed:bg-(--hover-bg) aria-pressed:inset-ring-2 aria-pressed:inset-ring-(--accent)"
                >
                  <span className="w-6 shrink-0 text-center text-xs tabular-nums text-secondary-wh40k">
                    <span className="sr-only">Tier </span>
                    {first + i + 1}
                  </span>
                  <span className="min-w-0 grow">
                    <span className="block font-semibold wrap-anywhere">
                      {tier.displayName}
                    </span>
                    <span className="block text-xs tabular-nums text-secondary-wh40k">
                      Target {number(tier.threshold)} · {tier.points} pts
                    </span>
                  </span>
                  <span className="shrink-0 text-right text-xs">
                    {tier.unlocked ? (
                      <>
                        <span className="block font-semibold">Earned</span>
                        {dateLabel && (
                          <span className="block text-secondary-wh40k">
                            {dateLabel}
                          </span>
                        )}
                      </>
                    ) : pendingSetup(tier) ? (
                      'Unavailable'
                    ) : (
                      'Locked'
                    )}
                  </span>
                </button>
              )
            })}
          </div>
          {totalTiers > DETAILS && (
            <div className="flex items-center justify-between gap-2">
              <Button
                type="button"
                variant="outline"
                className="size-11 min-h-11 shrink-0 p-0! aria-disabled:opacity-50"
                aria-label="Previous tiers"
                aria-disabled={first === 0}
                onClick={() => {
                  if (first > 0) select(first - DETAILS)
                }}
              >
                <ChevronLeft aria-hidden className="size-5" />
              </Button>
              <span className="text-sm tabular-nums" aria-live="polite">
                {first + 1}–{Math.min(totalTiers, first + DETAILS)} of{' '}
                {totalTiers}
              </span>
              <Button
                type="button"
                variant="outline"
                className="size-11 min-h-11 shrink-0 p-0! aria-disabled:opacity-50"
                aria-label="Next tiers"
                aria-disabled={first + DETAILS >= totalTiers}
                onClick={() => {
                  if (first + DETAILS < totalTiers) select(first + DETAILS)
                }}
              >
                <ChevronRight aria-hidden className="size-5" />
              </Button>
            </div>
          )}
        </>
      )}
    </ModalShell>
  )
}
