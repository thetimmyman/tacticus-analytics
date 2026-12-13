'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { Button, Panel, PageHeader } from '@tacticus/ui-kit'
import { RefreshCw, SearchX, UserRound } from 'lucide-react'
import { useMemberLabels } from '@/app/hooks/useMemberLabels'
import { useHasMounted } from '@/app/lib/hooks/useHasMounted'
import type {
  AwardCollection,
  AwardTier
} from '@/app/lib/achievements/collection'
import { AwardFilters, startingFilters } from './AwardFilters'
import { AwardCard } from './AwardCard'
import { AwardDetails } from './AwardDetails'
import { AwardOverview } from './AwardOverview'
import {
  awardProgress,
  findAwards,
  matchesProgress,
  selectClass,
  sortAwards,
  type AwardProgress,
  type InspectAward
} from './award-progress'
export {
  RECENT_UNLOCK_WINDOW_MS,
  isRecentAchievementUnlock
} from './useRecentAchievementUnlock'

export interface AchievementPlayerOption {
  playerId: string
  displayName: string
  guildCode: string | null
  role: string | null
  isSelf?: boolean
  claimed?: boolean
}

interface AchievementsClientProps {
  initialPlayerId: string
  players: AchievementPlayerOption[]
  canSelectPlayers: boolean
  viewerGuildLabel: string | null
  rosterUnavailable?: boolean
  viewerUserId?: string
}
type Selection = { playerId: string }
type Result = { selection: Selection; data: AwardCollection | null }

function useAwards(selection: Selection) {
  const [result, finish] = useState<Result>()
  useEffect(() => {
    const controller = new AbortController()
    const params = new URLSearchParams({ view: 'collection' })
    const { playerId } = selection
    if (playerId) params.set('playerId', playerId)
    async function load() {
      try {
        const response = await fetch(
          '/api/player/achievements?' + params.toString(),
          { signal: controller.signal }
        )
        if (!response.ok) throw new Error()
        const data = (await response.json()) as AwardCollection
        if (
          data.targetPlayer !== null &&
          (!data.targetPlayer?.playerId ||
            (playerId && data.targetPlayer.playerId !== playerId) ||
            !Array.isArray(data.series) ||
            !Array.isArray(data.categories) ||
            !data.summary)
        )
          throw new Error()
        if (!controller.signal.aborted) finish({ selection, data })
      } catch {
        if (!controller.signal.aborted) finish({ selection, data: null })
      }
    }
    void load()
    return () => controller.abort()
  }, [selection])
  return result?.selection === selection ? result.data : undefined
}

function Loading() {
  return (
    <div role="status" className="space-y-(--kit-gap)">
      <div className="rounded-xl border border-(--card-border) bg-(--card-bg) p-5 text-sm text-secondary-wh40k">
        Loading achievements…
      </div>
      <div
        className="grid grid-cols-1 gap-(--kit-gap) sm:grid-cols-2 xl:grid-cols-3"
        aria-hidden="true"
      >
        {[1, 2, 3].map((n) => (
          <div
            key={n}
            className="h-44 rounded-xl bg-(--card-bg) motion-safe:animate-pulse"
          />
        ))}
      </div>
    </div>
  )
}

export default function AchievementsClient({
  initialPlayerId,
  players,
  canSelectPlayers,
  viewerGuildLabel,
  viewerUserId,
  rosterUnavailable
}: AchievementsClientProps) {
  const [selection, select] = useState<Selection>({ playerId: initialPlayerId })
  const [filters, setFilters] = useState(startingFilters)
  const [detail, setDetail] = useState<{
    row: AwardProgress
    tier: AwardTier
  } | null>(null)
  const data = useAwards(selection)
  const { labelFor } = useMemberLabels()
  const mounted = useHasMounted()
  const self = players.find((p) => p.isSelf)
  const chooser = canSelectPlayers && players.length > 0

  useEffect(() => {
    if (!chooser) return
    function restore() {
      const requested = new URLSearchParams(window.location.search).get(
        'player'
      )
      const playerId =
        players.find((p) => p.playerId === requested)?.playerId ??
        self?.playerId ??
        initialPlayerId
      select((previous) =>
        previous.playerId === playerId ? previous : { playerId }
      )
      setDetail(null)
    }
    window.addEventListener('popstate', restore)
    return () => window.removeEventListener('popstate', restore)
  }, [chooser, players, self, initialPlayerId])

  function choose(playerId: string) {
    if (selection.playerId === playerId) return
    const url = new URL(window.location.href)
    if (playerId === self?.playerId) url.searchParams.delete('player')
    else url.searchParams.set('player', playerId)
    window.history.pushState(null, '', url.pathname + url.search + url.hash)
    select({ playerId })
    setDetail(null)
  }

  const retry = () => select({ ...selection })
  const rows = useMemo(
    () => data?.series?.map((series) => awardProgress(series)) ?? [],
    [data]
  )
  const results = useMemo(() => {
    const eligible = rows.filter(
      (row) =>
        (filters.category === 'all' ||
          row.series.category === filters.category) &&
        matchesProgress(row, filters.status)
    )
    return sortAwards(findAwards(eligible, filters.search), filters.sort)
  }, [rows, filters])
  const inspect: InspectAward = (row, initial) => {
    const tier = initial ?? row.next ?? row.highest
    if (tier) setDetail({ row, tier })
  }
  const current = players.find((p) => p.playerId === selection.playerId)
  const name =
    labelFor(data?.targetPlayer?.displayName || current?.displayName) ||
    'Commander'

  return (
    <div className="min-w-0 space-y-(--kit-gap)">
      <PageHeader
        title="Achievements"
        kicker={viewerGuildLabel}
        actions={
          chooser && (
            <label className="relative w-full min-w-0 sm:w-72">
              <UserRound
                aria-hidden
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-secondary-wh40k"
              />
              <select
                value={selection.playerId}
                onChange={(e) => choose(e.target.value)}
                aria-label="Player"
                className={selectClass + ' w-full pl-9!'}
              >
                {players.map((p) => (
                  <option key={p.playerId} value={p.playerId}>
                    {labelFor(p.displayName)}
                    {p.isSelf ? ' (you)' : ''}
                    {p.claimed === false ? ' (unclaimed)' : ''}
                  </option>
                ))}
              </select>
            </label>
          )
        }
      />
      {rosterUnavailable && (
        <p role="status" className="text-sm text-secondary-wh40k">
          The guild list is unavailable. Reload to try again.
        </p>
      )}
      {data === undefined ? (
        <Loading />
      ) : data === null ? (
        <Panel>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p role="alert" className="text-sm text-primary-wh40k">
              Couldn’t load achievements for {name}.
            </p>
            <Button
              type="button"
              variant="outline"
              className="min-h-11 gap-2 text-sm"
              onClick={retry}
            >
              <RefreshCw aria-hidden className="size-4" />
              Try again
            </Button>
          </div>
        </Panel>
      ) : !data.targetPlayer ? (
        <Panel
          title="Link a Tacticus player to see achievements"
          headingLevel={2}
        >
          <p className="text-sm text-secondary-wh40k">
            Use your guild invitation to connect a player and see their raid and
            roster progress.
          </p>
          <Link
            href="/onboarding/claim"
            className="mt-2 inline-flex min-h-11 items-center rounded-lg bg-(--accent) px-4 text-sm font-semibold text-on-accent-wh40k hover:underline"
          >
            Link player profile
          </Link>
        </Panel>
      ) : (
        <>
          {data.historyUnavailable && (
            <div
              role="status"
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-(--card-border) bg-(--card-bg) px-3 py-1.5 text-sm text-primary-wh40k"
            >
              <p>
                Saved unlocks are unavailable. Totals reflect current progress
                only.
              </p>
              <Button
                type="button"
                variant="outline"
                onClick={retry}
                className="min-h-11 text-sm"
              >
                Retry history
              </Button>
            </div>
          )}
          <AwardOverview
            summary={data.summary}
            rows={rows}
            player={name}
            inspect={inspect}
            mounted={mounted}
          />
          <AwardFilters
            filters={filters}
            change={(patch) => setFilters((prev) => ({ ...prev, ...patch }))}
            rows={rows}
            categories={data.categories}
            matched={results.length}
          />
          {results.length ? (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,18rem),1fr))] gap-(--kit-gap)">
              {results.map((row) => (
                <AwardCard
                  key={row.series.seriesKey}
                  row={row}
                  inspect={inspect}
                  mounted={mounted}
                />
              ))}
            </div>
          ) : (
            <Panel>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-3 text-sm text-primary-wh40k">
                  <SearchX aria-hidden className="size-5 shrink-0" />
                  <span>
                    {rows.length
                      ? 'No series match these filters.'
                      : 'No achievements are available.'}
                  </span>
                </div>
                {rows.length > 0 && (
                  <Button
                    type="button"
                    variant="outline"
                    className="min-h-11 text-sm"
                    onClick={() => setFilters(startingFilters)}
                  >
                    Clear filters
                  </Button>
                )}
              </div>
            </Panel>
          )}
          {detail && (
            <AwardDetails
              row={detail.row}
              initial={detail.tier}
              isSelf={data.targetPlayer.isSelf}
              viewerUserId={viewerUserId}
              close={() => setDetail(null)}
            />
          )}
        </>
      )}
    </div>
  )
}
