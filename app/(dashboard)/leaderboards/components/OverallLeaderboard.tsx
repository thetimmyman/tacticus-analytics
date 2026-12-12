'use client'

import { createPortal } from 'react-dom'
import { useCallback, useRef, useState } from 'react'
import { Panel, EmptyState } from '@tacticus/ui-kit'
import { SearchX, Trophy, Users, RefreshCw } from 'lucide-react'
import { RankHistoryDialog } from './overall-leaderboard/RankHistory'
import { getLeaderboardRowKey } from './overall-leaderboard/model'
import { Skeleton } from '@tacticus/ui-kit/loading'
import { useDataContext } from '@/app/lib/hooks/useDataContext'
import { useGuildDisplayLabel } from '@/app/lib/hooks/useGuildDisplayLabel'
import { OverallLeaderboardCalculationsFAQ } from './overall-leaderboard/OverallLeaderboardCalculationsFAQ'
import { OverallLeaderboardControls } from './overall-leaderboard/OverallLeaderboardControls'
import { OverallLeaderboardDesktopTable } from './overall-leaderboard/OverallLeaderboardDesktopTable'
import { OverallLeaderboardMobileCards } from './overall-leaderboard/OverallLeaderboardMobileCards'
import { OverallLeaderboardPagination } from './overall-leaderboard/OverallLeaderboardPagination'
import type { OverallLeaderboardProps } from './overall-leaderboard/types'
import { useOverallLeaderboardData } from './overall-leaderboard/useOverallLeaderboardData'
import { useOverallLeaderboardViewModel } from './overall-leaderboard/useOverallLeaderboardViewModel'

export default function OverallLeaderboard({
  season,
  userGuild
}: OverallLeaderboardProps) {
  const { context, loading: contextLoading } = useDataContext()
  const contextGuildLabel = useGuildDisplayLabel(context.guildCode)
  const [currentPage, setCurrentPage] = useState(1)
  const resetPage = useCallback(() => setCurrentPage(1), [])
  const {
    players,
    loading,
    rpcTokenStats,
    uniqueGuilds,
    guildLabels,
    failed,
    retry,
    historyUnavailable
  } = useOverallLeaderboardData({
    season,
    userGuild,
    context,
    contextLoading,
    onPlayersLoaded: resetPage
  })
  const viewModel = useOverallLeaderboardViewModel({
    players,
    rpcTokenStats,
    currentPage,
    setCurrentPage
  })

  const [historyKey, setHistoryKey] = useState<string | null>(null)
  const selected = historyKey
    ? viewModel.enhancedPlayers.find(
        (p) => getLeaderboardRowKey(p) === historyKey
      )
    : null
  const start = useRef<HTMLDivElement>(null)
  const filtered =
    !!viewModel.searchTerm.trim() || viewModel.selectedGuild !== 'all'
  const common = {
    season,
    userGuild,
    guildLabels,
    scoringBasisLabel: viewModel.scoring.label,
    sortField: viewModel.sortField,
    sortDirection: viewModel.sortDirection,
    onSortChange: viewModel.handleSortChange,
    onHistory: historyUnavailable
      ? undefined
      : (player: (typeof players)[number]) =>
          setHistoryKey(getLeaderboardRowKey(player))
  }
  if (!contextLoading && context.accessLevel === 'none')
    return (
      <Panel>
        <EmptyState icon={Users} title="Guild membership required">
          Join a guild to see player standings.
        </EmptyState>
      </Panel>
    )
  if (failed)
    return (
      <Panel>
        <EmptyState
          icon={RefreshCw}
          title="Standings unavailable"
          action={
            <button
              type="button"
              onClick={retry}
              className="min-h-11 rounded-lg border border-(--card-border) px-3 text-sm text-primary-wh40k hover:bg-(--hover-bg)"
            >
              Retry standings
            </button>
          }
        >
          <span role="alert">Could not load season {season}. Try again.</span>
        </EmptyState>
      </Panel>
    )
  return (
    <div className="min-w-0 space-y-(--kit-gap)">
      <OverallLeaderboardControls
        season={season}
        context={context}
        contextGuildLabel={contextGuildLabel}
        totalPlayers={viewModel.totalPlayers}
        scoring={viewModel.scoring}
        loading={loading}
        searchTerm={viewModel.searchTerm}
        selectedGuild={viewModel.selectedGuild}
        uniqueGuilds={uniqueGuilds}
        guildLabels={guildLabels}
        tokenProxy={viewModel.tokenProxy}
        onScoringModeChange={viewModel.handleScoringModeChange}
        onSearchChange={viewModel.handleSearchChange}
        onGuildChange={viewModel.handleGuildChange}
        onReset={viewModel.resetFilters}
      />
      {historyUnavailable && (
        <p role="status" className="text-sm text-secondary-wh40k">
          Rank history is unavailable. Current standings are still shown.
        </p>
      )}
      {loading ? (
        <div className="space-y-2" aria-busy="true">
          <Skeleton className="h-11" />
          <Skeleton className="h-16" />
          <Skeleton className="h-16" />
        </div>
      ) : !viewModel.totalPlayers ? (
        <Panel>
          {filtered ? (
            <EmptyState icon={SearchX} title="No matching players" size="sm">
              Try another name or reset the filters to see everyone.
            </EmptyState>
          ) : (
            <EmptyState icon={Trophy} title="No standings yet" size="sm">
              No qualifying battles are available for season {season}.
            </EmptyState>
          )}
        </Panel>
      ) : (
        <>
          <div
            ref={start}
            tabIndex={-1}
            aria-label={'Standings, page ' + currentPage}
            role="region"
            className="min-w-0 rounded-lg"
          >
            <OverallLeaderboardMobileCards
              players={viewModel.currentPlayers}
              {...common}
            />
            <OverallLeaderboardDesktopTable
              rows={viewModel.currentPlayers}
              {...common}
              scoreRange={viewModel.scoreRange}
              scoringBasisTableLabel={viewModel.scoring.tableLabel}
            />
          </div>
          <OverallLeaderboardPagination
            currentPage={currentPage}
            totalPages={viewModel.totalPages}
            setCurrentPage={(next) => {
              setCurrentPage(next)
              requestAnimationFrame(() => {
                const node = start.current
                if (!node) return
                const viewport = node.querySelector('table')?.parentElement
                if (viewport) viewport.scrollTop = 0
                node.focus({ preventScroll: true })
                node.scrollIntoView?.({ block: 'start' })
              })
            }}
          />
        </>
      )}
      <OverallLeaderboardCalculationsFAQ />
      {selected &&
        createPortal(
          <RankHistoryDialog
            player={selected}
            players={viewModel.enhancedPlayers}
            season={season}
            scoringBasisLabel={viewModel.scoring.label}
            guildLabels={guildLabels}
            onClose={() => setHistoryKey(null)}
          />,
          document.body
        )}
    </div>
  )
}
