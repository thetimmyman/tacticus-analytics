'use client'

import type { ReactNode } from 'react'
import { Button, EmptyState } from '@tacticus/ui-kit'
import { LoadingSpinner } from '@tacticus/ui-kit/loading'
import { MetaFilterBar, type MetaFilterControls } from './MetaFilterBar'
import type { MetaFilters } from '../types'

export function AtlasResults({
  controls,
  filters,
  raritySets,
  teams,
  season,
  loading,
  count,
  children
}: {
  controls: MetaFilterControls
  filters: MetaFilters | null
  raritySets: string[]
  teams: string[]
  season: string
  loading: boolean
  count: number
  children: ReactNode
}) {
  const failure = controls.failure
  const active =
    controls.bossFilter.trim() ||
    controls.selectedMetaTeams.size > 0 ||
    (controls.selectedRaritySets.size > 0 &&
      (controls.selectedRaritySets.size !== raritySets.length ||
        raritySets.some((set) => !controls.selectedRaritySets.has(set))))
  function reset() {
    controls.onBossFilterChange('')
    controls.onSelectAllRaritySets()
    controls.onClearMetaTeams()
  }
  return (
    <>
      <MetaFilterBar
        {...controls}
        raritySets={raritySets}
        metaTeams={teams}
        currentSeason={season}
        currentSeasonBosses={filters?.current_season_bosses ?? []}
        allBosses={filters?.bosses ?? []}
        busy={loading}
      />
      {failure && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-(--card-border) bg-(--card-bg) p-(--kit-pad) text-sm text-primary-wh40k"
        >
          <span>
            {count
              ? 'Couldn’t refresh the teams. Showing the last results.'
              : 'Couldn’t load the teams for this season.'}
          </span>
          <Button
            variant="outline"
            className="min-h-11 text-sm"
            onClick={() => void failure.retry()}
            disabled={failure.refreshing}
          >
            {failure.refreshing ? 'Retrying…' : 'Retry teams'}
          </Button>
        </div>
      )}
      {loading ? (
        <div
          role="status"
          className="flex min-h-24 items-center justify-center gap-3 text-sm text-secondary-wh40k"
        >
          <LoadingSpinner />
          Loading teams for season {season}…
        </div>
      ) : count > 0 ? (
        children
      ) : failure ? null : active ? (
        <EmptyState
          title="No teams match these filters"
          action={
            <Button
              variant="outline"
              className="min-h-11 text-sm"
              onClick={reset}
            >
              Reset filters
            </Button>
          }
        >
          Try another boss, stage or team category in season {season}.
        </EmptyState>
      ) : (
        <EmptyState title="No qualifying teams yet">
          A lineup needs at least 10 attacks in one encounter. Choose another
          season to see earlier results.
        </EmptyState>
      )}
    </>
  )
}
