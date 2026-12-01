'use client'

/**
 * "Where do I stand" strip at the top of /home. Presentational: the figures come
 * from `buildReadinessFigures`, which uses data the page already loaded. Each
 * figure links to its detail page and carries its own loading/unavailable state.
 */

import { Panel, Stat, cn } from '@tacticus/ui-kit'
import { ChromeLink as Link } from '@/app/components/navigation/ChromeLink'
import { getHrefWithSeason } from '@/app/lib/utils/navigation'
import type {
  ReadinessFigure,
  ReadinessFigureState
} from '@/app/lib/briefing/readiness-figures'

const STATE_TEXT: Record<
  Exclude<ReadinessFigureState, 'ready' | 'loading'>,
  string
> = {
  'not-recorded': 'Not recorded',
  unavailable: 'Unavailable'
}

function FigureValue({ figure }: { figure: ReadinessFigure }) {
  if (figure.state === 'ready') return <>{figure.value}</>
  if (figure.state === 'loading') {
    return (
      <>
        <span
          aria-hidden="true"
          className="inline-block h-4 w-12 animate-pulse rounded bg-(--bg-secondary) motion-reduce:animate-none"
        />
        <span className="sr-only">Loading</span>
      </>
    )
  }
  return (
    <span className="text-xs font-medium text-secondary-wh40k sm:text-sm">
      {STATE_TEXT[figure.state]}
    </span>
  )
}

export default function ReadinessStrip({
  figures,
  season
}: {
  figures: ReadinessFigure[]
  season: string | null
}) {
  return (
    <Panel
      as="section"
      aria-label="Where you stand now"
      data-testid="readiness-strip"
    >
      <ul className="grid grid-cols-2 gap-x-(--kit-gap) gap-y-1 sm:grid-cols-3 lg:grid-cols-5">
        {figures.map((figure, index) => (
          <li
            key={figure.id}
            className={cn(
              'min-w-0',
              // An odd last tile spans the row on phones instead of leaving a hole.
              index === figures.length - 1 &&
                figures.length % 2 === 1 &&
                'col-span-2 sm:col-span-1'
            )}
          >
            <Link
              href={getHrefWithSeason(figure.href, season)}
              aria-busy={figure.state === 'loading' || undefined}
              className="block min-h-11 rounded-md px-1 py-1 hover:bg-(--hover-bg) focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-(--accent)"
            >
              <Stat
                label={figure.label}
                size="lg"
                value={<FigureValue figure={figure} />}
              />
              {figure.detail && (
                <span className="block truncate text-micro text-secondary-wh40k sm:text-xs">
                  {figure.detail}
                </span>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </Panel>
  )
}
