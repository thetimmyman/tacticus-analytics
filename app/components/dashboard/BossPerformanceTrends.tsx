'use client'

import { lapNumbering } from '../dashboard-summary/lap-numbering'
import { useMemo, useState } from 'react'
import {
  useBossDifficultyAnalysis,
  useBossPerformanceMetrics,
  useDamageByBossLoop
} from '@/app/lib/hooks/queries'
import { Panel, EmptyState } from '@tacticus/ui-kit'
import type { StageReport } from '../boss-performance/report-laps'
import { compareLaps } from './target-laps'
import { targetMetrics, type TargetSource } from './target-metrics'
import type { TargetFilter } from './boss-performance-trends-types'
import { ReportStatus } from '../dashboard-summary/ReportStatus'
import { BossPerformanceSummaryStats } from './BossPerformanceSummaryStats'
import { BossPerformanceLoopTable } from './BossPerformanceLoopTable'
import { BossPerformanceBossList } from './BossPerformanceBossList'

interface BossPerformanceTrendsProps {
  selectedGuild: string
  selectedSeason: string
  className?: string
}
export function BossPerformanceTrends({
  selectedGuild,
  selectedSeason,
  className
}: BossPerformanceTrendsProps) {
  const {
    data: bossPerformanceData,
    isLoading,
    isError,
    refetch
  } = useBossPerformanceMetrics(selectedGuild, selectedSeason, {
    enabled: !!selectedGuild && !!selectedSeason
  })

  const {
    data: bossTimeData,
    isError: timeError,
    refetch: retryTime
  } = useBossDifficultyAnalysis(
    selectedGuild,
    selectedSeason,
    ['Legendary', 'Mythic'],
    { enabled: !!selectedGuild && !!selectedSeason }
  )

  const {
    data: damageByLoopData,
    isError: lapError,
    refetch: retryLaps
  } = useDamageByBossLoop(selectedGuild, selectedSeason, {
    enabled: !!selectedGuild && !!selectedSeason
  })

  if (isLoading || isError || !bossPerformanceData?.length) {
    return (
      <Panel
        title="Boss Performance Trends"
        headingLevel={2}
        className={className}
      >
        <ReportStatus
          name="Boss trends"
          state={isLoading ? 'pending' : isError ? 'failed' : 'ready'}
          retry={() => void refetch()}
          empty="No boss performance data available for this season"
        />
      </Panel>
    )
  }

  return (
    <>
      {(timeError || lapError) && (
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-(--card-border) px-3 text-sm">
          <span role="status">
            {timeError && lapError
              ? 'Timing and lap details are unavailable.'
              : timeError
                ? 'Timing details are unavailable.'
                : 'Lap details are unavailable.'}
          </span>
          <button
            type="button"
            className="min-h-11 rounded-lg px-3 font-semibold hover:bg-(--hover-bg)"
            onClick={() => {
              if (timeError) void retryTime()
              if (lapError) void retryLaps()
            }}
          >
            Retry details
          </button>
        </div>
      )}
      <TargetAnalysis
        key={JSON.stringify([selectedGuild, selectedSeason])}
        className={className}
        bossPerformanceData={bossPerformanceData}
        bossTimeData={timeError ? undefined : bossTimeData}
        damageByLoopData={lapError ? undefined : damageByLoopData}
      />
    </>
  )
}

export function StageAnalysis({
  stage,
  level,
  name
}: {
  stage: StageReport
  level: string
  name: string
}) {
  return (
    <TargetAnalysis
      stage={stage}
      levelFilter={level}
      bossFilter={name}
      bossPerformanceData={stage.metrics}
      damageByLoopData={stage.damage}
    />
  )
}

function TargetAnalysis({
  stage,
  levelFilter,
  bossFilter,
  bossPerformanceData,
  bossTimeData,
  damageByLoopData,
  className
}: TargetSource & { className?: string; bossFilter?: string }) {
  const [sortBy, setSortBy] = useState<
    'problems' | 'damage' | 'tokens' | 'duration'
  >('problems')
  const [targetFilter, setTargetFilter] = useState<TargetFilter>('all')
  const [isLoopTableOpen, setIsLoopTableOpen] = useState(false)
  const [expandedLoopIndex, setExpandedLoopIndex] = useState<number | null>(
    null
  )
  const [expandedBosses, setExpandedBosses] = useState<Set<string>>(new Set())

  const toggleBossExpansion = (bossId: string) => {
    const newExpanded = new Set(expandedBosses)
    if (newExpanded.has(bossId)) {
      newExpanded.delete(bossId)
    } else {
      newExpanded.add(bossId)
    }
    setExpandedBosses(newExpanded)
  }

  const displayLap = useMemo(() => {
    const label = lapNumbering(
      (damageByLoopData?.data ?? []).map((row) => row.loop)
    )
    return (loop: number) => stage?.tokens[loop]?.displayLoop ?? label(loop)
  }, [stage, damageByLoopData])
  const targets = useMemo(
    () =>
      targetMetrics(
        {
          stage,
          levelFilter,
          bossPerformanceData,
          bossTimeData,
          damageByLoopData
        },
        displayLap
      ),
    [
      stage,
      levelFilter,
      bossPerformanceData,
      bossTimeData,
      damageByLoopData,
      displayLap
    ]
  )
  const bossMetrics = useMemo(
    () =>
      targets
        .filter(
          (boss) =>
            targetFilter === 'all' ||
            (targetFilter === 'primes'
              ? boss.isTarget === 'prime'
              : boss.isTarget === 'boss')
        )
        .sort((a, b) => {
          switch (sortBy) {
            case 'problems': {
              return (
                a.damageEfficiencyPct - b.damageEfficiencyPct ||
                a.averageDamagePerHit - b.averageDamagePerHit
              )
            }
            case 'damage':
              return b.averageDamagePerHit - a.averageDamagePerHit
            case 'tokens':
              return (b.tokenCount ?? -1) - (a.tokenCount ?? -1)
            case 'duration':
              if (a.averageTimeToKill === null && b.averageTimeToKill === null)
                return 0
              if (a.averageTimeToKill === null) return 1
              if (b.averageTimeToKill === null) return -1
              return a.averageTimeToKill - b.averageTimeToKill
            default:
              return 0
          }
        }),

    [targets, sortBy, targetFilter]
  )
  const loopMetrics = useMemo(
    () =>
      compareLaps(
        bossMetrics.flatMap((boss) =>
          boss.rows.map((row) => ({
            name: row.bossName,
            loop: row.loop,
            avgDamage: row.avgDamage,
            tokenCount: row.tokenCount,
            totalDamage: row.totalDamage,
            maxDamage: boss.maxDamage
          }))
        ),
        displayLap
      ),
    [bossMetrics, displayLap]
  )
  const problemBosses = bossMetrics.filter(
    (boss) => boss.problemSeverity === 'high'
  ).length
  const improvingBosses = bossMetrics.filter(
    (boss) => boss.problemSeverity === 'low'
  ).length

  const averageTokensPerBoss =
    bossMetrics.length && bossMetrics.every((boss) => boss.tokenCount != null)
      ? bossMetrics.reduce((sum, boss) => sum + (boss.tokenCount ?? 0), 0) /
        bossMetrics.length
      : null
  const hitCount = bossMetrics.reduce((sum, boss) => sum + boss.hitCount, 0)
  const averageDamagePerHitAcross = hitCount
    ? bossMetrics.reduce((sum, boss) => sum + boss.totalDamage, 0) / hitCount
    : 0
  const averageEfficiencyPct = bossMetrics.length
    ? bossMetrics.reduce((sum, boss) => sum + boss.damageEfficiencyPct, 0) /
      bossMetrics.length
    : 0

  return (
    <Panel
      title="Boss Performance Analysis"
      headingLevel={2}
      className={className}
      meta={
        stage
          ? levelFilter + ' · ' + bossFilter + ' · Scored hits'
          : 'Legendary and Mythic · Positive hits'
      }
      actions={
        <>
          <label className="inline-flex min-w-0 items-center gap-2 text-xs font-medium text-secondary-wh40k max-sm:w-full max-sm:[&_select]:grow">
            <span className="max-sm:w-12">Show</span>
            <select
              value={targetFilter}
              onChange={(e) => setTargetFilter(e.target.value as TargetFilter)}
              className="min-h-11 min-w-0 max-w-full rounded-lg border border-(--card-border) bg-(--dropdown-bg-solid) px-2 text-base sm:text-sm text-primary-wh40k disabled:cursor-not-allowed"
            >
              <option value="all">
                {bossFilter ? 'Boss + Primes' : 'All Targets'}
              </option>
              <option value="bosses">Bosses Only</option>
              <option value="primes">Primes Only</option>
            </select>
          </label>
          <label className="inline-flex min-w-0 items-center gap-2 text-xs font-medium text-secondary-wh40k max-sm:w-full max-sm:[&_select]:grow">
            <span className="shrink-0 max-sm:w-12">Sort by</span>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              className="min-h-11 min-w-0 max-w-full rounded-lg border border-(--card-border) bg-(--dropdown-bg-solid) px-2 text-base sm:text-sm text-primary-wh40k"
            >
              <option value="problems">Lowest efficiency</option>
              <option value="damage">Highest average hit</option>
              <option value="tokens">Most tokens</option>
              <option value="duration">Fastest clear</option>
            </select>
          </label>
        </>
      }
    >
      {!bossMetrics.length ? (
        <EmptyState
          title="No matching targets"
          action={
            targetFilter !== 'all' && (
              <button
                type="button"
                onClick={() => setTargetFilter('all')}
                className="min-h-11 rounded-lg border border-(--card-border) px-3 font-medium text-primary-wh40k hover:bg-(--hover-bg)"
              >
                Show all targets
              </button>
            )
          }
        />
      ) : (
        <>
          {/* Summary Stats */}
          <BossPerformanceSummaryStats
            hasLaps={loopMetrics.length > 0}
            stageReport={Boolean(stage)}
            reviewCount={bossMetrics.length - problemBosses - improvingBosses}
            problemBosses={problemBosses}
            improvingBosses={improvingBosses}
            averageTokensPerBoss={averageTokensPerBoss}
            averageDamagePerHitAcross={averageDamagePerHitAcross}
            averageEfficiencyPct={averageEfficiencyPct}
            isLoopTableOpen={isLoopTableOpen}
            setIsLoopTableOpen={setIsLoopTableOpen}
          />

          {/* Loop Analysis Table */}
          {isLoopTableOpen && loopMetrics.length > 0 && (
            <BossPerformanceLoopTable
              loopMetrics={loopMetrics}
              expandedLoopIndex={expandedLoopIndex}
              setExpandedLoopIndex={setExpandedLoopIndex}
            />
          )}

          {/* Boss Performance List */}
          <BossPerformanceBossList
            bossMetrics={bossMetrics}
            expandedBosses={expandedBosses}
            toggleBossExpansion={toggleBossExpansion}
          />
        </>
      )}
    </Panel>
  )
}
