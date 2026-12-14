'use client'

import { useMemo, useState } from 'react'
import { useBossData } from '@/app/lib/hooks/shared'
import { DataErrorBoundary } from '@/app/components/error/DataErrorBoundary'
import { Button, EmptyState, PageHeader, Tabs } from '@tacticus/ui-kit'
import { AtlasGuide } from './components/AtlasGuide'
import { ReleaseStageBadge } from '@/app/components/release/ReleaseStageBadge'
import type { ReleaseStage } from '@/app/lib/utils/release-stage'
import { BestTeamsTab, type DensityMode } from './components/BestTeamsTab'
import { MetaAtlasTeamsTab } from './components/MetaAtlasTeamsTab'
import { ContextualMetaScopeLinks } from './components/MetaScopeLinks'
import { chooseTrendStage } from '@/app/lib/meta/season-trends'
import { MetaTrends } from './components/MetaTrends'
import { PersonalBenchmarksSection } from './components/PersonalBenchmarksSection'
import MyGuildTab from './components/MyGuildTab'
import { useMetaFilters } from './hooks/useMetaFilters'
import { useBossResolution } from './hooks/useBossResolution'
import { useMetaAtlasFiltersState } from './hooks/useMetaAtlasFiltersState'
import { useMetaAtlasPersonalization } from './hooks/useMetaAtlasPersonalization'
import { useMetaAtlasRecommendations } from './hooks/useMetaAtlasRecommendations'
import { useRosterContext } from './hooks/useRosterContext'
import { useRosterRoi } from './hooks/useRosterRoi'

/** Stable kebab-case `?tab=` values, decoupled from labels so shared links survive renames. */
const TAB_BEST_TEAMS = 'best-teams'
const TAB_TEAM_IDEAS = 'team-ideas'
const TAB_YOUR_GAPS = 'your-gaps'
const TAB_MY_GUILD = 'my-guild'
const TAB_TRENDS = 'trends'

/** Retired tab ids → replacement (pre-Best Teams merge). */
const LEGACY_TAB_ALIASES: Readonly<Record<string, string>> = {
  'top-teams': TAB_BEST_TEAMS,
  global: TAB_BEST_TEAMS,
  potential: TAB_TEAM_IDEAS,
  benchmarks: TAB_YOUR_GAPS
}

interface MetaAtlasClientProps {
  guildCode: string
  userDisplayName?: string
  releaseStage?: ReleaseStage | null
}

export function MetaAtlasClient({
  guildCode,
  userDisplayName = '',
  releaseStage
}: MetaAtlasClientProps) {
  const {
    filters,
    loading: filtersLoading,
    error: filtersError,
    refetch: retryFilters,
    isFetching: fetchingFilters
  } = useMetaFilters()
  // Compact is the default: it matches the old landing tab and needs no private data.
  const [bestTeamsDensity, setBestTeamsDensity] =
    useState<DensityMode>('compact')
  const { bosses: catalogBosses } = useBossData()
  const { resolveBoss } = useBossResolution(catalogBosses)

  // "My Guild" is members-only; the filters hook uses this to reject a stale `?tab=my-guild`.
  const tabOptions = useMemo(
    () => ({
      tabIds: guildCode
        ? [
            TAB_BEST_TEAMS,
            TAB_TEAM_IDEAS,
            TAB_YOUR_GAPS,
            TAB_MY_GUILD,
            TAB_TRENDS
          ]
        : [TAB_BEST_TEAMS, TAB_TEAM_IDEAS, TAB_YOUR_GAPS, TAB_TRENDS],
      defaultTab: TAB_BEST_TEAMS,
      aliases: LEGACY_TAB_ALIASES
    }),
    [guildCode]
  )

  const {
    selectedSeason,
    trendStage,
    setTrendStage,
    availableSeasons,
    availableRaritySets,
    selectedRaritySets,
    selectedMetaTeams,
    bossFilter,
    debouncedBossFilter,
    showAllBosses,
    setSelectedSeason,
    setBossFilter,
    toggleShowAllBosses,
    toggleRaritySet,
    selectAllRaritySets,
    clearRaritySets,
    toggleMetaTeam,
    clearMetaTeams,
    activeTab,
    setActiveTab
  } = useMetaAtlasFiltersState(filters, null, tabOptions)

  const currentSeason = filters
    ? selectedSeason || filters.current_season || ''
    : ''
  const previousSeason =
    availableSeasons
      .filter((season) => Number(season) < Number(currentSeason))
      .sort((a, b) => Number(b) - Number(a))[0] ?? ''

  // Private player data is fetched only for Team Ideas, the only view that renders it.
  const isBestTeamsTab = activeTab === TAB_BEST_TEAMS
  const isTeamIdeasTab = activeTab === TAB_TEAM_IDEAS
  const needsPersonalization = isTeamIdeasTab

  const {
    heroMappings,
    rosterEntries,
    rosterNames,
    rosterSignature,
    rosterQuery,
    hasRoster,
    abilityNotice
  } = useRosterContext({ rosterEnabled: needsPersonalization })
  const canPersonalize = hasRoster

  const {
    currentTeams,
    currentTeamsLookup,
    currentTeamsLoading,
    currentTeamsError,
    retryCurrentTeams,
    refreshingCurrentTeams,
    personalizedPayload
  } = useMetaAtlasPersonalization({
    season: currentSeason,
    canPersonalize,
    enabled: needsPersonalization,
    rosterEntries,
    rosterSignature,
    rosterNames
  })

  // Heavy batches are scoped to the tab that renders them; header inputs are never gated.
  const rosterSignatureKey = rosterSignature || String(rosterNames.length)
  const rosterRoiQuery = useRosterRoi({
    rosterEntries,
    season: currentSeason,
    currentTeams,
    rosterSignatureKey,
    // The ROI widget renders only on Team Ideas, so its batch follows that tab.
    enabled:
      isTeamIdeasTab &&
      canPersonalize &&
      !currentTeamsError &&
      currentTeams.length > 0 &&
      !!currentSeason
  })
  const rosterRoiEntries = rosterRoiQuery.data?.results || []

  const globalRecommendations = useMetaAtlasRecommendations({
    filters,
    showAllBosses,
    bossFilter: debouncedBossFilter,
    resolveBoss,
    selectedRaritySets,
    selectedMetaTeams,
    currentSeason,
    personalizedPayload: undefined,
    enabled: isBestTeamsTab
  })

  const personalRecommendations = useMetaAtlasRecommendations({
    filters,
    showAllBosses,
    bossFilter: debouncedBossFilter,
    resolveBoss,
    selectedRaritySets,
    selectedMetaTeams,
    currentSeason,
    personalizedPayload,
    // Do not fall through to the global query while the roster request is pending.
    requirePersonalized: rosterQuery.isLoading || canPersonalize,
    enabled: isTeamIdeasTab
  })
  const chosen = isTeamIdeasTab
    ? personalRecommendations
    : globalRecommendations
  const displayBossCount = new Set(
    chosen.groupedByRaritySet.map((group) => group.bossType)
  ).size
  const teamProps = {
    filters: filters
      ? { ...filters, current_season_bosses: chosen.seasonBosses }
      : null,
    filtersLoading,
    recsLoading: chosen.recsLoading,
    heroMappings,
    groupedByRaritySet: chosen.groupedByRaritySet,
    displayBossCount,
    availableMetaTeams: chosen.availableMetaTeams,
    availableRaritySets,
    filterControls: {
      bossFilter,
      onBossFilterChange: setBossFilter,
      showAllBosses,
      onToggleShowAll: toggleShowAllBosses,
      selectedRaritySets,
      onToggleRaritySet: toggleRaritySet,
      onSelectAllRaritySets: selectAllRaritySets,
      onClearRaritySets: clearRaritySets,
      selectedMetaTeams,
      onToggleMetaTeam: toggleMetaTeam,
      onClearMetaTeams: clearMetaTeams,
      displayBossCount,
      failure: chosen.recsError
        ? { retry: chosen.retryRecommendations, refreshing: chosen.refreshing }
        : undefined
    },
    currentSeason
  }

  const trendStages = Array.from(
    new Set([
      ...availableRaritySets,
      ...(filters?.rarity_sets_by_season?.[previousSeason] ?? [])
    ])
  ).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))

  const bestTeamsContent = (
    <BestTeamsTab
      density={bestTeamsDensity}
      onDensityChange={setBestTeamsDensity}
      {...teamProps}
    />
  )

  const potentialContent = (
    <MetaAtlasTeamsTab
      key={currentSeason}
      {...teamProps}
      rosterEntries={rosterEntries}
      rosterRoiEntries={rosterRoiEntries}
      rosterRoiLoading={rosterRoiQuery.isLoading || currentTeamsLoading}
      rosterRoiMessage={
        currentTeams.length === 0
          ? 'No recorded teams this season. You can still plan with your roster.'
          : rosterRoiQuery.data?.message
      }
      rosterLoading={rosterQuery.isLoading}
      rosterError={
        rosterQuery.error
          ? { retry: rosterQuery.refetch, refreshing: rosterQuery.isLoading }
          : undefined
      }
      historyError={
        currentTeamsError
          ? { retry: retryCurrentTeams, refreshing: refreshingCurrentTeams }
          : undefined
      }
      ideasError={
        rosterRoiQuery.isError
          ? {
              retry: rosterRoiQuery.refetch,
              refreshing: rosterRoiQuery.isFetching
            }
          : undefined
      }
      retryPlan={chosen.retryRecommendations}
      refreshingPlan={chosen.refreshing}
      hasRoster={hasRoster}
      abilityNotice={abilityNotice}
      currentTeamsLoading={currentTeamsLoading}
      currentTeamsLookup={currentTeamsLookup}
      defaultViewMode="personal"
      showRosterRoi={true}
    />
  )

  const trendsContent = (
    <DataErrorBoundary fallbackMessage="Failed to load meta trends">
      {previousSeason ? (
        <MetaTrends
          key={currentSeason}
          currentSeason={currentSeason}
          previousSeason={previousSeason}
          heroMappings={heroMappings}
          stages={trendStages}
          stage={chooseTrendStage(trendStage, trendStages, selectedRaritySets)}
          onStageChange={setTrendStage}
        />
      ) : (
        <EmptyState title="No earlier season to compare">
          Season {currentSeason} is the earliest available. Choose a later
          season to see changes.
        </EmptyState>
      )}
    </DataErrorBoundary>
  )

  const benchmarksContent = (
    <DataErrorBoundary fallbackMessage="Failed to load performance benchmarks">
      <PersonalBenchmarksSection
        heroMappings={heroMappings}
        season={currentSeason}
        guildCode={guildCode}
        userDisplayName={userDisplayName}
      />
    </DataErrorBoundary>
  )

  const tabs = [
    { id: TAB_BEST_TEAMS, label: 'Best Teams', content: bestTeamsContent },
    {
      id: TAB_TEAM_IDEAS,
      label: 'Team Ideas',
      content: potentialContent
    },
    { id: TAB_YOUR_GAPS, label: 'Your Gaps', content: benchmarksContent },
    ...(guildCode
      ? [
          {
            id: TAB_MY_GUILD,
            label: 'My Guild',
            content: (
              <DataErrorBoundary fallbackMessage="Failed to load your guild's meta">
                <MyGuildTab
                  key={currentSeason}
                  heroMappings={heroMappings}
                  season={currentSeason}
                  guildCode={guildCode}
                />
              </DataErrorBoundary>
            )
          }
        ]
      : []),
    { id: TAB_TRENDS, label: 'Trends', content: trendsContent }
  ]

  const scope = {
    [TAB_BEST_TEAMS]: 'Global teams',
    [TAB_TEAM_IDEAS]: 'Roster planning',
    [TAB_YOUR_GAPS]: 'Player benchmarks',
    [TAB_MY_GUILD]: 'Guild results',
    [TAB_TRENDS]: 'Global trends'
  }[activeTab]

  return (
    <div className="min-w-0 space-y-(--kit-gap)">
      <PageHeader
        title="Towen's Meta Atlas"
        kicker={scope}
        meta={
          releaseStage &&
          releaseStage !== 'public' && (
            <ReleaseStageBadge stage={releaseStage} size="md" />
          )
        }
        actions={
          availableSeasons.length > 0 ? (
            <>
              <label className="mr-auto inline-flex min-h-11 items-center gap-2 text-sm text-secondary-wh40k sm:mr-2">
                Season
                <select
                  id="meta-season-select"
                  value={currentSeason}
                  onChange={(event) => setSelectedSeason(event.target.value)}
                  className="min-h-11 cursor-pointer rounded-lg border border-(--card-border) bg-(--card-bg) px-3 font-semibold text-primary-wh40k tabular-nums"
                >
                  {availableSeasons.map((season) => (
                    <option key={season} value={season}>
                      {season}
                    </option>
                  ))}
                </select>
              </label>
              <ContextualMetaScopeLinks season={currentSeason} />
            </>
          ) : null
        }
      />
      {filtersError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-(--card-border) bg-(--card-bg) p-(--kit-pad) text-sm text-primary-wh40k"
        >
          <span>
            {filters
              ? 'Couldn’t refresh seasons. Showing the last available list.'
              : 'Couldn’t load the available seasons.'}
          </span>
          <Button
            variant="outline"
            className="min-h-11 text-sm"
            disabled={fetchingFilters}
            onClick={() => void retryFilters()}
          >
            {fetchingFilters ? 'Retrying…' : 'Retry seasons'}
          </Button>
        </div>
      )}
      {filtersLoading ? (
        <p role="status" className="py-4 text-sm text-secondary-wh40k">
          Loading available seasons…
        </p>
      ) : currentSeason ? (
        <Tabs
          tabs={tabs}
          value={activeTab}
          onChange={setActiveTab}
          defaultTab={TAB_BEST_TEAMS}
          mobileColumns={guildCode ? 3 : 2}
          compact
        />
      ) : !filtersError ? (
        <EmptyState title="No seasons available">
          Teams appear once a season has qualifying attacks.
        </EmptyState>
      ) : null}
      <AtlasGuide />
    </div>
  )
}
