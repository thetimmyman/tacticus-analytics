'use client'

/**
 * "Where do I stand" strip at the top of /home. Presentational: the figures come
 * from `buildReadinessFigures`, which uses data the page already loaded. Each
 * figure links to its detail page and carries its own loading/unavailable state.
 */

import { ArrowUpRight } from 'lucide-react'
import { Panel, cn } from '@tacticus/ui-kit'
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
  // A numeric rank can give the boss name some space. A status needs the whole third.
  const compactRank =
    figures.find((figure) => figure.id === 'your-rank')?.state === 'ready'
  return (
    <Panel
      as="section"
      aria-label="Where you stand now"
      data-testid="readiness-strip"
      flush
    >
      <ul className="grid grid-cols-12 gap-px bg-(--card-border) sm:grid-cols-5">
        {figures.map((figure, index) => (
          <li
            key={figure.id}
            className={cn(
              'min-w-0 bg-(--card-bg) sm:col-span-1',
              index < 2 || figures.length !== 5 ? 'col-span-6' : 'col-span-4',
              compactRank && figure.id === 'boss' && 'col-span-5',
              compactRank && figure.id === 'your-rank' && 'col-span-3'
            )}
          >
            <Link
              href={getHrefWithSeason(figure.href, season)}
              aria-busy={figure.state === 'loading' || undefined}
              className="group block min-h-11 h-full px-2.5 py-2 transition-colors hover:filter-none hover:bg-(--hover-bg) focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-(--primary) sm:px-3 sm:py-2.5"
            >
              <span className="flex items-center justify-between gap-1 font-mono text-micro font-semibold uppercase tracking-[0.08em] text-secondary-wh40k">
                {figure.label}
                <ArrowUpRight
                  aria-hidden="true"
                  className="hidden size-3.5 shrink-0 opacity-70 transition-opacity group-hover:opacity-100 group-hover:text-primary-wh40k min-[425px]:block"
                />
              </span>
              <span className="mt-0.5 block wrap-anywhere text-lg font-bold leading-tight tracking-tight tabular-nums text-primary-wh40k sm:text-xl">
                <FigureValue figure={figure} />
              </span>
              {figure.detail && (
                <span className="mt-0.5 block wrap-anywhere text-micro leading-tight text-secondary-wh40k sm:text-xs">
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
