'use client'

import { lazy, Suspense, useId, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { Button, EmptyState } from '@tacticus/ui-kit'
import { BossEasterEgg } from '@/app/components/ui/BossEasterEgg'
import { PageTabsSubnav } from '@/app/components/navigation/PageTabsSubnav'
import BossLevelSelector, {
  useBossStages,
  type BossScope
} from '@/app/components/BossLevelSelector'
import { BossPerformanceCalculationsFAQ } from './BossPerformanceCalculationsFAQ'
import { getPlaybookId } from '@/app/lib/boss-playbooks/playbook-id'
import { BossPerformanceHeader } from './BossPerformanceHeader'
import { BossStatsHighlights } from './BossStatsHighlights'
import { BossRankingsPanel } from './BossRankingsPanel'
import {
  BossPerformanceDataProvider,
  useBossPerformanceOverview
} from './hooks/useBossPerformanceData'
import {
  stageQuery,
  stageSelection,
  type Report,
  type StageChange
} from './stages'

const BossPlaybookSection = lazy(() =>
  import('./BossPlaybookSection').then((module) => ({
    default: module.BossPlaybookSection
  }))
)
const BossBattleLog = lazy(() => import('@/app/components/BossBattleLog'))
const BossTrends = lazy(() => import('./BossStageTrends'))
const BossLevelHeatmap = lazy(() =>
  import('./BossLevelHeatmap').then((module) => ({
    default: module.BossLevelHeatmap
  }))
)
const BossPrimes = lazy(() =>
  import('./BossPrimePerformanceGrid').then((module) => ({
    default: module.BossPrimePerformanceGrid
  }))
)

function Loading({ message }: { message: string }) {
  return (
    <div
      role="status"
      className="space-y-3 rounded-xl border border-(--card-border) bg-(--card-bg) p-(--kit-pad)"
    >
      <p className="text-sm font-medium text-secondary-wh40k">{message}</p>
      <div
        aria-hidden
        className="grid h-16 grid-cols-2 gap-(--kit-gap) motion-safe:animate-pulse md:grid-cols-4"
      >
        {[1, 2, 3, 4].map((n) => (
          <div key={n} className="rounded-lg bg-(--hover-bg)" />
        ))}
      </div>
    </div>
  )
}

function Retry({
  label,
  busy,
  again
}: {
  label: string
  busy: boolean
  again: () => void
}) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-(--card-border) bg-(--card-bg) p-(--kit-pad) text-sm text-primary-wh40k"
    >
      <span>{label}</span>
      <Button
        type="button"
        disabled={busy}
        variant="outline"
        onClick={again}
        className="min-h-11 text-sm"
      >
        {busy ? 'Retrying…' : 'Try again'}
      </Button>
    </div>
  )
}

// Level, report and filter changes are entirely client-side. Keep them in
// browser history without reloading guild metadata or moving the page.
export default function BossPerformanceContainer(scope: BossScope) {
  const search = useSearchParams().toString()
  function navigate(next: string, replace: boolean) {
    const url = window.location.pathname + '?' + next + window.location.hash
    if (replace) window.history.replaceState(null, '', url)
    else window.history.pushState(null, '', url)
  }
  return <BossReportView scope={scope} search={search} navigate={navigate} />
}

export function BossReportView({
  scope,
  search,
  navigate
}: {
  scope: BossScope
  search: string
  navigate: (next: string, replace: boolean) => void
}) {
  const { data, isPending, isError, refetch, isFetching } = useBossStages(scope)
  const state = stageSelection(isError ? [] : (data ?? []), search)
  const { active, report, stages } = state
  function change(next: StageChange) {
    if ('report' in next && next.report === report && !('lap' in next)) return
    const query = stageQuery(search, state, next)
    if (query !== search)
      navigate(query, 'include' in next || 'rarities' in next)
  }
  return (
    <div className="grid min-w-0 grid-cols-1 gap-(--kit-gap)">
      <BossLevelSelector
        scope={scope}
        state={state}
        change={change}
        key={JSON.stringify([scope.selectedGuild, scope.selectedSeason])}
      />
      {isError ? (
        <Retry
          label="Couldn’t load the raid stages."
          busy={isFetching}
          again={() => void refetch()}
        />
      ) : isPending ? (
        <Loading message="Loading raid stages…" />
      ) : !stages.length ? (
        <EmptyState title="No raid stages this season">
          There are no recorded battles to show for {scope.guildLabel} in season{' '}
          {scope.selectedSeason}. Try a different season.
        </EmptyState>
      ) : (
        active && (
          <BossPerformanceDataProvider
            key={JSON.stringify([
              scope.selectedGuild,
              scope.selectedSeason,
              active.code
            ])}
            selectedGuild={scope.selectedGuild}
            selectedSeason={scope.selectedSeason}
            level={active.code}
            fallbackBoss={active.slug}
            clusterCode={scope.clusterCode}
            seasonLoops={active.seasonLoops}
            rarity={active.rarity}
            set={Number(active.code.slice(1)) - 1}
          >
            <BossPerformanceContent
              report={report}
              logLap={state.logLap}
              stageLoops={active.stageLoops}
              onBattles={(lap) => change({ report: 'battles', lap })}
              primeName={state.primeName}
              onPrime={(name) => change({ prime: name })}
              onReport={(value) => change({ report: value })}
              onRankings={(prime) =>
                change({
                  report: prime ? 'primes' : 'players',
                  prime: prime ?? ''
                })
              }
            />
          </BossPerformanceDataProvider>
        )
      )}
    </div>
  )
}

const sections = [
  { value: 'players', label: 'Players' },
  { value: 'targets', label: 'Targets' },
  { value: 'trends', label: 'Trends' },
  { value: 'primes', label: 'Primes' },
  { value: 'battles', label: 'Battles' },
  { value: 'guide', label: 'Guide' }
] as const

function BossPerformanceContent({
  report,
  stageLoops,
  logLap,
  onBattles,
  primeName,
  onPrime,
  onRankings,
  onReport
}: {
  report: Report
  stageLoops: number[]
  logLap: number | null
  onBattles: (lap: number | null) => void
  primeName: string
  onPrime: (name: string) => void
  onRankings: (prime?: string) => void
  onReport: (report: Report) => void
}) {
  const id = useId()
  const {
    selectedGuild,
    selectedSeason,
    level,
    clusterCode,
    seasonLoops,
    displayBossName,
    loading,
    error,
    retry,
    refreshing,
    topStats
  } = useBossPerformanceOverview()
  function focusReport(name: Report) {
    const tab = document.getElementById(id + '-tab-' + name)
    tab?.focus({ preventScroll: true })
    tab?.scrollIntoView({ block: 'center' })
  }
  const hasGuide = Boolean(getPlaybookId(displayBossName))
  const active = report === 'guide' && !hasGuide ? 'players' : report
  // Keep a member’s sort and search when they compare a different report.
  // Never start a request just because a hidden tab exists.
  const [visited, setVisited] = useState<Report[]>([])
  if (!loading && !error && !visited.includes(active))
    setVisited([...visited, active])
  const tabs = sections
    .filter((tab) => tab.value !== 'guide' || hasGuide)
    .map((tab) => ({
      ...tab,
      shortLabel: tab.value === 'battles' ? 'Log' : tab.label,
      id: id + '-tab-' + tab.value,
      controls: id + '-panel-' + tab.value
    }))
  if (loading)
    return (
      <Loading message={'Loading ' + level + ' · ' + displayBossName + '…'} />
    )
  if (error)
    return (
      <Retry
        label={'Couldn’t load the report for ' + level + '.'}
        busy={refreshing}
        again={retry}
      />
    )
  if (!topStats.totalBossTokens && !topStats.totalPrimeTokens)
    return (
      <EmptyState title={'No battles available for ' + level}>
        Choose another stage or season.
      </EmptyState>
    )
  return (
    <BossEasterEgg bossName={displayBossName}>
      <span role="status" className="sr-only">
        {level} · {displayBossName} report ready.
      </span>
      <BossPerformanceHeader />
      <BossStatsHighlights />
      <PageTabsSubnav
        ariaLabel="Boss reports"
        value={active}
        className="max-sm:[&_button]:px-0.5 max-sm:[&_button]:min-w-11 max-sm:[&_button]:tracking-tight max-sm:[&_[role=tablist]]:space-x-0"
        tabs={tabs}
        onValueChange={(next) => {
          const tab = sections.find((section) => section.value === next)
          if (tab) onReport(tab.value)
        }}
      />
      {tabs.map((tab) => (
        <div
          key={tab.value}
          aria-labelledby={tab.id}
          role="tabpanel"
          id={tab.controls}
          hidden={active !== tab.value}
          className="min-w-0 space-y-(--kit-gap)"
        >
          {(active === tab.value ||
            ((tab.value === 'players' ||
              tab.value === 'primes' ||
              tab.value === 'trends' ||
              tab.value === 'targets') &&
              visited.includes(tab.value))) && (
            <Suspense fallback={<Loading message="Loading report…" />}>
              {tab.value === 'players' ? (
                <BossRankingsPanel />
              ) : tab.value === 'targets' ? (
                <BossLevelHeatmap />
              ) : tab.value === 'guide' ? (
                <BossPlaybookSection
                  asReport
                  displayBossName={displayBossName}
                />
              ) : tab.value === 'trends' ? (
                <BossTrends
                  battles={(lap) => {
                    onBattles(lap)
                    focusReport('battles')
                  }}
                  rankings={(prime) => {
                    onRankings(prime)
                    focusReport(prime ? 'primes' : 'players')
                  }}
                />
              ) : tab.value === 'primes' ? (
                <BossPrimes primeName={primeName} onPrime={onPrime} />
              ) : (
                <BossBattleLog
                  selectedGuild={selectedGuild}
                  selectedSeason={selectedSeason}
                  level={level}
                  bossName={displayBossName}
                  clusterCode={clusterCode}
                  seasonLoops={seasonLoops}
                  stageLoops={stageLoops}
                  lap={logLap}
                  onLap={onBattles}
                />
              )}
            </Suspense>
          )}
        </div>
      ))}
      <BossPerformanceCalculationsFAQ />
    </BossEasterEgg>
  )
}
