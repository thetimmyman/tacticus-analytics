'use client'

import { useMediaQuery } from '@/app/lib/hooks/useMediaQuery'
import { useId, useRef, useState } from 'react'
import {
  ChartNoAxesColumn,
  ChevronDown,
  Coins,
  SlidersHorizontal,
  Target
} from 'lucide-react'
import type { Rarity } from '@tacticus/app-core/rarity-utils'
import { RarityFilterControls } from '@/app/components/filters/RarityFilterControls'
import type {
  CompareMode,
  PerformanceMode,
  TokenWeightingMode
} from '@/app/components/performance/types'

const choice =
  'inline-flex no-transition min-w-0 min-h-11 items-center justify-center gap-1.5 rounded-lg border border-transparent px-2 text-sm font-semibold text-secondary-wh40k hover:text-primary-wh40k hover:inset-ring-1 aria-pressed:border-[color-mix(in_srgb,var(--accent)_45%,var(--card-border))] aria-pressed:bg-(--card-bg) aria-pressed:text-primary-wh40k aria-pressed:shadow-[inset_0_-2px_0_var(--accent)] disabled:opacity-60 disabled:cursor-not-allowed'
const group =
  'grid min-w-0 gap-0.5 rounded-xl border border-(--card-border) bg-(--surface-well) p-0.5'
const toggle =
  'flex min-h-11 min-w-0 items-center gap-2 rounded-lg text-sm font-medium text-primary-wh40k cursor-pointer'
const check = 'size-4 shrink-0 accent-(--accent)'

interface PerformanceControlsProps {
  availableRarities: Rarity[]
  selectedRarities: Rarity[]
  onRarityChange: (rarities: Rarity[]) => void
  hideInactivePlayers: boolean
  hiddenPlayerCount: number
  onHideInactiveChange: (nextValue: boolean) => void
  hasCluster: boolean
  compareMode: CompareMode
  onCompareModeChange: (mode: CompareMode) => void
  performanceMode: PerformanceMode
  onPerformanceModeChange: (mode: PerformanceMode) => void
  tokenModeAvailable: boolean
  tokenWeightingMode: TokenWeightingMode
  onTokenWeightingModeChange: (mode: TokenWeightingMode) => void
  tokenModeUsesApproximation: boolean
  showBossDetail: boolean
  onShowBossDetailChange: (nextValue: boolean) => void
  showFiveSeasonAverage: boolean
  onShowFiveSeasonAverageChange: (nextValue: boolean) => void
  targetLoopRange?: {
    availableLoops: number[]
    start: number
    end: number
  } | null
  onTargetLoopRangeChange?: (start: number, end: number) => void
}

export function PerformanceControls({
  availableRarities,
  selectedRarities,
  onRarityChange,
  hideInactivePlayers,
  hiddenPlayerCount,
  onHideInactiveChange,
  hasCluster,
  compareMode,
  onCompareModeChange,
  performanceMode,
  onPerformanceModeChange,
  tokenModeAvailable,
  tokenWeightingMode,
  onTokenWeightingModeChange,
  tokenModeUsesApproximation,
  showBossDetail,
  onShowBossDetailChange,
  showFiveSeasonAverage,
  onShowFiveSeasonAverageChange,
  targetLoopRange,
  onTargetLoopRangeChange
}: PerformanceControlsProps) {
  const [open, expand] = useState(false)
  const filterId = useId()
  const handlePerformanceModeChange = (mode: PerformanceMode) => {
    if (mode === 'token-weighted' && !tokenModeAvailable) {
      return
    }
    onPerformanceModeChange(mode)
  }
  const tokenContextLabel =
    compareMode === 'cluster' || compareMode === 'cluster-boss'
      ? 'Cluster'
      : 'Guild'

  // In Target Weighting the "Boss Only" Compare variants mean mains only, primes excluded.
  const isTargetMode = performanceMode === 'target-weighted'
  const primes = !compareMode.endsWith('-boss')
  const cluster = compareMode.startsWith('cluster')
  const targetLoopFirst = targetLoopRange?.availableLoops[0]
  const targetLoopLast =
    targetLoopRange?.availableLoops[targetLoopRange.availableLoops.length - 1]
  const targetLoopValues = targetLoopRange?.availableLoops ?? []
  const showTargetLoopRange =
    isTargetMode &&
    !!targetLoopRange &&
    !!onTargetLoopRangeChange &&
    targetLoopFirst !== undefined &&
    targetLoopLast !== undefined &&
    targetLoopFirst < targetLoopLast
  const targetLoopSummary =
    targetLoopRange && targetLoopRange.start === targetLoopRange.end
      ? `Loop ${targetLoopRange.start + 1}`
      : targetLoopRange
        ? `Loops ${targetLoopRange.start + 1}-${targetLoopRange.end + 1}`
        : ''
  const snapTargetStartLoop = (loopIndex: number): number => {
    const snapped = targetLoopValues.find((loop) => loop >= loopIndex)
    return snapped ?? targetLoopLast ?? loopIndex
  }
  const snapTargetEndLoop = (loopIndex: number): number => {
    for (let index = targetLoopValues.length - 1; index >= 0; index -= 1) {
      const loop = targetLoopValues[index]
      if (loop !== undefined && loop <= loopIndex) return loop
    }
    return targetLoopFirst ?? loopIndex
  }

  const narrow = !useMediaQuery('(min-width: 640px)')
  const trigger = useRef<HTMLButtonElement>(null)
  const filterButton = (
    <button
      ref={trigger}
      type="button"
      title="Filters"
      aria-label="Filters"
      aria-controls={filterId}
      aria-expanded={open}
      onClick={() => expand(!open)}
      className="inline-flex min-h-11 min-w-11 justify-center items-center gap-1.5 rounded-lg border border-(--card-border) px-2.5 text-sm font-semibold hover:bg-(--hover-bg)"
    >
      <SlidersHorizontal className="size-4" aria-hidden />
      <span className="hidden min-[365px]:inline">Filters</span>
      <ChevronDown
        className={'hidden sm:inline size-3.5 ' + (open ? 'rotate-180' : '')}
        aria-hidden
      />
    </button>
  )
  const comparison = (
    <>
      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
        {hasCluster ? (
          <div
            role="group"
            aria-label="Comparison group"
            className={group + ' grid-cols-2 flex-1'}
          >
            <button
              type="button"
              aria-label="Compare to Guild"
              aria-pressed={!cluster}
              onClick={() =>
                onCompareModeChange(primes ? 'guild' : 'guild-boss')
              }
              className={choice}
            >
              Guild
            </button>
            <button
              type="button"
              aria-label="Compare to Cluster"
              aria-pressed={cluster}
              onClick={() =>
                onCompareModeChange(primes ? 'cluster' : 'cluster-boss')
              }
              className={choice}
            >
              Cluster
            </button>
          </div>
        ) : (
          <span className="mr-auto text-sm font-medium text-secondary-wh40k">
            Guild comparison
          </span>
        )}
        <label className={toggle + ' px-1 max-[360px]:text-xs'}>
          <input
            type="checkbox"
            aria-label="Include primes"
            checked={primes}
            className={check}
            onChange={(e) =>
              onCompareModeChange(
                cluster
                  ? e.target.checked
                    ? 'cluster'
                    : 'cluster-boss'
                  : e.target.checked
                    ? 'guild'
                    : 'guild-boss'
              )
            }
          />

          <span>Include primes</span>
        </label>
      </div>

      <label className={toggle + ' px-1'}>
        <input
          type="checkbox"
          className={check}
          checked={showFiveSeasonAverage}
          onChange={(e) => onShowFiveSeasonAverageChange(e.target.checked)}
        />
        Previous 5 seasons
      </label>
    </>
  )
  return (
    <div
      className="min-w-0 space-y-2 rounded-xl border border-(--card-border) bg-(--card-bg) p-(--kit-pad)"
      onKeyDown={(event) => {
        if (event.key === 'Escape' && open) {
          expand(false)
          trigger.current?.focus()
        }
      }}
    >
      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-1.5 sm:grid-cols-[minmax(18rem,1fr)_minmax(16rem,1fr)] xl:grid-cols-[minmax(17rem,1fr)_minmax(16rem,1fr)_auto_auto]">
        <div
          role="group"
          aria-label="Scoring basis"
          className={group + ' grid-cols-3'}
        >
          {(
            [
              ['battle-weighted', 'Battle', ChartNoAxesColumn],
              ['token-weighted', 'Token', Coins],
              ['target-weighted', 'Target', Target]
            ] as const
          ).map(([id, name, Icon]) => (
            <button
              key={id}
              type="button"
              className={choice}
              aria-label={name + ' Weighting'}
              disabled={id === 'token-weighted' && !tokenModeAvailable}
              aria-pressed={performanceMode === id}
              title={
                id === 'target-weighted'
                  ? 'Ratio of actual damage to expected damage per token (boss HP ÷ anticipated tokens). A score of 1.0 is on target.'
                  : undefined
              }
              onClick={() => handlePerformanceModeChange(id)}
            >
              <Icon
                className="hidden size-4 shrink-0 min-[440px]:inline"
                aria-hidden
              />
              {name}
            </button>
          ))}
        </div>

        {!narrow && comparison}
        <div className="flex justify-end">{filterButton}</div>
      </div>
      <div
        id={filterId}
        hidden={!open}
        className="min-w-0 space-y-1 border-t border-(--card-border) pt-2"
      >
        {narrow && <div className="space-y-1">{comparison}</div>}
        <RarityFilterControls
          label="Rarity Filter"
          defaultRarities={['Legendary', 'Mythic']}
          availableRarities={availableRarities}
          selectedRarities={selectedRarities}
          onChange={onRarityChange}
          compact
        />
        {showFiveSeasonAverage && (
          <p className="text-xs text-secondary-wh40k">
            Historical results cover Legendary and Mythic battles.
          </p>
        )}
        <div className="flex min-w-0 flex-wrap items-center gap-x-6">
          {!isTargetMode && (
            <label className={toggle}>
              <input
                type="checkbox"
                className={check}
                checked={hideInactivePlayers}
                onChange={(e) => onHideInactiveChange(e.target.checked)}
              />
              Hide inactive members
            </label>
          )}
          <label className={toggle}>
            <input
              type="checkbox"
              className={check}
              checked={showBossDetail}
              onChange={(e) => onShowBossDetailChange(e.target.checked)}
            />
            Show boss details
          </label>
        </div>
      </div>
      <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-secondary-wh40k">
        {narrow && !open && (
          <span>
            {cluster ? 'Cluster' : 'Guild'} ·{' '}
            {primes ? 'Bosses + primes' : 'Bosses only'}
          </span>
        )}
        <span>
          {selectedRarities.length === 6
            ? 'All rarities'
            : selectedRarities.join(' · ')}
        </span>
        {isTargetMode ? (
          <span>Includes past members</span>
        ) : hideInactivePlayers ? (
          <span>{hiddenPlayerCount} hidden</span>
        ) : (
          <span>Including inactive members</span>
        )}
      </div>
      {!tokenModeAvailable &&
        performanceMode !== 'token-weighted' &&
        !isTargetMode && (
          <p className="text-xs text-secondary-wh40k">
            Token weighting will activate once season token stats are available.
          </p>
        )}
      {performanceMode === 'token-weighted' && (
        <div className="flex min-w-0 flex-wrap items-center gap-2 border-t border-(--card-border) pt-2">
          <span className="text-xs font-semibold text-secondary-wh40k">
            Token baseline
          </span>
          <div
            role="group"
            aria-label="Token baseline"
            className={group + ' grid-cols-2 flex-1 sm:max-w-96'}
          >
            {(
              [
                ['max', 'Max', 'Tokens Possible'],
                ['average', 'Average', 'Tokens Spent']
              ] as const
            ).map(([mode, name, rest]) => (
              <button
                key={mode}
                type="button"
                aria-label={name + ' ' + tokenContextLabel + ' ' + rest}
                aria-pressed={tokenWeightingMode === mode}
                className={choice}
                onClick={() => onTokenWeightingModeChange(mode)}
              >
                {name}
                <span className="sr-only md:not-sr-only">
                  {' ' + tokenContextLabel + ' ' + rest}
                </span>
              </button>
            ))}
          </div>
          {tokenModeUsesApproximation && (
            <p className="basis-full text-xs text-secondary-wh40k">
              Until season token stats arrive, token weighting uses
              participation share as an approximation.
            </p>
          )}
        </div>
      )}
      {showTargetLoopRange &&
        targetLoopRange &&
        onTargetLoopRangeChange &&
        targetLoopFirst !== undefined &&
        targetLoopLast !== undefined && (
          <fieldset className="min-w-0 border-t border-(--card-border) pt-2">
            <legend className="sr-only">Loop Range</legend>
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-secondary-wh40k">
                Loop Range
              </p>
              <span className="text-xs font-mono text-accent-wh40k">
                {targetLoopSummary}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <label className="min-w-0 text-xs text-secondary-wh40k">
                <span className="flex items-center justify-between">
                  <span>From</span>
                  <span
                    aria-hidden="true"
                    className="font-semibold tabular-nums text-primary-wh40k"
                  >
                    Loop {targetLoopRange.start + 1}
                  </span>
                </span>
                <input
                  type="range"
                  min={targetLoopFirst + 1}
                  max={targetLoopLast + 1}
                  step={1}
                  value={targetLoopRange.start + 1}
                  aria-label="From target loop"
                  aria-valuetext={`Loop ${targetLoopRange.start + 1}`}
                  onChange={(event) => {
                    const nextStart = snapTargetStartLoop(
                      Number(event.target.value) - 1
                    )
                    onTargetLoopRangeChange(
                      Math.min(nextStart, targetLoopRange.end),
                      targetLoopRange.end
                    )
                  }}
                  className="block min-h-11 w-full min-w-0 accent-(--accent)"
                />
              </label>
              <label className="min-w-0 text-xs text-secondary-wh40k">
                <span className="flex items-center justify-between">
                  <span>To</span>
                  <span
                    aria-hidden="true"
                    className="font-semibold tabular-nums text-primary-wh40k"
                  >
                    Loop {targetLoopRange.end + 1}
                  </span>
                </span>
                <input
                  type="range"
                  min={targetLoopFirst + 1}
                  max={targetLoopLast + 1}
                  step={1}
                  value={targetLoopRange.end + 1}
                  aria-label="To target loop"
                  aria-valuetext={`Loop ${targetLoopRange.end + 1}`}
                  onChange={(event) => {
                    const nextEnd = snapTargetEndLoop(
                      Number(event.target.value) - 1
                    )
                    onTargetLoopRangeChange(
                      targetLoopRange.start,
                      Math.max(nextEnd, targetLoopRange.start)
                    )
                  }}
                  className="block min-h-11 w-full min-w-0 accent-(--accent)"
                />
              </label>
            </div>
          </fieldset>
        )}
    </div>
  )
}
