import Link from 'next/link'
import { PageHeader } from '@tacticus/ui-kit'
import { teamHref, type Choice, type Side } from './combinations'

export default function SideTogglePills({
  active,
  basePath,
  choice,
  season
}: {
  active: Side
  basePath: '/wars/lineups' | '/wars/cores'
  choice?: Choice
  season: string | null
}) {
  return (
    <PageHeader
      title={basePath === '/wars/lineups' ? 'Lineups' : 'Cores'}
      className="items-center justify-between gap-x-1 [&>div:first-child]:basis-auto [&>div:last-child]:basis-auto"
      actions={
        <div
          role="group"
          aria-label="Composition side"
          className="flex shrink-0 gap-0.5 rounded-lg border border-(--card-border) bg-(--surface-well) p-0.5"
        >
          {(['offense', 'defense'] as const).map((side) => {
            const label = side === 'offense' ? 'Offense' : 'Defense'
            const common =
              'inline-flex min-h-11 items-center justify-center rounded-md border px-2.5 text-sm font-semibold sm:px-4'
            return side === active ? (
              <span
                key={side}
                aria-current="page"
                className={
                  common +
                  ' border-[color-mix(in_srgb,var(--accent)_45%,var(--card-border))] bg-(--card-bg) text-primary-wh40k shadow-[inset_0_-2px_0_var(--accent)]'
                }
              >
                {label}
              </span>
            ) : (
              <Link
                key={side}
                href={teamHref(basePath + '/' + side, season, choice)}
                className={
                  common +
                  ' border-transparent text-secondary-wh40k hover:bg-(--hover-bg) hover:text-primary-wh40k'
                }
              >
                {label}
              </Link>
            )
          })}
        </div>
      }
    />
  )
}
