'use client'

import { SeasonRecap } from '@/app/components/season-recap/SeasonRecap'
import { usageBoard } from '@/app/components/season-recap/raid-boards'

import { PageHeader, SegmentedToggle } from '@tacticus/ui-kit'
import { useState, useMemo, memo, useId } from 'react'
import { logRender } from '@tacticus/app-core/performance-monitor'
import GRAvailability from '@/app/components/GRAvailability'
import {
  usePerformance,
  useAsyncPerformance,
  useMemoryMonitor
} from '@/app/hooks/usePerformance'
import {
  MechanicusEmptyState as EmptyState,
  TableSkeleton
} from '@tacticus/ui-kit/loading'
import { RarityFilterControls } from '@/app/components/filters/RarityFilterControls'
import type { Rarity } from '@/app/lib/config'

import {
  SummaryStats,
  BossDistributionChart,
  PlayerTokenChart,
  BurnedTokensChart,
  RarityDistributionChart,
  HistoricalChart,
  TokenUsageStats,
  TokenUsageCalculationsFAQ,
  CapWasteBanner,
  BombsSubTable,
  SeasonFeasibilityCard,
  useTokenUsageData,
  DEFAULT_RARITIES,
  type SortOption
} from './token-usage'
import { normalizeGuildIdentifier } from '@/app/lib/format/guild'
import { cappedAvailable } from '@/app/lib/calculations/token-burn'
import { useGuildDisplayLabel } from '@/app/lib/hooks/useGuildDisplayLabel'
import { ProjectedPlayers } from './token-usage/ProjectedPlayers'
import { scopeLabel } from './token-usage/player-usage'
import { CachedTokenAvailability } from './token-usage/CachedTokenAvailability'
import { SavedSeasonOutlookCard } from './token-usage/SavedSeasonOutlookCard'

interface TokenUsagePageProps {
  selectedGuild: string
  selectedSeason: string
  /** Gates forecast surfaces (server-resolved `proactive_token_management` flag). */
  showForecast?: boolean
  /** Separate server-admitted local calculation; does not enable the full forecast. */
  showSavedOutlook?: boolean
  savedOutlookContextKey?: string
}

function TokenUsage({
  selectedGuild,
  selectedSeason,
  showForecast = false,
  showSavedOutlook = false,
  savedOutlookContextKey
}: TokenUsagePageProps) {
  usePerformance('TokenUsage', { threshold: 50, trackRerenders: true })
  useAsyncPerformance()
  useMemoryMonitor('TokenUsage', 70)
  const guildDisplayLabel = useGuildDisplayLabel(selectedGuild)
  const desktop = process.env.NEXT_PUBLIC_RUNTIME_PROFILE === 'desktop'

  if (process.env.NODE_ENV === 'development') {
    logRender('TokenUsage')
  }

  const key = useId()
  const [balance, setBalance] = useState<number | null>(null)
  const [search, setSearch] = useState('')
  const [sortBy, setSortBy] = useState<SortOption>('total')
  const [selectedRarities, setSelectedRarities] =
    useState<Rarity[]>(DEFAULT_RARITIES)
  const [view, setView] = useState<'usage' | 'forecast'>('usage')

  const normalizedGuild = useMemo(
    () => normalizeGuildIdentifier(selectedGuild),
    [selectedGuild]
  )

  const {
    players,
    matchingPlayers,
    historyUnavailable,
    availabilityUnavailable,
    refreshing,
    bossDistribution,
    totalStats,
    forecast,
    outlook,
    availabilityRows,
    refreshAvailability,
    loading,
    refetch,
    error,
    computedAt
  } = useTokenUsageData({
    guildCode: normalizedGuild,
    season: selectedSeason,
    selectedRarities,
    enableForecast: showForecast
  })

  const totalBurned = useMemo(
    () =>
      players.reduce(
        (sum, p) => sum + Math.max(0, p.burnedTokensUsage ?? 0),
        0
      ),
    [players]
  )

  // Guild sum of overcapped tokens (full 12h cycles at cap); distinct from "Behind pace".
  const totalOvercapped = useMemo(
    () =>
      players.reduce((sum, p) => sum + Math.max(0, p.overcappedTokens ?? 0), 0),
    [players]
  )

  const totalTokensAvailable = useMemo(
    () =>
      players.reduce((sum, p) => sum + cappedAvailable(p.tokensAvailable), 0),
    [players]
  )

  const savedOutlookCard =
    desktop && showSavedOutlook && savedOutlookContextKey ? (
      <div className="min-w-0">
        <SavedSeasonOutlookCard
          guildCode={normalizedGuild}
          season={selectedSeason}
          contextKey={savedOutlookContextKey}
        />
      </div>
    ) : null

  if (loading) {
    return (
      <>
        {savedOutlookCard}
        <PageHeader
          title="Token usage"
          description={guildDisplayLabel + ' · Season ' + selectedSeason}
        />
        <div role="status" aria-label="Loading token usage" className="p-3">
          <TableSkeleton rows={6} columns={6} />
        </div>
      </>
    )
  }

  if (!players || players.length === 0) {
    return (
      <>
        {savedOutlookCard}
        <EmptyState
          title={error ? 'Token usage unavailable' : 'No Token Usage Data'}
          description={
            desktop
              ? error
                ? 'Saved token data could not be read. Your stored data is preserved. Reopen the app or retry.'
                : `No saved token usage for ${guildDisplayLabel} in Season ${selectedSeason}. Import raid history through API access and sync.`
              : error
                ? 'We couldn’t load this season. Retry to check for an update.'
                : `We haven't collected any token usage for ${guildDisplayLabel} in Season ${selectedSeason} yet. Once members sync their data, you'll see the breakdown here.`
          }
          action={
            <button
              type="button"
              onClick={() => refetch()}
              className="min-h-11 rounded-lg border border-(--card-border) bg-(--card-bg) px-4 py-2 text-sm font-medium text-primary-wh40k transition hover:bg-(--bg-tertiary)"
            >
              {desktop ? 'Retry saved data' : 'Retry sync'}
            </button>
          }
        />
      </>
    )
  }

  const projections = showForecast && !desktop
  const forecastView = projections && view === 'forecast'
  const filtered =
    selectedRarities.length > 0 &&
    selectedRarities.length < DEFAULT_RARITIES.length
  const selected = historyUnavailable ? players : (matchingPlayers ?? players)
  const scope = scopeLabel(selectedRarities)
  const chooseBalance = (n: number | null) => {
    setSearch('')
    setBalance(n)
    focus('usage-roster')
  }
  const refresh = (
    <button
      type="button"
      disabled={refreshing}
      className="min-h-11 shrink-0 rounded-lg px-3 text-sm font-semibold underline"
      onClick={() => void refetch()}
    >
      {refreshing ? 'Refreshing…' : 'Retry'}
    </button>
  )
  const jump = (
    <select
      value=""
      aria-label="Jump to report"
      className="h-11 min-w-0 max-w-full flex-1 rounded-lg border border-(--card-border) bg-(--dropdown-bg-solid) px-2 text-base sm:max-w-52 sm:text-sm"
      onChange={(e) => focus(e.target.value)}
    >
      <option value="" disabled>
        Jump to…
      </option>
      <option value="usage-roster">Players</option>
      <option value="usage-availability">Availability</option>
      {!historyUnavailable && (
        <option value="usage-distribution">Bosses and rarities</option>
      )}
      <option value="usage-pace">Behind pace</option>
      {!historyUnavailable && (
        <option value="usage-history">Five-season history</option>
      )}
      <option value="usage-guide">Usage guide</option>
    </select>
  )
  return (
    <div className="min-w-0 space-y-(--kit-gap) text-primary-wh40k">
      <PageHeader
        title="Token usage"
        description={guildDisplayLabel + ' · Season ' + selectedSeason}
        className="[&>div:first-child]:flex-1 [&>div:first-child]:basis-36 [&>div:last-child:not(:only-child)]:basis-auto"
        actions={
          !forecastView ? (
            <SeasonRecap
              guildCode={normalizedGuild}
              disabled={
                Boolean(error) ||
                !players.length ||
                (filtered && historyUnavailable)
              }
              build={() =>
                usageBoard(
                  guildDisplayLabel,
                  selectedSeason,
                  selectedRarities,
                  players
                )
              }
            />
          ) : undefined
        }
      />
      {savedOutlookCard}
      {Boolean(error) || historyUnavailable || availabilityUnavailable ? (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-(--card-border) bg-(--card-bg) px-3 py-1 text-sm">
          <p role="alert" className="min-w-0 flex-1 basis-48">
            {error ? (
              desktop ? (
                'Saved data could not be refreshed. Showing the previous saved calculation.'
              ) : (
                'Refresh failed. Showing the last successful report.'
              )
            ) : (
              <>
                {historyUnavailable &&
                  'Battle history unavailable. Showing all season totals. '}
                {availabilityUnavailable &&
                  'Availability could not be refreshed. Missing balances are shown as dashes.'}
              </>
            )}
          </p>
          {refresh}
        </div>
      ) : null}
      <div className="flex min-w-0 items-center gap-2">
        {projections && (
          <SegmentedToggle<'usage' | 'forecast'>
            label="Token view"
            semantics="tab"
            idPrefix={key}
            className="no-transition [&_button]:min-h-11 [&_button]:text-sm"
            value={view}
            onChange={setView}
            options={[
              {
                value: 'usage',
                label: 'Usage',
                controls: key + '-usage-report'
              },
              {
                value: 'forecast',
                label: 'Forecast',
                controls: key + '-forecast-report'
              }
            ]}
          />
        )}
        {!forecastView && jump}
      </div>
      {projections && (
        <div
          hidden={!forecastView}
          id={key + '-forecast-report'}
          role="tabpanel"
          aria-labelledby={key + '-forecast'}
          className="space-y-(--kit-gap)"
        >
          {forecastView &&
            (forecast ? (
              <>
                <SeasonFeasibilityCard forecast={forecast} outlook={outlook} />
                <CapWasteBanner
                  forecast={forecast}
                  outlook={outlook}
                  guildCode={normalizedGuild}
                  season={selectedSeason}
                />
                {forecast.season.seconds_remaining > 0 && (
                  <ProjectedPlayers
                    key={normalizedGuild + '-' + selectedSeason}
                    players={players}
                    season={selectedSeason}
                    guild={normalizedGuild}
                  />
                )}
                <BombsSubTable forecast={forecast} />
              </>
            ) : (
              <EmptyState
                title="Forecast unavailable"
                description={
                  'A forecast for Season ' +
                  selectedSeason +
                  ' needs recent token activity.'
                }
                action={refresh}
              />
            ))}
        </div>
      )}
      <div
        hidden={forecastView}
        id={key + '-usage-report'}
        role={projections ? 'tabpanel' : undefined}
        aria-labelledby={projections ? key + '-usage' : undefined}
        className="min-w-0 space-y-(--kit-gap)"
      >
        <SummaryStats
          totalStats={totalStats}
          totalTokensAvailable={totalTokensAvailable}
          totalBurned={totalBurned}
          totalOvercapped={totalOvercapped}
          players={players}
          showBurned
          balance={balance}
          onBalance={chooseBalance}
        />
        <div id="usage-roster" className={anchor} tabIndex={-1}>
          <PlayerTokenChart
            players={selected}
            search={search}
            onSearch={setSearch}
            balance={balance}
            onBalance={setBalance}
            sortBy={sortBy}
            onSortChange={setSortBy}
            showForecast={Boolean(
              projections &&
              forecast &&
              forecast.season.seconds_remaining > 0 &&
              players.some((p) => p.projection)
            )}
            season={selectedSeason}
            guild={normalizedGuild}
            hasHistory={!historyUnavailable}
            rarities={historyUnavailable ? DEFAULT_RARITIES : selectedRarities}
            onReset={() => setSelectedRarities(DEFAULT_RARITIES)}
            filters={
              !historyUnavailable && (
                <RarityFilterControls
                  compact
                  selectedRarities={selectedRarities}
                  defaultRarities={DEFAULT_RARITIES}
                  availableRarities={DEFAULT_RARITIES}
                  onChange={(next) => {
                    if (next.length) setSelectedRarities(next)
                  }}
                  label="Battle rarities"
                />
              )
            }
          />
        </div>
        <div id="usage-availability" className={anchor} tabIndex={-1}>
          {desktop ? (
            <CachedTokenAvailability
              rows={availabilityRows}
              computedAt={computedAt}
              refresh={() => {
                void refetch()
              }}
            />
          ) : (
            <GRAvailability
              guildCode={normalizedGuild}
              season={selectedSeason}
              initialTokenRows={availabilityRows}
              refreshAvailability={refreshAvailability}
              availabilityUnavailable={availabilityUnavailable}
            />
          )}
        </div>
        {!historyUnavailable && (
          <div
            id="usage-distribution"
            tabIndex={-1}
            className={
              anchor + ' grid items-start gap-(--kit-gap) lg:grid-cols-2'
            }
          >
            <BossDistributionChart
              bossDistribution={bossDistribution}
              season={selectedSeason}
              scope={scope}
            />
            <RarityDistributionChart
              players={selected}
              rarities={selectedRarities}
            />
          </div>
        )}
        <div
          id="usage-pace"
          tabIndex={-1}
          className={
            anchor + ' grid items-start gap-(--kit-gap) lg:grid-cols-2'
          }
        >
          <BurnedTokensChart
            players={players}
            season={selectedSeason}
            guild={normalizedGuild}
          />
          <TokenUsageStats players={players} totalStats={totalStats} />
        </div>
        {!historyUnavailable && (
          <div id="usage-history" tabIndex={-1} className={anchor}>
            <HistoricalChart
              players={selected}
              season={selectedSeason}
              guild={normalizedGuild}
              scope={scope}
            />
          </div>
        )}
        <div id="usage-guide" tabIndex={-1} className={anchor}>
          <TokenUsageCalculationsFAQ />
        </div>
      </div>
    </div>
  )
}

const anchor = 'min-w-0 rounded-xl'
function focus(id: string) {
  if (!id) return
  requestAnimationFrame(() => {
    const element = document.getElementById(id)
    element?.focus({ preventScroll: true })
    element?.scrollIntoView({ block: 'start' })
  })
}

export default memo(TokenUsage)
