'use client'

import { SeasonRecap } from '@/app/components/season-recap/SeasonRecap'
import { performanceBoard } from '@/app/components/season-recap/raid-boards'

import { memo } from 'react'
import { EmptyState, PageHeader } from '@tacticus/ui-kit'
import { ChartNoAxesColumn } from 'lucide-react'
import {
  PerformanceControls,
  PerformanceChart,
  PerformanceSummaryWidgets,
  PerformanceBurnStats,
  GuildComparison,
  PerformanceBossDetails,
  PerformanceTargetTokensTable
} from '@/app/components/performance'
import { usePlayerPerformanceData } from '@/app/components/performance/hooks/usePlayerPerformanceData'
import PerformanceHeatmapClient from '@/app/components/performance/PerformanceHeatmapClient'
import { useGuildDisplayLabel } from '@/app/lib/hooks/useGuildDisplayLabel'

interface PlayerPerformanceClientProps {
  selectedGuild: string
  selectedSeason: string
  userGuild?: string
  userRole?: string
  canManageTargets?: boolean
}

const action =
  'inline-flex min-h-11 items-center rounded-lg border border-(--card-border) px-3 text-sm font-semibold text-primary-wh40k hover:bg-(--hover-bg)'

function ReadFailure({
  message,
  retry
}: {
  message: string
  retry: () => void
}) {
  return (
    <div
      role="alert"
      className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-xl border border-(--card-border) bg-(--card-bg) p-(--kit-pad) text-sm"
    >
      <span>{message}</span>
      <button type="button" className={action} onClick={retry}>
        Retry
      </button>
    </div>
  )
}

function focusReport(id: string) {
  const element = document.getElementById(id)
  element?.focus({ preventScroll: true })
  element?.scrollIntoView({ block: 'start' })
}

function PlayerPerformanceClient({
  selectedGuild,
  selectedSeason,
  userGuild,
  userRole,
  canManageTargets = false
}: PlayerPerformanceClientProps) {
  const guildDisplayLabel = useGuildDisplayLabel(selectedGuild)
  const {
    compareMode,
    setCompareMode,
    showBossDetail,
    setShowBossDetail,
    showChartLines,
    setShowChartLines,
    show5SeasonAvg,
    setShow5SeasonAvg,
    hideInactivePlayers,
    setHideInactivePlayers,
    bossDetailSearch,
    setBossDetailSearch,
    selectedBossType,
    setSelectedBossType,
    bossPerformanceFilter,
    setBossPerformanceFilter,
    bossMinBattles,
    setBossMinBattles,
    performanceMode,
    setPerformanceMode,
    tokenWeightingMode,
    setTokenWeightingMode,
    selectedRarities,
    setSelectedRarities,
    availableRarities,
    hasCluster,
    rankingLoading,
    rankingFailure,
    rankingStale,
    retryRanking,
    extras,
    memberEncounters,
    playerSummariesArray,
    displayBossStats,
    bossDetailTypes,
    totalBossRows,
    hasBossFiltersActive,
    hiddenPlayerCount,
    chartMax,
    topPlayer,
    tokenModeActive,
    getBarColor,

    resetBossDetailFilters,
    guildVsClusterBossArray,
    showNoDataCard,
    allHiddenByFilter,
    tokenModeUsesApproximation,
    tokenModeAvailable,
    burnStatsSummary,
    burnStatsLoading,
    showBurnStatsCard,
    targetLoopRange,
    setTargetLoopRange,
    targetIncludePrimes,
    setTargetIncludePrimes,
    recapTargets,
    targetWeightedRaw
  } = usePlayerPerformanceData({
    selectedGuild,
    selectedSeason,
    userGuild,
    userRole
  })

  const target = performanceMode === 'target-weighted'
  const period = show5SeasonAvg
    ? Number(selectedSeason) < 2
      ? 'No earlier seasons'
      : 'Seasons ' +
        Math.max(1, Number(selectedSeason) - 5) +
        '–' +
        (Number(selectedSeason) - 1)
    : 'Season ' + selectedSeason
  const ready =
    !rankingFailure && !rankingLoading && playerSummariesArray.length > 0
  const hasMatrix =
    ready &&
    target &&
    targetWeightedRaw &&
    Object.keys(targetWeightedRaw).length > 0
  const showTargets = target && selectedGuild && !show5SeasonAvg
  const comparison =
    hasCluster &&
    (guildVsClusterBossArray.length > 0 || extras?.cluster.isError)
  function openDetails(name?: string) {
    if (name !== undefined) {
      resetBossDetailFilters()
      setBossDetailSearch(name)
    }
    setShowBossDetail(true)
    requestAnimationFrame(() => focusReport('player-boss-report'))
  }
  const jump = (
    <select
      defaultValue=""
      aria-label="Jump to report"
      onChange={(e) => {
        const next = e.currentTarget.value
        e.currentTarget.value = ''
        if (next === 'player-boss-report') openDetails()
        else focusReport(next)
      }}
      className="min-h-11 min-w-0 flex-1 rounded-lg border border-(--card-border) bg-(--dropdown-bg-solid) px-2.5 text-sm font-semibold text-primary-wh40k sm:w-49 sm:flex-initial"
    >
      <option value="" disabled>
        Jump to report
      </option>
      {ready && <option value="member-ranking">Rankings</option>}
      <option value="player-boss-report">
        Boss details · S{selectedSeason}
      </option>
      {hasMatrix && <option value="performance-heatmap">Target heatmap</option>}
      {showTargets && (
        <option value="performance-targets">Target tokens</option>
      )}
      {showBurnStatsCard && <option value="member-burn">Token burn</option>}
      {comparison && (
        <option value="member-cluster">
          Guild vs cluster · S{selectedSeason}
        </option>
      )}
      <option value="member-guide">Scoring guide</option>
    </select>
  )
  return (
    <div className="min-w-0 space-y-(--kit-gap) text-primary-wh40k">
      <PageHeader
        title="Player performance"
        description={guildDisplayLabel + ' · ' + period}
        actions={
          <>
            {jump}
            {ready && (
              <SeasonRecap
                guildCode={selectedGuild}
                disabled={
                  performanceMode === 'target-weighted' && !recapTargets?.size
                }
                build={() =>
                  performanceBoard({
                    guild: guildDisplayLabel,
                    season: selectedSeason,
                    history: show5SeasonAvg,
                    rarities: selectedRarities,
                    mode:
                      performanceMode === 'token-weighted' && !tokenModeActive
                        ? 'battle-weighted'
                        : performanceMode,
                    targets: recapTargets,
                    compareMode,
                    approximate: tokenModeUsesApproximation,
                    weighting: tokenWeightingMode,
                    loopRange: targetLoopRange,
                    includePrimes: targetIncludePrimes,
                    players: playerSummariesArray
                  })
                }
              />
            )}
          </>
        }
      />
      <PerformanceControls
        availableRarities={availableRarities}
        selectedRarities={selectedRarities}
        onRarityChange={setSelectedRarities}
        hideInactivePlayers={hideInactivePlayers}
        hiddenPlayerCount={hiddenPlayerCount}
        onHideInactiveChange={setHideInactivePlayers}
        hasCluster={hasCluster}
        compareMode={compareMode}
        onCompareModeChange={setCompareMode}
        performanceMode={performanceMode}
        onPerformanceModeChange={setPerformanceMode}
        tokenModeAvailable={tokenModeAvailable}
        tokenWeightingMode={tokenWeightingMode}
        onTokenWeightingModeChange={setTokenWeightingMode}
        tokenModeUsesApproximation={tokenModeUsesApproximation}
        showBossDetail={showBossDetail}
        onShowBossDetailChange={(show) =>
          show ? openDetails() : setShowBossDetail(false)
        }
        showFiveSeasonAverage={show5SeasonAvg}
        onShowFiveSeasonAverageChange={setShow5SeasonAvg}
        targetLoopRange={targetLoopRange}
        onTargetLoopRangeChange={setTargetLoopRange}
      />

      {rankingLoading ? (
        <div
          role="status"
          className="rounded-xl border border-(--card-border) p-(--kit-pad) text-sm text-secondary-wh40k"
        >
          Loading results for {period}…
        </div>
      ) : rankingFailure ? (
        <ReadFailure
          message={
            'Couldn’t load ' +
            (target ? 'target results' : 'performance') +
            ' for ' +
            period +
            '.'
          }
          retry={retryRanking}
        />
      ) : rankingStale ? (
        <ReadFailure
          message="Refresh failed. Showing the last results for these filters."
          retry={retryRanking}
        />
      ) : null}
      {!target && extras?.membership.isError && hideInactivePlayers && (
        <ReadFailure
          message="Membership unavailable. Some inactive players may still appear."
          retry={() => void extras.membership.refetch()}
        />
      )}
      {showNoDataCard && (
        <EmptyState
          size="sm"
          icon={ChartNoAxesColumn}
          title={
            allHiddenByFilter
              ? 'All players hidden'
              : 'No results for ' + period
          }
          action={
            allHiddenByFilter ? (
              <button
                type="button"
                className={action}
                onClick={() => setHideInactivePlayers(false)}
              >
                Show inactive members
              </button>
            ) : show5SeasonAvg ? (
              <button
                type="button"
                className={action}
                onClick={() => setShow5SeasonAvg(false)}
              >
                Return to Season {selectedSeason}
              </button>
            ) : (
              <button
                type="button"
                className={action}
                onClick={() => {
                  setSelectedRarities(availableRarities)
                  setHideInactivePlayers(false)
                  setTargetIncludePrimes(true)
                  if (target) setPerformanceMode('battle-weighted')
                }}
              >
                Show all battles
              </button>
            )
          }
        >
          {allHiddenByFilter
            ? 'Include inactive members to see their results.'
            : target
              ? 'No eligible token results for this selection.'
              : 'No matching battles were reported.'}
        </EmptyState>
      )}
      {ready && (
        <div
          id="member-ranking"
          tabIndex={-1}
          className="min-w-0 space-y-(--kit-gap) rounded-xl"
        >
          <PerformanceSummaryWidgets
            targets={recapTargets}
            playerSummaries={playerSummariesArray}
            topPlayer={topPlayer}
            compareMode={compareMode}
            performanceMode={performanceMode}
            tokenModeActive={tokenModeActive}
            tokenModeUsesApproximation={tokenModeUsesApproximation}
            tokenWeightingMode={tokenWeightingMode}
          />

          <PerformanceChart
            targets={recapTargets}
            scope={{
              guild: selectedGuild,
              season: selectedSeason,
              historical: show5SeasonAvg,
              encounters: memberEncounters,
              review: openDetails
            }}
            compareMode={compareMode}
            performanceMode={performanceMode}
            tokenModeActive={tokenModeActive}
            showChartLines={showChartLines}
            onToggleChartLines={() => setShowChartLines((prev) => !prev)}
            playerSummaries={playerSummariesArray}
            chartMax={chartMax}
            getBarColor={getBarColor}
          />
        </div>
      )}
      {showBossDetail && (
        <div
          id="player-boss-report"
          tabIndex={-1}
          className="min-w-0 space-y-2 rounded-xl"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-secondary-wh40k">
            <strong>Battle results · Season {selectedSeason}</strong>
            <button
              type="button"
              className={action}
              onClick={() => {
                setShowBossDetail(false)
                focusReport(ready ? 'member-ranking' : 'main-content')
              }}
            >
              Close details
            </button>
          </div>
          {extras?.encounters.isError ? (
            <ReadFailure
              message="Couldn’t load encounter results."
              retry={() => void extras.encounters.refetch()}
            />
          ) : extras?.encounters.isLoading ? (
            <p role="status">Loading encounters…</p>
          ) : (
            <PerformanceBossDetails
              showBossDetail={showBossDetail}
              bossDetailTypes={bossDetailTypes}
              bossDetailSearch={bossDetailSearch}
              onBossDetailSearchChange={setBossDetailSearch}
              selectedBossType={selectedBossType}
              onSelectedBossTypeChange={setSelectedBossType}
              bossPerformanceFilter={bossPerformanceFilter}
              onBossPerformanceFilterChange={setBossPerformanceFilter}
              bossMinBattles={bossMinBattles}
              onBossMinBattlesChange={setBossMinBattles}
              displayedBossStats={displayBossStats}
              totalBossRows={totalBossRows}
              hasBossFiltersActive={hasBossFiltersActive}
              resetBossDetailFilters={resetBossDetailFilters}
              compareMode={compareMode}

              hasCluster={hasCluster}
            />
          )}
        </div>
      )}
      {hasMatrix && targetWeightedRaw && (
        <div
          id="performance-heatmap"
          tabIndex={-1}
          className="min-w-0 rounded-xl"
        >
          <PerformanceHeatmapClient
            tokenPerformance={targetWeightedRaw}
            includePrimes={targetIncludePrimes}
            onIncludePrimesChange={setTargetIncludePrimes}
          />
        </div>
      )}
      {showTargets && (
        <div
          id="performance-targets"
          tabIndex={-1}
          className="min-w-0 rounded-xl"
        >
          <PerformanceTargetTokensTable
            guildCode={selectedGuild}
            canManage={canManageTargets}
            selectedSeason={selectedSeason}
            showPrimes={targetIncludePrimes}
            onShowPrimesChange={setTargetIncludePrimes}
          />
        </div>
      )}
      {showBurnStatsCard && (
        <div id="member-burn" tabIndex={-1} className="min-w-0 rounded-xl">
          {extras?.burn.isError ? (
            <ReadFailure
              message="Couldn’t load token burn."
              retry={() => void extras.burn.refetch()}
            />
          ) : (
            <PerformanceBurnStats
              season={selectedSeason}
              burnSummary={burnStatsSummary}
              isLoading={burnStatsLoading}
            />
          )}
        </div>
      )}
      {comparison && (
        <div
          id="member-cluster"
          tabIndex={-1}
          className="min-w-0 space-y-(--kit-gap) rounded-xl"
        >
          {show5SeasonAvg && (
            <p className="text-sm text-secondary-wh40k">
              Guild vs cluster · Season {selectedSeason}
            </p>
          )}
          {extras?.cluster.isError ? (
            <ReadFailure
              message="Couldn’t load the cluster comparison."
              retry={() => void extras.cluster.refetch()}
            />
          ) : (
            <GuildComparison
              selectedGuild={selectedGuild}
              data={guildVsClusterBossArray}
            />
          )}
        </div>
      )}
    </div>
  )
}

export default memo(PlayerPerformanceClient)
