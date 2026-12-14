import { matchingGuild } from './season-standings'
import type { ReactNode } from 'react'
import { ArrowUpRight } from 'lucide-react'
import { useGuildStanding } from './hooks/useGuildStanding'
import { RankPlot } from '@/app/components/ui/RankPlot'
import { cn } from '@/app/lib/utils/cn'
import {
  useGuildComparisonOverlay,
  weightedGuildDelta,
  VS_GUILD_NA
} from './hooks/useGuildComparisonOverlay'
import {
  formatDamage,
  formatNumber,
  formatPercentageDiff
} from '@tacticus/app-core/formatters'
import type { PlayerStats, TokenAvailability } from './types'
import { formatGuildDisplayLabel } from '@/app/lib/format/guild'
import { SectionLabel } from '@/app/components/ui'
import { BossDetailSection } from './BossDetailSection'
import {
  usePlayerEconomyBudget,
  type PlayerCapBudget
} from './hooks/usePlayerCapBudget'
import {
  CAP_STATUS_LABEL,
  formatCapClock
} from '@/app/lib/calculations/cap-budget'
import { MAX_TOKENS } from '@/app/lib/calculations/token-calculation'

export { HistoricalPerformanceSection } from './HistoricalPerformanceSection'

interface PlayerOverviewProps {
  playerStats: PlayerStats
  tokenAvailability: TokenAvailability | null
  hasValidCluster: boolean
  selectedSeason: string
  playerName: string
  playerId?: string | null
  guildCode?: string
  userGuildCode?: string
  userGuildName?: string
  guildName?: string
  onSeeHistory?: () => void
}

// Older reports use zero as a placeholder. Only those reports can fall back
// to the season history. An explicit tie or missing benchmark is conclusive.
function comparisonDelta(
  value: number,
  measured: boolean | undefined,
  previous?: number,
  previouslyMeasured?: boolean
) {
  if (measured === false || value === VS_GUILD_NA) return null
  if (Number.isFinite(value) && (value !== 0 || measured === true)) return value
  if (
    measured === true ||
    previouslyMeasured === false ||
    previous === VS_GUILD_NA
  )
    return null
  if (previous != null && Number.isFinite(previous)) return previous
  return value === 0 ? 0 : null
}

export function PlayerOverview({
  playerStats,
  tokenAvailability,
  hasValidCluster,
  selectedSeason,
  playerName,
  playerId,
  guildCode,
  userGuildCode = '',
  userGuildName = '',
  onSeeHistory,
  guildName = ''
}: PlayerOverviewProps) {
  const {
    isCompareToUserGuild,
    setCompareToUserGuild,
    canCompare,
    isLoadingUserGuildAverages,
    comparisonFailed,
    showingUserGuild,
    retryComparison,
    effectiveStats,
    comparisonGuildLabel
  } = useGuildComparisonOverlay({
    playerStats,
    playerGuildCode: guildCode ?? '',
    userGuildCode,
    userGuildName,
    playerGuildName: guildName,
    season: selectedSeason
  })

  const guildComparisonLabel = `vs ${comparisonGuildLabel}`
  const playerGuildLabel =
    guildName || formatGuildDisplayLabel(null, guildCode || 'Player Guild')
  const userGuildLabel =
    userGuildName ||
    formatGuildDisplayLabel(null, userGuildCode || 'Your Guild')

  const seasonEntry = playerStats.historicalPerformance?.[selectedSeason]
  const guildEntry = matchingGuild(seasonEntry, guildCode ?? undefined)

  const hasHits = playerStats.tokensUsed > 0 || playerStats.avgDamagePerHit > 0
  const effectiveVsGuild = showingUserGuild
    ? comparisonDelta(effectiveStats.vsGuildAvg, true)
    : hasHits
      ? comparisonDelta(
          playerStats.vsGuildAvg,
          playerStats.hasGuildComparison,
          guildEntry?.vsGuild,
          guildEntry?.hasGuildComparison
        )
      : null
  const effectiveVsCluster = hasHits
    ? comparisonDelta(
        playerStats.vsClusterAvg,
        playerStats.hasClusterComparison,
        guildEntry?.vsCluster,
        guildEntry?.hasClusterComparison
      )
    : null

  const effectiveClusterRank =
    playerStats.clusterRanking && playerStats.clusterRanking > 0
      ? playerStats.clusterRanking
      : guildEntry?.clusterRank

  const effectiveClusterTotal =
    playerStats.totalPlayersInCluster && playerStats.totalPlayersInCluster > 0
      ? playerStats.totalPlayersInCluster
      : guildEntry?.totalPlayersInCluster

  const effectiveGuildRank =
    playerStats.guildRanking && playerStats.guildRanking > 0
      ? playerStats.guildRanking
      : guildEntry?.guildRank

  const effectiveGuildTotal =
    playerStats.totalPlayersInGuild && playerStats.totalPlayersInGuild > 0
      ? playerStats.totalPlayersInGuild
      : guildEntry?.totalPlayersInGuild

  const seasonNumber = Number(selectedSeason)
  const recentRank = (key: 'guildRank' | 'clusterRank', latest?: number) => {
    if (!Number.isInteger(seasonNumber) || seasonNumber < 2) return []
    const start = Math.max(1, seasonNumber - 4)
    return Array.from({ length: seasonNumber - start + 1 }, (_, index) => {
      const season = start + index
      const rank =
        season === seasonNumber
          ? latest
          : playerStats.historicalPerformance?.[season]?.[key]
      return rank && rank > 0 ? rank : null
    })
  }
  const guildRanks = showingUserGuild
    ? []
    : recentRank('guildRank', effectiveGuildRank)
  const clusterRanks = hasValidCluster
    ? recentRank('clusterRank', effectiveClusterRank)
    : []
  const anyTrend = [guildRanks, clusterRanks].some(hasRankHistory)
  // Resolve one token count for the tile and its budget.
  const tokensUsed =
    tokenAvailability?.tokensUsed ?? playerStats.tokensUsed ?? 0
  // No bomb equivalent in the guild-tokens payload.
  const bombsUsed = playerStats.bombsUsed ?? 0
  const sweeps = playerStats.sweeps ?? 0
  const oneShots = playerStats.oneShots ?? 0

  const { tokens: capBudget, bombs: bombBudget } = usePlayerEconomyBudget(
    tokenAvailability,
    selectedSeason,
    { tokens: tokensUsed, bombs: bombsUsed }
  )

  const tokenDataSourceLabel = !tokenAvailability
    ? null
    : tokenAvailability.dataSource === 'live' ||
        tokenAvailability.dataSource === 'api'
      ? 'Live'
      : tokenAvailability.dataSource === 'calculated'
        ? 'Est.'
        : 'Default'

  // The regen clock pauses at cap, so only count down below it.
  const nextTokenCountdown =
    capBudget?.status === 'regenerating' && capBudget.nextRegenSeconds != null
      ? `+1 in ${formatCapClock(capBudget.nextRegenSeconds)}`
      : null

  const tokenAvailabilityCaption =
    [tokenDataSourceLabel, nextTokenCountdown].filter(Boolean).join(' · ') ||
    undefined

  const nextBombCountdown =
    bombBudget?.status === 'regenerating' && bombBudget.nextRegenSeconds != null
      ? `+1 in ${formatCapClock(bombBudget.nextRegenSeconds)}`
      : null

  const bombAvailabilityCaption =
    [tokenDataSourceLabel, nextBombCountdown].filter(Boolean).join(' · ') ||
    undefined

  // Green while accruing, amber one short of cap, red at cap (tokens being lost).
  const tokenStatus = !capBudget
    ? null
    : capBudget.status === 'season_ended'
      ? {
          label: CAP_STATUS_LABEL.season_ended,
          tone: 'text-secondary-wh40k',
          dot: 'bg-(--text-secondary)'
        }
      : capBudget.status === 'at_cap'
        ? {
            label: CAP_STATUS_LABEL.at_cap,
            tone: 'text-red-400',
            dot: 'bg-red-400'
          }
        : capBudget.bankNow >= MAX_TOKENS - 1
          ? { label: 'Near cap', tone: 'text-amber-300', dot: 'bg-amber-300' }
          : {
              label: CAP_STATUS_LABEL.regenerating,
              tone: 'text-green-400',
              dot: 'bg-green-400'
            }

  // Bank of 1: no "near cap" state.
  const bombStatus = !bombBudget
    ? null
    : bombBudget.status === 'season_ended'
      ? {
          label: CAP_STATUS_LABEL.season_ended,
          tone: 'text-secondary-wh40k',
          dot: 'bg-(--text-secondary)'
        }
      : bombBudget.status === 'at_cap'
        ? {
            label: 'In hand — burning',
            tone: 'text-red-400',
            dot: 'bg-red-400'
          }
        : {
            label: 'On cooldown',
            tone: 'text-green-400',
            dot: 'bg-green-400'
          }

  // Under an hour of slack is still actionable; zero means the next regen is forfeit.
  const burnToneClass = (budget: PlayerCapBudget | null): string =>
    budget?.capBudgetSeconds == null
      ? ''
      : budget.capBudgetSeconds <= 0
        ? 'text-red-400'
        : budget.status === 'at_cap' && budget.capBudgetSeconds < 3600
          ? 'text-amber-300'
          : 'text-primary-wh40k'

  const capBudgetToneClass = burnToneClass(capBudget)
  const bombBudgetToneClass = burnToneClass(bombBudget)

  const capBudgetCaption = !capBudget
    ? undefined
    : capBudget.status === 'at_cap'
      ? 'burning — spend a token to stop the clock'
      : capBudget.status === 'season_ended'
        ? 'season is over'
        : 'frozen — only runs at 3/3'

  const bombBudgetCaption = !bombBudget
    ? undefined
    : bombBudget.status === 'at_cap'
      ? 'burning — drop the bomb to stop the clock'
      : bombBudget.status === 'season_ended'
        ? 'season is over'
        : 'frozen — only runs at 1/1'

  const scoreDelta = showingUserGuild
    ? effectiveStats.vsGuildAvg
    : weightedGuildDelta(playerStats)
  const avgScoreTile = scoreDelta === VS_GUILD_NA ? null : 1 + scoreDelta / 100
  const standing = useGuildStanding({
    playerId,
    guildCode: userGuildCode,
    season: selectedSeason,
    percentage:
      showingUserGuild && scoreDelta !== VS_GUILD_NA ? scoreDelta : null
  })

  return (
    <div className="min-w-0 space-y-4">
      <div className="space-y-3">
        <h3 className="sr-only">Performance Summary</h3>
        {canCompare && (
          <div>
            <div
              role="group"
              aria-label="Compare against"
              className="flex flex-wrap gap-1 rounded-xl border border-(--card-border) bg-(--surface-well) p-1 text-sm"
            >
              {[playerGuildLabel, userGuildLabel].map((label, index) => {
                const isViewer = index === 1
                return (
                  <button
                    type="button"
                    key={index}
                    aria-pressed={isCompareToUserGuild === isViewer}
                    onClick={() => setCompareToUserGuild(isViewer)}
                    className="min-h-11 min-w-0 flex-1 rounded-lg border border-transparent px-3 py-1.5 font-semibold wrap-anywhere text-secondary-wh40k transition-colors hover:bg-(--hover-bg) hover:text-primary-wh40k aria-pressed:border-[color-mix(in_srgb,var(--accent)_40%,var(--card-border))] aria-pressed:bg-(--card-bg) aria-pressed:font-bold aria-pressed:text-primary-wh40k aria-pressed:shadow-[inset_0_-2px_0_var(--accent)]"
                  >
                    <span className="block font-mono text-micro font-semibold uppercase tracking-[0.08em] text-secondary-wh40k">
                      {isViewer ? 'Your guild' : 'Player’s guild'}
                    </span>
                    {label}
                  </button>
                )
              })}
            </div>
            {isCompareToUserGuild && (
              <div
                role="status"
                className="mt-1 flex flex-wrap items-center gap-x-3 text-sm wrap-anywhere text-secondary-wh40k"
              >
                {isLoadingUserGuildAverages ? (
                  `Loading averages for ${userGuildLabel}… Showing ${playerGuildLabel}.`
                ) : comparisonFailed ? (
                  <>
                    Couldn’t load {userGuildLabel}. Showing {playerGuildLabel}.
                    <button
                      className="min-h-11 rounded-md font-semibold underline underline-offset-4"
                      type="button"
                      onClick={retryComparison}
                    >
                      Retry comparison
                    </button>
                  </>
                ) : effectiveVsGuild == null ? (
                  'No shared targets with scored hits this season.'
                ) : (
                  `Guild scores use matching targets and qualifying hits. The projected rank compares this player with ${userGuildLabel}. Encounter ranks stay with ${playerGuildLabel}.`
                )}
              </div>
            )}
          </div>
        )}
        {!hasHits && !playerStats.bombsUsed && !playerStats.sweeps && (
          <p className="rounded-lg border border-(--card-border) bg-(--card-bg) px-3 py-2 text-sm text-secondary-wh40k">
            No raid activity recorded for season {selectedSeason}. Ranks and
            averages appear after qualifying battles.
          </p>
        )}
        <div className="space-y-3">
          <div>
            <SectionLabel
              className="flex-row! min-h-6 items-center! justify-between"
              withDivider={false}
              helper={
                anyTrend &&
                onSeeHistory && (
                  <button
                    type="button"
                    className="inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-primary-wh40k hover:bg-(--hover-bg)"
                    onClick={onSeeHistory}
                  >
                    <span className="not-italic">Rank history</span>{' '}
                    <ArrowUpRight aria-hidden size={15} />
                  </button>
                )
              }
            >
              Standing
            </SectionLabel>
            <div
              className={cn(
                'grid gap-(--kit-gap)',
                hasValidCluster ? 'grid-cols-2' : 'grid-cols-1'
              )}
            >
              <StandingTile
                label={guildComparisonLabel}
                delta={effectiveVsGuild}
                rank={showingUserGuild ? standing.rank : effectiveGuildRank}
                total={showingUserGuild ? standing.total : effectiveGuildTotal}
                scope={showingUserGuild ? 'projected' : 'in guild'}
                rankStatus={
                  showingUserGuild &&
                  scoreDelta !== VS_GUILD_NA &&
                  !standing.rank && (
                    <span
                      role="status"
                      className="flex flex-wrap items-center gap-x-2 text-sm text-secondary-wh40k"
                    >
                      <span>
                        {standing.loading
                          ? 'Loading rank…'
                          : 'Rank unavailable'}
                      </span>
                      {standing.retry && (
                        <button
                          type="button"
                          className="min-h-11 rounded-lg px-1 font-semibold text-primary-wh40k underline underline-offset-4"
                          onClick={() => void standing.retry?.()}
                        >
                          Retry rank
                        </button>
                      )}
                    </span>
                  )
                }
                history={guildRanks}
                season={seasonNumber}
              />
              {hasValidCluster && (
                <StandingTile
                  label="vs Cluster Avg"
                  delta={effectiveVsCluster}
                  rank={effectiveClusterRank}
                  total={effectiveClusterTotal}
                  scope="in cluster"
                  history={clusterRanks}
                  season={seasonNumber}
                />
              )}
            </div>
          </div>

          <div>
            <SectionLabel withDivider={false}>Damage</SectionLabel>
            <div className="mt-1 grid grid-cols-6 gap-px overflow-hidden rounded-xl border border-(--card-border) bg-(--card-border) [&>div]:col-span-2 [&>div:nth-child(-n+2)]:col-span-3 md:grid-cols-5 md:[&>div]:col-span-1 md:[&>div:nth-child(-n+2)]:col-span-1">
              {/* Total Damage sums battles and bombs; Avg Damage/Hit is battles-only, sans sweeps and 0-damage. */}
              <SummaryStat
                label="Total Damage"
                value={formatDamage(playerStats.totalDamage, 2)}
                caption="battles + bombs"
              />
              <SummaryStat
                label="Avg Damage/Hit"
                value={formatNumber(playerStats.avgDamagePerHit)}
                caption="excludes sweeps and zeroes"
              />
              <SummaryStat
                label="Avg Score"
                value={avgScoreTile !== null ? avgScoreTile.toFixed(2) : '--'}
                className={
                  avgScoreTile === null
                    ? ''
                    : avgScoreTile >= 1
                      ? 'text-green-400'
                      : 'text-red-400'
                }
              />
              <SummaryStat
                label="One-Shots"
                value={formatNumber(oneShots)}
                caption="at full HP"
              />
              <SummaryStat
                label="Sweeps"
                value={formatNumber(sweeps)}
                caption="below full HP"
              />
            </div>
          </div>

          <div>
            <SectionLabel withDivider={false}>Economy</SectionLabel>
            <div className="mt-1 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-(--card-border) bg-(--card-border) md:grid-cols-4">
              <SummaryStat
                label="Tokens Used"
                value={
                  capBudget
                    ? `${formatNumber(tokensUsed)}/${capBudget.seasonMax}`
                    : formatNumber(tokensUsed)
                }
                caption={capBudget ? 'of the season cap' : undefined}
              />
              <SummaryStat
                label="Tokens Available"
                value={
                  // The bank is aged to now, so the tile flips 2/3 → 3/3 as the countdown crosses zero.
                  capBudget
                    ? `${capBudget.bankNow}/3`
                    : tokenAvailability
                      ? `${tokenAvailability.tokens}/3`
                      : '--'
                }
                caption={
                  tokenStatus ? (
                    <span className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                      <span
                        aria-hidden="true"
                        className={`inline-block h-2 w-2 rounded-full ${tokenStatus.dot}`}
                      />
                      <span className={tokenStatus.tone}>
                        {tokenStatus.label}
                      </span>
                      {tokenAvailabilityCaption && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{tokenAvailabilityCaption}</span>
                        </>
                      )}
                    </span>
                  ) : (
                    tokenAvailabilityCaption
                  )
                }
              />
              <SummaryStat
                label="Still Reachable"
                value={
                  capBudget?.stillReachable != null
                    ? `${capBudget.stillReachable}/${capBudget.seasonMax}`
                    : '--'
                }
                className={
                  capBudget?.stillReachable != null &&
                  capBudget.stillReachable < capBudget.seasonMax
                    ? 'text-amber-300'
                    : ''
                }
                caption={
                  capBudget?.stillReachable != null
                    ? capBudget.stillReachable < capBudget.seasonMax
                      ? `${capBudget.seasonMax - capBudget.stillReachable} already out of reach`
                      : 'full season still on the table'
                    : undefined
                }
              />
              <SummaryStat
                label="Burn Timer"
                value={
                  capBudget ? formatCapClock(capBudget.capBudgetSeconds) : '--'
                }
                className={capBudgetToneClass}
                caption={capBudgetCaption}
              />
            </div>
            {/* Bombs get their own row, mirroring the token row. */}
            <div className="mt-1 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-(--card-border) bg-(--card-border) md:grid-cols-4">
              <SummaryStat
                label="Bombs Used"
                value={
                  bombBudget
                    ? `${formatNumber(bombsUsed)}/${bombBudget.seasonMax}`
                    : formatNumber(bombsUsed)
                }
                caption={bombBudget ? 'of the season cap' : undefined}
              />
              <SummaryStat
                label="Bombs Available"
                value={
                  bombBudget
                    ? `${bombBudget.bankNow}/1`
                    : tokenAvailability
                      ? `${tokenAvailability.bombs}/1`
                      : '--'
                }
                caption={
                  bombStatus ? (
                    <span className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                      <span
                        aria-hidden="true"
                        className={`inline-block h-2 w-2 rounded-full ${bombStatus.dot}`}
                      />
                      <span className={bombStatus.tone}>
                        {bombStatus.label}
                      </span>
                      {bombAvailabilityCaption && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{bombAvailabilityCaption}</span>
                        </>
                      )}
                    </span>
                  ) : (
                    bombAvailabilityCaption
                  )
                }
              />
              <SummaryStat
                label="Bombs Reachable"
                value={
                  bombBudget?.stillReachable != null
                    ? `${bombBudget.stillReachable}/${bombBudget.seasonMax}`
                    : '--'
                }
                className={
                  bombBudget?.stillReachable != null &&
                  bombBudget.stillReachable < bombBudget.seasonMax
                    ? 'text-amber-300'
                    : ''
                }
                caption={
                  bombBudget?.stillReachable != null
                    ? bombBudget.stillReachable < bombBudget.seasonMax
                      ? `${bombBudget.seasonMax - bombBudget.stillReachable} already out of reach`
                      : 'full season still on the table'
                    : undefined
                }
              />
              <SummaryStat
                label="Bomb Burn Timer"
                value={
                  bombBudget
                    ? formatCapClock(bombBudget.capBudgetSeconds)
                    : '--'
                }
                className={bombBudgetToneClass}
                caption={bombBudgetCaption}
              />
            </div>
            {capBudget && (
              <details className="text-sm text-secondary-wh40k">
                <summary className="cursor-pointer rounded-lg py-3 font-medium text-primary-wh40k">
                  How burn timers work
                </summary>
                <p>
                  At 3 tokens or 1 bomb, regeneration pauses. The timer shows
                  how long you can stay full and still earn every remaining
                  refill this season. Spend one to pause the timer.
                </p>
                <p className="mt-2">
                  When the timer reaches zero, one refill moves past the season
                  deadline. The timer resets for the next refill. A bomb needs
                  18 hours to recharge.
                </p>
              </details>
            )}
          </div>
        </div>
      </div>
      {/* Boss Detail */}
      <BossDetailSection
        bossStats={effectiveStats.bossStats ?? {}}
        primeStats={effectiveStats.primeStats ?? {}}
        hasValidCluster={hasValidCluster}
        playerName={playerName}
        guildCode={guildCode}
        season={selectedSeason}
        guildLabel={guildComparisonLabel}
        homeGuild={playerGuildLabel}
        showHomeRank={showingUserGuild}
      />
    </div>
  )
}

interface StandingTileProps {
  label: string
  delta: number | null
  rank?: number
  total?: number
  scope: 'in guild' | 'in cluster' | 'projected'
  rankStatus?: ReactNode
  history: (number | null)[]
  season: number
}

function hasRankHistory(ranks: (number | null)[]) {
  return ranks.filter((rank) => rank != null).length > 1
}

function StandingTile({
  label,
  delta,
  rank,
  total,
  scope,
  rankStatus,
  history,
  season
}: StandingTileProps) {
  const hasRank = Boolean(rank && rank > 0 && total && total > 0)
  const hasDelta = delta != null && Number.isFinite(delta)
  const first = season - history.length + 1
  const summary = history
    .map(
      (place, index) =>
        'S' + (first + index) + ' ' + (place ? '#' + place : 'unranked')
    )
    .join(', ')
  return (
    <div
      className={cn(
        'grid min-w-0 grid-cols-1 gap-1.5 rounded-xl border border-(--card-border) bg-(--card-bg) bg-linear-to-br from-[color-mix(in_srgb,var(--accent)_7%,transparent)] to-transparent p-(--kit-pad)',
        hasRank &&
          hasRankHistory(history) &&
          'xl:grid-cols-[minmax(0,1fr)_46%] xl:items-center xl:gap-x-6'
      )}
    >
      <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-1 gap-y-0.5 text-xs sm:text-sm xl:justify-start xl:gap-x-2">
        <span className="font-mono text-micro font-semibold uppercase tracking-[0.08em] text-secondary-wh40k wrap-anywhere">
          {label}
        </span>
        <span
          className={cn(
            'font-mono font-bold tabular-nums',
            !hasRank && 'w-full text-2xl',
            !hasDelta || !delta
              ? 'text-primary-wh40k'
              : delta > 0
                ? 'text-(--success)'
                : 'text-(--danger)'
          )}
        >
          {hasDelta ? (
            formatPercentageDiff(delta, 1)
          ) : (
            <>
              <span aria-hidden>—</span>
              <span className="sr-only">No comparison</span>
            </>
          )}
        </span>
      </div>
      {hasRank && (
        <div className="mt-auto flex flex-wrap items-baseline gap-x-1.5 xl:mt-0 tabular-nums">
          <span className="font-mono text-2xl leading-tight font-bold tracking-tight text-primary-wh40k sm:text-3xl">
            #{rank}
          </span>
          <span className="min-w-0 text-xs wrap-anywhere text-secondary-wh40k sm:text-sm">
            {scope === 'projected'
              ? `projected vs ${total} ${total === 1 ? 'player' : 'players'}`
              : `of ${total} ${scope}`}
          </span>
        </div>
      )}
      {!hasRank && rankStatus}
      {hasRank && hasRankHistory(history) && (
        <div
          role="img"
          title={summary}
          aria-label={'Rank ' + scope + ', ' + summary}
          className="flex flex-wrap items-center justify-between gap-x-1 border-t border-(--card-border) pt-1 text-xs tabular-nums text-secondary-wh40k sm:justify-start sm:gap-x-2 xl:col-start-2 xl:row-span-2 xl:row-start-1 xl:block xl:border-t-0 xl:pt-0"
        >
          <div className="min-w-0 xl:hidden">
            <RankPlot small primary={history} />
          </div>
          <div className="hidden xl:block">
            <RankPlot primary={history} />
            <div className="mt-1 flex justify-between">
              {history.map((_, i) => (
                <span key={first + i}>S{first + i}</span>
              ))}
            </div>
          </div>
          <span className="xl:hidden">
            S{first}–{season}
          </span>
        </div>
      )}
    </div>
  )
}

interface SummaryStatProps {
  label: string
  value: string
  className?: string
  caption?: ReactNode
}

function SummaryStat({ label, value, className, caption }: SummaryStatProps) {
  return (
    <div className="min-w-0 bg-(--card-bg) p-2.5 wrap-anywhere sm:p-(--kit-pad)">
      <div className="font-mono text-micro font-semibold uppercase tracking-[0.08em] text-secondary-wh40k">
        {label}
      </div>
      <div
        className={cn(
          'mt-0.5 font-mono text-lg font-bold tracking-tight tabular-nums text-primary-wh40k sm:text-xl',
          className
        )}
      >
        {value}
      </div>
      {caption && (
        <div className="mt-0.5 text-xs text-secondary-wh40k">{caption}</div>
      )}
    </div>
  )
}
