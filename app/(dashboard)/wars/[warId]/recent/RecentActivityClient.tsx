'use client'

import { useEffect, useMemo, useState } from 'react'
import { Button, Panel, Skeleton } from '@tacticus/ui-kit'
import { RefreshCw } from 'lucide-react'
import { useRecentActivity, type RecentActivityFilter } from '../../_hooks'
import { WarReadNotice } from '../../_components/WarReadNotice'
import ActivityTable from '../../_components/ActivityTable'
import ActivityFilterBar, {
  DEFAULT_FILTERS,
  applyActivityFilters,
  type ActivityFilters
} from '../../_components/ActivityFilterBar'

const scopes: Record<RecentActivityFilter, string> = {
  all: 'All',
  guild: 'Our attacks',
  opponent: 'Opponent',
  perfect: 'Perfect',
  failed: 'Failed'
}

export default function RecentActivityClient({ warId }: { warId: string }) {
  const [scope, choose] = useState<RecentActivityFilter>('all')
  const [filters, change] = useState<ActivityFilters>(DEFAULT_FILTERS)
  const query = useRecentActivity(warId, scope)
  const {
    data,
    error,
    isFetching,
    isLoading,
    hasNextPage,
    fetchNextPage,
    isFetchingNextPage,
    isFetchNextPageError,
    refetch
  } = query
  const [loadAll, setLoadAll] = useState(false)
  const filtering =
    !!filters.playerSearch.trim() || filters.selectedZone !== 'all'
  const all = useMemo(() => {
    const rows = data?.pages.flatMap((page) => page.attempts) ?? []
    return [...new Map(rows.map((row) => [row.id, row])).values()]
  }, [data])
  const rows = applyActivityFilters(all, filters)
  const count = data?.pages.length ?? 0
  const stalled = !!data?.pages.at(-1)?.nextCursor && !hasNextPage
  const complete = !hasNextPage && !stalled && !error
  const drain = loadAll || filtering
  useEffect(() => {
    if (drain && !error && !isFetching && hasNextPage)
      void fetchNextPage({ cancelRefetch: false })
  }, [count, drain, error, isFetching, hasNextPage, fetchNextPage])

  const next = () => void fetchNextPage({ cancelRefetch: false })
  const refresh = () => void refetch({ cancelRefetch: false })
  const ourOnly = scope === 'failed' || scope === 'perfect'
  return (
    <Panel title="Recent activity" headingLevel={2}>
      <div className="space-y-3 text-primary-wh40k">
        <div
          role="group"
          aria-label="Battle type"
          className="grid grid-cols-3 items-stretch gap-1.5 sm:flex sm:flex-wrap sm:items-center"
        >
          {(Object.keys(scopes) as RecentActivityFilter[]).map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={scope === value}
              onClick={() => {
                if (value !== scope) {
                  choose(value)
                  setLoadAll(false)
                }
              }}
              className="inline-flex min-h-11 min-w-11 flex-auto items-center justify-center rounded-lg border border-(--card-border) bg-(--surface-well) px-2 text-sm font-medium text-secondary-wh40k hover:bg-(--hover-bg) hover:text-primary-wh40k aria-pressed:border-[color-mix(in_srgb,var(--accent)_45%,var(--card-border))] aria-pressed:bg-(--card-bg) aria-pressed:font-semibold aria-pressed:text-primary-wh40k aria-pressed:shadow-[inset_0_-2px_0_var(--accent)] sm:flex-none sm:px-3"
            >
              {scopes[value]}
            </button>
          ))}
          <button
            type="button"
            className="grid min-h-11 min-w-11 shrink-0 place-items-center sm:ml-auto sm:size-11 rounded-lg border border-(--card-border) hover:bg-(--hover-bg) disabled:opacity-60"
            onClick={refresh}
            disabled={isFetching}
            aria-label="Refresh battles"
          >
            <RefreshCw
              className={
                'size-4 ' + (isFetching ? 'motion-safe:animate-spin' : '')
              }
              aria-hidden="true"
            />
          </button>
        </div>
        {ourOnly && (
          <p className="text-sm text-secondary-wh40k">
            Only your guild’s attacks are included.
          </p>
        )}
        {isLoading && (
          <div role="status">
            <span className="sr-only">Loading battles…</span>
            <Skeleton className="h-44 rounded-lg" />
          </div>
        )}
        {error && !isFetchNextPageError && (
          <WarReadNotice
            area="activity"
            stale={!!data}
            retry={refresh}
            busy={isFetching}
          />
        )}
        {data && (
          <>
            {(all.length > 0 || filtering || hasNextPage) && (
              <ActivityFilterBar
                attempts={all}
                partial={hasNextPage || stalled}
                filters={filters}
                onChange={change}
              />
            )}
            {(stalled || isFetchNextPageError) && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-(--card-border) p-2">
                <p role="alert" className="min-w-0 flex-1 basis-48 text-sm">
                  Results are incomplete. {all.length} battles loaded.{' '}
                  {stalled
                    ? 'The feed stopped advancing.'
                    : 'The next page didn’t load.'}
                </p>
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11"
                  onClick={stalled ? refresh : next}
                  disabled={isFetching}
                >
                  {stalled ? 'Reload feed' : 'Retry page'}
                </Button>
              </div>
            )}
            <p
              role="status"
              aria-atomic="true"
              className="text-sm text-secondary-wh40k"
            >
              {complete
                ? all.length === 0
                  ? 'No battles recorded for this selection.'
                  : rows.length === 0
                    ? 'No matching battles. Try another name or zone.'
                    : filtering
                      ? rows.length + ' of ' + all.length + ' battles'
                      : all.length + (all.length === 1 ? ' battle' : ' battles')
                : rows.length +
                  ' shown · ' +
                  all.length +
                  ' loaded' +
                  (isFetching
                    ? drain
                      ? ' · Loading all…'
                      : ' · Loading…'
                    : hasNextPage && !error
                      ? ' · More available'
                      : '')}
            </p>
            {rows.length > 0 && <ActivityTable rows={rows} />}
            {hasNextPage && !error && !drain && (
              <div className="flex flex-wrap justify-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={next}
                  disabled={isFetching}
                  className="min-h-11"
                >
                  {isFetchingNextPage ? 'Loading…' : 'Load more'}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setLoadAll(true)}
                  disabled={isFetching}
                  className="min-h-11"
                >
                  Load all
                </Button>
              </div>
            )}
          </>
        )}
      </div>
    </Panel>
  )
}
