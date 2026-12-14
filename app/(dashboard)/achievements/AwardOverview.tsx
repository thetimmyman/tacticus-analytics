import { ChevronRight, Trophy } from 'lucide-react'
import { Panel } from '@tacticus/ui-kit'
import { formatShortDate } from '@/app/lib/season-date/date-format'
import type { AwardCollection } from '@/app/lib/achievements/collection'
import { AwardMedal } from './AwardMedal'
import {
  nextLabel,
  number,
  percent,
  rankClosest,
  sortAwards,
  type AwardProgress,
  type InspectAward
} from './award-progress'

function CompletionDial({
  unlocked,
  total
}: {
  unlocked: number
  total: number
}) {
  const label = percent(unlocked, total)
  return (
    <div
      className="relative grid size-20 shrink-0 place-items-center sm:size-24"
      aria-hidden
    >
      <svg
        viewBox="0 0 100 100"
        className="absolute inset-0 size-full -rotate-90 fill-none"
      >
        <circle
          cx={50}
          cy={50}
          r={45}
          stroke="var(--card-border)"
          strokeWidth="5"
        />
        <circle
          cx={50}
          cy={50}
          r={45}
          pathLength="100"
          stroke="var(--accent)"
          strokeWidth="5"
          strokeDasharray={label + ' 100'}
        />
        <circle
          cx={50}
          cy={50}
          r={37}
          pathLength="100"
          stroke="var(--text-secondary)"
          strokeWidth="3"
          strokeDasharray=".55 1.95"
          opacity=".65"
        />
        <path d="M50 1 55 5 50 10 45 5Z" fill="var(--text-primary)" />
      </svg>
      <span className="flex flex-col items-center">
        <Trophy className="size-4 text-(--accent)" />
        <strong className="text-lg tracking-tight tabular-nums sm:text-xl">
          {label === 0 && unlocked > 0 ? '<1' : label}%
        </strong>
      </span>
    </div>
  )
}

export function AwardOverview({
  summary,
  rows,
  player,
  inspect,
  mounted
}: {
  summary: AwardCollection['summary']
  rows: AwardProgress[]
  player: string
  inspect: InspectAward
  mounted: boolean
}) {
  const { total, unlocked, points } = summary
  const closest = rankClosest(rows)
  const recent = sortAwards(rows, 'recent')[0]
  const best = sortAwards(rows, 'points')[0]
  const featured = recent?.latest ? recent : best
  const win = featured?.latest ?? featured?.highest
  const date = featured?.latest?.unlockedAt
  const near = closest?.next
  const showLatest = Boolean(
    win && featured && (!closest || recent?.latest || closest !== featured)
  )
  const block =
    'relative flex w-full min-w-0 items-center gap-2 border-t border-(--card-border) px-(--kit-pad) py-2.5 text-left hover:bg-(--hover-bg) focus-visible:inset-ring-2 focus-visible:inset-ring-(--accent) lg:border-t-0 lg:border-l'
  const label =
    'block text-xs font-semibold tracking-wider text-secondary-wh40k uppercase'
  const title =
    'block text-base font-bold leading-tight wrap-anywhere sm:text-lg'
  const detail = 'block text-xs text-secondary-wh40k tabular-nums sm:text-sm'
  return (
    <Panel
      flush
      aria-label="Achievement progress"
      className="relative bg-linear-to-br from-[color-mix(in_srgb,var(--accent)_8%,transparent)] to-transparent text-primary-wh40k"
    >
      <div
        className={`grid min-w-0 ${near && showLatest ? 'sm:grid-cols-2 lg:grid-cols-[1.1fr_1fr_1fr]' : near || showLatest ? 'sm:grid-cols-2' : ''}`}
      >
        <div
          className={`flex min-w-0 items-center gap-3 p-(--kit-pad) ${near && showLatest ? 'sm:col-span-2 lg:col-span-1' : ''}`}
        >
          <CompletionDial unlocked={unlocked} total={total} />
          <div className="min-w-0">
            <div className="text-sm font-semibold wrap-anywhere text-secondary-wh40k">
              {player}
            </div>
            <div className="flex flex-wrap items-baseline gap-x-1.5 font-semibold tabular-nums">
              <strong className="text-2xl leading-tight tracking-tight sm:text-3xl">
                {number(unlocked)}
              </strong>
              <span className="text-sm font-medium">
                of {number(total)} earned
              </span>
              <span className="sr-only">
                {unlocked > 0 && percent(unlocked, total) === 0
                  ? '<1'
                  : percent(unlocked, total)}
                % complete
              </span>
            </div>
            <p className="text-sm tabular-nums text-secondary-wh40k">
              <span className="font-semibold text-primary-wh40k">
                {number(points)}
              </span>{' '}
              points
            </p>
          </div>
        </div>
        {near && closest && (
          <button
            type="button"
            aria-haspopup="dialog"
            onClick={() => inspect(closest, near)}
            className={
              block + (!showLatest ? ' sm:border-t-0 sm:border-l' : '')
            }
          >
            <AwardMedal
              category={closest.series.category}
              metric={closest.series.metric}
              rarity={near.rarity}
              className="size-14 xl:size-20"
            />
            <span className="min-w-0 grow space-y-0.5">
              <span className={label}>Closest award</span>
              <span className={title}>{near.displayName}</span>
              <span className={detail}>
                {nextLabel(closest)} · +
                {closest.atTarget.reduce((sum, t) => sum + t.points, 0)} pts
              </span>
            </span>
            <ChevronRight
              aria-hidden
              className="size-5 shrink-0 text-(--accent)"
            />
          </button>
        )}
        {win && featured && showLatest && (
          <button
            type="button"
            aria-haspopup="dialog"
            onClick={() => inspect(featured, win)}
            className={
              block + (near ? ' sm:border-l' : ' sm:border-t-0 sm:border-l')
            }
          >
            <AwardMedal
              category={featured.series.category}
              metric={featured.series.metric}
              rarity={win.rarity}
              className="size-14 xl:size-20"
            />
            <span className="min-w-0 grow space-y-0.5">
              <span className={label}>
                {date ? 'Latest unlock' : 'Top scoring series'}
              </span>
              <span className={title}>
                {date ? win.displayName : featured.series.displayName}
              </span>
              <span className={detail}>
                {date
                  ? formatShortDate(date, mounted) +
                    ' · +' +
                    win.points +
                    ' pts'
                  : number(featured.series.pointsEarned) + ' pts earned'}
              </span>
            </span>
            <ChevronRight
              aria-hidden
              className="size-5 shrink-0 text-(--accent)"
            />
          </button>
        )}
      </div>
    </Panel>
  )
}
