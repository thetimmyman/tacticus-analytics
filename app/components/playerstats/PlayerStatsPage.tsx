'use client'

import { useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import {
  ArrowUpRight,
  BookOpen,
  ChevronDown,
  Users,
  UserRound
} from 'lucide-react'
import { Button, EmptyState, Panel } from '@tacticus/ui-kit'
import { Skeleton } from '@tacticus/ui-kit/loading'
import { PlayerPicker } from './PlayerPicker'
import PlayerBattleLog from '@/app/components/PlayerBattleLog'
import TokenAlertNudgeCard from '@/app/components/token-usage/TokenAlertNudgeCard'
import { usePlayerStatsController } from '@/app/components/playerstats/hooks/usePlayerStatsController'
import { PlayerStatsDisplay } from './PlayerStatsDisplay'
import { useGuildDisplayLabel } from '@/app/lib/hooks/useGuildDisplayLabel'
import { canManageHeraldRole } from '@/app/lib/auth/role-predicates'
import { StickyPlayerHeader } from './StickyPlayerHeader'
import { PageAudienceNotice } from '@/app/components/ui/PageAudienceNotice'
import {
  PLAYER_STATS_AUDIENCE,
  PLAYER_STATS_AUDIENCE_FOOTNOTE
} from './player-stats-audience'

interface PlayerStatsPageProps {
  userRole: string
  userGuild: string
  userGuildName: string
  userDisplayName?: string
  clusterCode: string
  selectedSeason: string
  initialPlayerName?: string
  initialGuildCode?: string
  /** Officer search UI; default false locks the page to the signed-in user ("Your Stats"). */
  enableSearch?: boolean
}

export function PlayerStatsPage({
  userRole,
  userGuild,
  userGuildName,
  userDisplayName,
  clusterCode,
  selectedSeason,
  initialPlayerName,
  initialGuildCode,
  enableSearch = false
}: PlayerStatsPageProps) {
  const normalizedUserRole = userRole.toLowerCase()
  const canSearchOthers =
    enableSearch && canManageHeraldRole(normalizedUserRole)
  const isRestricted = !canSearchOthers
  const battleLog = useRef<HTMLDivElement>(null)
  const reportStart = useRef<HTMLDivElement>(null)
  const controller = usePlayerStatsController({
    selectedGuild: canSearchOthers ? initialGuildCode || userGuild : userGuild,
    selectedSeason,
    userRole: normalizedUserRole,
    userDisplayName,
    clusterCode,
    initialSearch:
      (canSearchOthers && initialPlayerName) || userDisplayName || '',
    isRestricted
  })

  const {
    state: controllerState,
    selectPlayer,
    fetchPlayerStats,
    clusterCode: resolvedClusterCodeFromController
  } = controller

  const selectedPlayer = controllerState.selection.player ?? ''
  const selectedSeasonValue = controllerState.selection.season ?? selectedSeason
  const playerStats = controllerState.stats
  const tokenAvailability = controllerState.tokens
  const supabaseError = controllerState.supabaseError
  const status = controllerState.status
  const assignments = controllerState.context?.assignments ?? null
  const playerMapping =
    controllerState.context?.mapping ?? controllerState.playerMapping ?? null
  const resolvedGuild =
    controllerState.context?.resolvedGuild ??
    controllerState.selection.guild ??
    userGuild
  const fetchedResolvedGuildName = useGuildDisplayLabel(resolvedGuild)
  const fetchedUserGuildName = useGuildDisplayLabel(userGuild)
  const resolvedGuildName =
    controllerState.context?.resolvedGuildName ??
    (resolvedGuild === userGuild
      ? userGuildName || fetchedUserGuildName
      : fetchedResolvedGuildName)
  const displayUserGuildName = userGuildName || fetchedUserGuildName
  const resolvedClusterCode =
    controllerState.context?.resolvedClusterCode ??
    resolvedClusterCodeFromController ??
    clusterCode

  const historicalPerformanceData = useMemo(() => {
    const stats = controllerState.stats
    if (!stats?.historicalPerformance) return null

    const seasons = Object.keys(stats.historicalPerformance)
      .filter(Boolean)
      .sort((a, b) => Number(b) - Number(a))

    if (seasons.length === 0) return null

    const radarData = seasons.map((seasonKey) => {
      const entry = stats.historicalPerformance?.[seasonKey]
      return {
        season: `S${seasonKey}`,
        seasonNumber: Number(seasonKey),
        vsGuild: entry?.vsGuild ?? 0,
        vsCluster: entry?.vsCluster ?? 0,
        clusterRank: entry?.clusterRank,
        clusterTotal: entry?.totalPlayersInCluster,
        guildRank: entry?.guildRank,
        guildTotal: entry?.totalPlayersInGuild,
        tokens: stats.historicalTokens?.[seasonKey] ?? 0,
        totalDamage: stats.historicalTotalDamage?.[seasonKey] ?? 0,
        reliability: stats.historicalReliability?.[seasonKey] ?? null
      }
    })

    const recent = radarData.slice(0, 5)
    const average = (values: typeof radarData, key: 'vsGuild' | 'vsCluster') =>
      values.length > 0
        ? values.reduce((sum, item) => sum + (item[key] ?? 0), 0) /
          values.length
        : 0

    return {
      fiveSeasonAvgGuild: average(recent, 'vsGuild'),
      fiveSeasonAvgCluster: average(recent, 'vsCluster'),
      radarData
    }
  }, [controllerState.stats])

  const isLoading = status === 'loading'
  const showInitialSkeleton = isLoading && !playerStats
  const showEmptyState =
    !isLoading &&
    !playerStats &&
    !supabaseError &&
    (!selectedPlayer || status === 'success' || !resolvedGuild)

  const currentPlayerId = playerMapping?.player_id?.trim() || null
  const currentPlayerName =
    playerMapping?.display_name?.trim() ||
    selectedPlayer ||
    userDisplayName ||
    'Player report'
  const playerComponentKey = currentPlayerId || currentPlayerName
  const showBackToMyStats =
    canSearchOthers &&
    Boolean(selectedPlayer && userDisplayName) &&
    selectedPlayer !== (userDisplayName || '')

  const rosterId = canManageHeraldRole(normalizedUserRole)
    ? playerMapping?.player_id
    : null
  const planner = playerMapping?.tacticus_share_url
  const linkClass =
    'inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-(--card-border) bg-(--card-bg) px-2 text-xs font-semibold text-primary-wh40k hover:bg-(--hover-bg) sm:px-3 sm:text-sm'
  return (
    <div className="min-w-0" ref={reportStart}>
      <StickyPlayerHeader
        title={canSearchOthers ? 'Player lookup' : 'Your stats'}
        playerName={currentPlayerName}
        guildName={resolvedGuildName}
        season={selectedSeasonValue}
        clusterCode={resolvedClusterCode}
        showBackButton={showBackToMyStats}
        onBackClick={() => {
          if (userDisplayName) selectPlayer(userDisplayName)
          reportStart.current?.scrollIntoView?.({ block: 'start' })
        }}
      />
      <div className="min-w-0 space-y-(--kit-gap) [&_:is(button,a,summary,input,select,[tabindex])]:scroll-mt-16">
        <div className="min-w-0 rounded-b-xl border border-t-0 border-(--card-border) bg-(--card-bg) px-(--kit-pad)">
          <h2 className="sr-only">
            {canSearchOthers ? 'Player Search' : 'Player Statistics'}
          </h2>
          {canSearchOthers && (
            <div className="pt-2">
              <PlayerPicker
                players={controllerState.availablePlayers ?? []}
                guildMap={controllerState.playerGuildMap}
                onSelect={selectPlayer}
              />
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-x-3">
            <PageAudienceNotice
              compact
              label="Visible to"
              audience={PLAYER_STATS_AUDIENCE}
              footnote={PLAYER_STATS_AUDIENCE_FOOTNOTE}
              className="min-w-0 flex-auto"
            />
            {playerStats && (
              <div className="flex max-w-full flex-wrap items-center gap-1.5 py-1.5">
                <button
                  type="button"
                  className={linkClass}
                  onClick={() => {
                    battleLog.current?.focus({ preventScroll: true })
                    battleLog.current?.scrollIntoView?.({ block: 'start' })
                  }}
                >
                  <BookOpen aria-hidden size={15} />
                  Battle log
                </button>
                {rosterId && (
                  <Link
                    href={`/roster/${encodeURIComponent(rosterId)}`}
                    className={linkClass}
                  >
                    <Users size={15} aria-hidden />
                    Roster
                  </Link>
                )}
                {planner && (
                  <a
                    href={planner}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={linkClass}
                  >
                    Planner
                    <ArrowUpRight size={15} aria-hidden />
                    <span className="sr-only"> (opens in a new tab)</span>
                  </a>
                )}
              </div>
            )}
          </div>
        </div>
        {supabaseError && (
          <Panel>
            <EmptyState
              icon={UserRound}
              title="Player report unavailable"
              size="sm"
              action={
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11"
                  onClick={fetchPlayerStats}
                >
                  Retry player report
                </Button>
              }
            >
              <span role="alert">
                Could not load {currentPlayerName} for season{' '}
                {selectedSeasonValue}.
                {canSearchOthers
                  ? ' Choose another player or retry.'
                  : ' Try again in a moment.'}
              </span>
            </EmptyState>
          </Panel>
        )}
        {isLoading && playerStats && (
          <p role="status" className="text-sm text-secondary-wh40k">
            Refreshing player data…
          </p>
        )}
        {showInitialSkeleton && (
          <div className="space-y-3" aria-busy="true">
            <p role="status" className="text-sm text-secondary-wh40k">
              Loading {currentPlayerName}…
            </p>
            <Skeleton className="h-28" />
            <Skeleton className="h-36" />
          </div>
        )}
        {showEmptyState && (
          <Panel>
            <EmptyState
              icon={UserRound}
              size="sm"
              title={canSearchOthers ? 'Choose a player' : 'No report yet'}
            >
              {canSearchOthers
                ? 'Find a player by name or browse the list above.'
                : 'Your report will appear when your account has recorded raid activity.'}
            </EmptyState>
          </Panel>
        )}
        {playerStats && (
          <PlayerStatsDisplay
            key={playerComponentKey}
            playerStats={playerStats}
            historyStatus={controller.historyStatus}
            retryHistory={controller.retryHistory}
            tokenAvailability={tokenAvailability}
            assignments={assignments}
            playerMapping={playerMapping}
            playerName={currentPlayerName}
            guildName={resolvedGuildName}
            resolvedGuildCode={resolvedGuild}
            selectedSeason={selectedSeasonValue}
            userRole={normalizedUserRole}
            clusterCode={resolvedClusterCode}
            historicalPerformanceData={historicalPerformanceData}
            userGuildCode={userGuild}
            userGuildName={displayUserGuildName}
          />
        )}
        {!enableSearch && <TokenAlertNudgeCard />}
        {playerStats && (
          <div
            ref={battleLog}
            role="region"
            aria-label="Battle log"
            tabIndex={-1}
            className="min-w-0 scroll-mt-16 rounded-xl"
          >
            <PlayerBattleLog
              key={playerComponentKey}
              playerName={selectedPlayer}
              selectedGuild={resolvedGuild}
              selectedSeason={selectedSeasonValue}
              showAllGuilds={false}
            />
          </div>
        )}
        <HowThisWorksSection />
      </div>
    </div>
  )
}

function HowThisWorksSection() {
  const [isOpen, setIsOpen] = useState(false)
  return (
    <Panel>
      <button
        type="button"
        aria-expanded={isOpen}
        onClick={() => setIsOpen((prev) => !prev)}
        className="flex min-h-11 w-full items-center justify-between gap-2 rounded-lg text-left text-sm font-semibold text-primary-wh40k"
      >
        How player statistics work
        <ChevronDown
          size={18}
          aria-hidden
          className={isOpen ? 'rotate-180' : ''}
        />
      </button>
      {isOpen && (
        <div className="space-y-4 border-t border-(--card-border) pt-3 text-sm text-secondary-wh40k">
          <div>
            <h3 className="text-sm font-semibold text-primary-wh40k">
              Overview Statistics
            </h3>
            <ul className="list-disc space-y-1 pl-5">
              <li>
                Vs averages compare your damage output to guild and cluster
                peers on matching bosses.
              </li>
              <li>
                Reliability blends consistency, standard deviation, and battle
                count to spotlight dependable players.
              </li>
              <li>
                Token usage highlights how efficiently tokens and bombs convert
                into damage.
              </li>
            </ul>
          </div>
          <div>
            <h3 className="text-sm font-semibold text-primary-wh40k">
              Historical Trends
            </h3>
            <ul className="list-disc space-y-1 pl-5">
              <li>
                Charts track season over season progress with optional
                five-season smoothing.
              </li>
              <li>
                Toggle guild or cluster comparisons to focus on the benchmark
                that matters to you.
              </li>
              <li>
                Reliability, tokens, and damage per hit surface long-term growth
                or regression.
              </li>
            </ul>
          </div>
          <div>
            <h3 className="text-sm font-semibold text-primary-wh40k">
              Assignments
            </h3>
            <ul className="list-disc space-y-1 pl-5">
              <li>
                Primary and secondary assignments mirror roster planning to keep
                coverage predictable.
              </li>
              <li>
                Token availability pulls from the latest sync so officers can
                spot bottlenecks quickly.
              </li>
            </ul>
          </div>
        </div>
      )}
    </Panel>
  )
}
