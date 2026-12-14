'use client'

import {
  displayResult,
  scoreLabel,
  signed,
  type TargetScores
} from './performance-display'
import type {
  CompareMode,
  PerformanceMode,
  PreparedPerformanceSummary,
  TokenWeightingMode
} from '@/app/components/performance/types'

interface PerformanceSummaryWidgetsProps {
  targets?: TargetScores
  playerSummaries: PreparedPerformanceSummary[]
  topPlayer: PreparedPerformanceSummary | null
  compareMode: CompareMode
  performanceMode: PerformanceMode
  tokenModeActive: boolean
  tokenModeUsesApproximation: boolean
  tokenWeightingMode: TokenWeightingMode
}

export function PerformanceSummaryWidgets({
  targets,
  playerSummaries,
  topPlayer,
  compareMode,
  performanceMode,
  tokenModeActive,
  tokenModeUsesApproximation,
  tokenWeightingMode
}: PerformanceSummaryWidgetsProps) {
  if (playerSummaries.length === 0) {
    return null
  }

  const target = performanceMode === 'target-weighted'
  const token = performanceMode === 'token-weighted'
  const reference = target ? 1 : 0
  const results = playerSummaries.map((row) =>
    displayResult(row, target, targets)
  )
  const high = results.filter(
    (value) => value != null && value > reference
  ).length
  const low = results.filter(
    (value) => value != null && value < reference
  ).length
  const even = results.filter((value) => value === reference).length
  const missing = results.length - high - low - even
  const contextLabel = compareMode.startsWith('cluster') ? 'Cluster' : 'Guild'
  const baselineLabel =
    contextLabel +
    (tokenWeightingMode === 'average'
      ? ' average tokens spent'
      : ' max tokens possible')
  const top = topPlayer ? displayResult(topPlayer, target, targets) : null
  const labels = [
    {
      label: target ? 'Above target' : 'Above Average',
      count: high,
      fill: 'bg-(--accent)'
    },
    {
      label: target ? 'On target' : 'At average',
      count: even,
      fill: 'bg-(--text-secondary)'
    },
    {
      label: target ? 'Below target' : 'Below Average',
      count: low,
      fill: target ? 'bg-orange-500' : 'bg-red-500'
    },
    ...(missing
      ? [{ label: 'Unscored', count: missing, fill: 'bg-(--card-border)' }]
      : [])
  ]
  return (
    <section
      aria-label="Performance Summary"
      className="min-w-0 rounded-xl border border-(--card-border) bg-(--card-bg) px-(--kit-pad) pb-2 pt-2"
    >
      <h2 className="sr-only">Performance Summary</h2>
      <div className="flex items-center gap-3 sm:gap-6">
        <div className="grid min-w-0 flex-1 grid-flow-col auto-cols-fr gap-1.5">
          {labels.map(({ label, count }) => (
            <div
              key={label}
              className="flex min-w-0 flex-col gap-x-1.5 min-[370px]:flex-row min-[370px]:items-center"
            >
              <strong className="text-lg leading-6 tabular-nums text-primary-wh40k">
                {count}
              </strong>
              <span className="text-xs font-medium text-secondary-wh40k">
                {label}
              </span>
            </div>
          ))}
        </div>
        <span className="sr-only sm:not-sr-only text-xs text-secondary-wh40k">
          {playerSummaries.length} qualified players
        </span>
      </div>
      <div
        aria-hidden
        className="mt-1.5 flex h-1.5 overflow-hidden rounded-full"
      >
        {labels.map(({ label, count, fill }) =>
          count ? (
            <span key={label} className={fill} style={{ flex: count }} />
          ) : null
        )}
      </div>
      {token && (
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-secondary-wh40k">
          {tokenModeActive ? (
            <>
              <span>Baseline uses {baselineLabel}.</span>
              {tokenModeUsesApproximation && (
                <span>Estimated from battle participation.</span>
              )}
              {topPlayer && top != null && (
                <span>
                  Top Performer · {topPlayer.displayName} ·{' '}
                  {scoreLabel(top, false)} (raw{' '}
                  {signed(topPlayer.basePerformanceValue)})
                </span>
              )}
            </>
          ) : (
            <span>Token stats unavailable. Showing battle scores.</span>
          )}
        </div>
      )}
    </section>
  )
}
