'use client'

import type { Dispatch, SetStateAction } from 'react'
import { ChevronDown } from 'lucide-react'
import { formatDamage, formatNumber } from '@tacticus/app-core/formatters'
import { Stat } from '@tacticus/ui-kit'
import { PerformanceNotes } from './PerformanceNotes'
import { summaryTooltips } from './boss-performance-tooltips'

export function BossPerformanceSummaryStats({
  reviewCount,
  problemBosses,
  improvingBosses,
  averageTokensPerBoss,
  averageDamagePerHitAcross,
  averageEfficiencyPct,
  isLoopTableOpen,
  setIsLoopTableOpen,
  hasLaps,
  stageReport
}: {
  reviewCount: number
  problemBosses: number
  improvingBosses: number
  averageTokensPerBoss: number | null
  averageDamagePerHitAcross: number
  averageEfficiencyPct: number
  isLoopTableOpen: boolean
  setIsLoopTableOpen: Dispatch<SetStateAction<boolean>>
  hasLaps: boolean
  stageReport: boolean
}) {
  return (
    <div className="mb-2">
      <div className="grid grid-cols-2 items-center gap-3 sm:grid-cols-[2fr_1fr_1fr]">
        <div className="max-sm:col-span-2">
          <div
            aria-hidden
            className="mb-2 flex h-1.5 overflow-hidden rounded-full"
          >
            <span className="bg-rose-500" style={{ flex: problemBosses }} />
            <span className="bg-amber-500" style={{ flex: reviewCount }} />
            <span
              className="bg-emerald-500"
              style={{ flex: improvingBosses }}
            />
          </div>
          <div className="flex justify-between gap-x-2">
            {(
              [
                ['Needs attention', problemBosses, 'bg-rose-500'],
                ['Review', reviewCount, 'bg-amber-500'],
                ['Performing well', improvingBosses, 'bg-emerald-500']
              ] as const
            ).map(([label, count, shade]) => (
              <span
                key={label}
                className="flex items-baseline gap-1 text-xs leading-snug text-secondary-wh40k"
              >
                <span
                  aria-hidden
                  className={'size-2 shrink-0 rounded-full ' + shade}
                />
                <strong className="font-semibold text-primary-wh40k">
                  {count}
                </strong>{' '}
                {label}
              </span>
            ))}
          </div>
        </div>
        <Stat
          size="lg"
          label="Avg. tokens per target"
          value={
            averageTokensPerBoss == null
              ? '—'
              : formatNumber(averageTokensPerBoss, 1)
          }
        />
        <Stat
          size="lg"
          label="Avg. damage per hit"
          value={formatDamage(averageDamagePerHitAcross)}
        />
      </div>
      <div className="mt-2 flex flex-wrap items-start justify-between gap-x-3">
        {hasLaps && (
          <button
            type="button"
            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-(--card-border) px-3 text-sm font-medium hover:bg-(--hover-bg)"
            aria-expanded={isLoopTableOpen}
            onClick={() => setIsLoopTableOpen(!isLoopTableOpen)}
          >
            {isLoopTableOpen ? 'Hide lap results' : 'Compare laps'}
            <ChevronDown
              aria-hidden
              size={16}
              className={isLoopTableOpen ? 'rotate-180' : ''}
            />
          </button>
        )}
        <PerformanceNotes
          label="About these numbers"
          notes={[
            stageReport
              ? 'Main hit averages exclude partial finishes and zeros. Primes use every positive hit. Tokens include all attempts.'
              : 'Hit averages use all positive hits, including finishes. Tokens include zero damage. A dash marks an incomplete breakdown.',
            'In the lap table, damage per token divides the damage counted for the shown targets by their tokens. Arrows compare each value with the previous recorded lap.',
            summaryTooltips.problemBosses(problemBosses),
            summaryTooltips.performingWell(improvingBosses),
            summaryTooltips.averageTokens(averageTokensPerBoss),
            summaryTooltips.damageEfficiency(
              averageDamagePerHitAcross,
              averageEfficiencyPct
            )
          ]}
        />
      </div>
    </div>
  )
}
