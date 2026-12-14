'use client'

import { useMemo, useState } from 'react'
import { RefreshCw, Star, TableProperties } from 'lucide-react'
import { Button, EmptyState, PageHeader, Skeleton } from '@tacticus/ui-kit'
import { InlineAlert } from '@/app/components/ui/InlineAlert'
import { cellKey, matchupGrid } from '@/app/lib/war/meta-insights/matchup-grid'
import { useMetaInsights } from '../use-meta-insights'
import { recorded, REPORT_FLOOR } from '../snapshot-text'
import {
  chooseMatch,
  initialSize,
  matchupUrl,
  type Pair,
  type Size
} from './comparison'
import { GridControls, ReadingGuide } from './GridControls'
import { GuildTeamsLink, MatchupDetail } from './MatchupDetail'
import { RateMatrix } from './RateMatrix'
import { MatchupList } from './MatchupList'

export default function MatchupGridClient({
  raidSeason,
  initialDefense
}: {
  raidSeason?: string | null
  initialDefense?: string
}) {
  const insights = useMetaInsights()
  const snapshot = insights.data
  const [scope, resize] = useState<Size>()
  const [picked, select] = useState<Partial<Pair>>({ defense: initialDefense })
  const [open, show] = useState(false)
  const full = useMemo(
    () => (snapshot ? matchupGrid(snapshot, { size: Infinity }) : null),
    [snapshot]
  )
  const size = scope ?? (full ? initialSize(full, initialDefense) : '8')
  const grid = useMemo(
    () =>
      snapshot && size !== 'all'
        ? matchupGrid(snapshot, { size: Number(size) })
        : full,
    [snapshot, size, full]
  )
  const pair = grid ? chooseMatch(grid, picked) : null
  const href = matchupUrl('teams', raidSeason, pair?.defense)
  const leader = grid && pair ? grid.bestAttack.get(pair.defense) : undefined
  function inspect(next: Pair) {
    select(next)
    show(true)
  }

  return (
    <div className="min-w-0 space-y-(--kit-gap) text-primary-wh40k">
      <PageHeader
        title="Matchup grid"
        className="mb-0 items-center gap-x-1 [&>div:first-child]:flex-1 [&>div:first-child]:basis-auto [&>div:last-child]:basis-auto"
        actions={
          <>
            <GuildTeamsLink href={href} />
            <Button
              type="button"
              variant="outline"
              disabled={insights.isFetching}
              className="size-11 min-h-11 shrink-0 gap-2 p-0 text-sm sm:w-auto sm:px-3"
              aria-label="Reload"
              title="Reload"
              onClick={() => void insights.refetch()}
            >
              <RefreshCw
                aria-hidden
                className={
                  'size-4 ' +
                  (insights.isFetching ? 'motion-safe:animate-spin' : '')
                }
              />
              <span className="hidden sm:inline">Reload</span>
            </Button>
          </>
        }
      />
      {snapshot && (
        <p className="text-xs tabular-nums text-secondary-wh40k">
          All guilds · {recorded(snapshot)}
        </p>
      )}
      {insights.isPending && (
        <div
          role="status"
          aria-live="polite"
          aria-label="Loading matchup data"
          className="space-y-2"
        >
          <Skeleton className="h-16 w-full rounded-lg" />
          <Skeleton className="h-64 w-full rounded-lg" />
          <span className="sr-only">Loading matchup data…</span>
        </div>
      )}
      {insights.isError && (
        <InlineAlert
          tone={snapshot ? 'warning' : 'danger'}
          role="alert"
          title={
            snapshot
              ? 'Could not refresh matchups'
              : 'Matchup data could not be loaded'
          }
        >
          {snapshot ? 'Showing the previous report. ' : ''}Use Reload to try
          again.
        </InlineAlert>
      )}
      {!insights.isPending &&
        !insights.isError &&
        (!full || !full.cells.size) && (
          <EmptyState icon={TableProperties} title="No matchup data yet">
            Matchups come from battles that officers import. Each pair needs{' '}
            {REPORT_FLOOR} recorded battles to appear. The report refreshes
            hourly.
          </EmptyState>
        )}
      {grid && pair && full && (
        <>
          <GridControls
            grid={grid}
            pair={pair}
            size={size}
            available={Math.max(full.attacks.length, full.defences.length)}
            setSize={resize}
            select={select}
            inspect={inspect}
          />
          <div className="hidden flex-wrap items-center justify-between gap-x-2 gap-y-1 md:flex">
            <h2 className="text-sm font-semibold">Clear rate by matchup</h2>
            <p className="inline-flex flex-wrap items-center gap-x-1 text-xs text-secondary-wh40k">
              <Star className="size-3.5 fill-current" aria-hidden /> Top attack
              · Use arrow keys to move and Enter for details
            </p>
          </div>
          <RateMatrix
            grid={grid}
            pair={pair}
            select={select}
            inspect={inspect}
          />
          <MatchupList grid={grid} pair={pair} inspect={inspect} />
          <ReadingGuide />
          {open && (
            <MatchupDetail
              pair={pair}
              cell={grid.cells.get(cellKey(pair.attack, pair.defense))}
              average={grid.average}
              leader={
                leader
                  ? grid.cells.get(cellKey(leader, pair.defense))
                  : undefined
              }
              href={href}
              onClose={() => show(false)}
            />
          )}
        </>
      )}
    </div>
  )
}
