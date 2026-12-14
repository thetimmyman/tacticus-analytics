import { Check, TriangleAlert } from 'lucide-react'
import type { OnboardingProgress } from '@tacticus/app-core/onboarding.types'
import { cn } from '@/app/lib/utils/cn'

const steps = [
  ['Guild', 'Choose an existing guild or register one.'],
  ['Data sync', 'Import your roster and raid activity.'],
  ['Profile', 'Connect your own roster entry.']
] as const

export function SetupProgress({
  progress,
  current,
  guildLabel
}: {
  progress: OnboardingProgress
  current: number
  guildLabel: string
}) {
  const states = [
    progress.guild_status,
    progress.sync_status,
    progress.profile_status
  ]
  const confirmed = [
    guildLabel,
    progress.sync_status === 'not_required'
      ? 'No import needed'
      : 'Roster synced',
    progress.player_name || 'Profile linked'
  ]
  return (
    <ol
      aria-label="Setup progress"
      className="grid min-w-0 grid-cols-3 lg:block"
    >
      {steps.map(([title, help], index) => {
        const done = index < current
        const active = index === current
        const failed = active && states[index] === 'failed'
        return (
          <li
            className="relative flex min-w-0 flex-col items-center gap-1 text-center lg:flex-row lg:items-start lg:gap-3 lg:pb-7 lg:text-left lg:last:pb-0"
            aria-current={active ? 'step' : undefined}
            key={title}
          >
            {index < 2 && (
              <span
                aria-hidden="true"
                className={cn(
                  'absolute top-4 left-[calc(50%+1.25rem)] h-0.5 w-[calc(100%-2.5rem)] lg:top-10 lg:left-4 lg:h-[calc(100%-3rem)] lg:w-0.5',
                  done ? 'bg-(--accent)' : 'bg-(--card-border)'
                )}
              />
            )}
            <span
              aria-hidden="true"
              className={cn(
                'relative grid size-8 shrink-0 place-items-center rounded-full border text-sm font-bold tabular-nums',
                active
                  ? 'border-(--accent) bg-linear-to-r/srgb from-(--cta-from) to-(--cta-to) text-on-cta-wh40k'
                  : done
                    ? 'border-(--accent) text-(--accent)'
                    : 'border-(--card-border) text-secondary-wh40k'
              )}
            >
              {done ? (
                <Check className="size-4" strokeWidth={3} />
              ) : failed ? (
                <TriangleAlert className="size-4" />
              ) : (
                index + 1
              )}
            </span>
            <div className="min-w-0">
              <div
                className={cn(
                  'text-[13px] font-semibold sm:text-sm lg:text-base',
                  active || done ? 'text-primary-wh40k' : 'text-secondary-wh40k'
                )}
              >
                {title}
                <span className="sr-only">
                  {done
                    ? ', complete'
                    : failed
                      ? ', needs attention'
                      : active
                        ? ', current'
                        : ', upcoming'}
                </span>
              </div>
              <p className="mt-0.5 hidden text-sm leading-snug wrap-anywhere text-secondary-wh40k lg:block">
                {done ? confirmed[index] : help}
              </p>
            </div>
          </li>
        )
      })}
    </ol>
  )
}
