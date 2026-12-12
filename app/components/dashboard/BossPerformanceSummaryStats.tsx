'use client'

import type { Dispatch, SetStateAction } from 'react'
import { ChevronDown } from 'lucide-react'
import { formatDamage, formatNumber } from '@tacticus/app-core/formatters'
import { Stat } from '@tacticus/ui-kit'
import { PerformanceNotes } from './PerformanceNotes'
import { summaryTooltips } from './boss-performance-tooltips'

export function BossPerformanceSummaryStats({
  problemBosses,
  improvingBosses,
  averageTokensPerBoss,
  averageDamagePerHitAcross,
  averageEfficiencyPct,
  isLoopTableOpen,
  setIsLoopTableOpen,
  hasLaps
}: {
  problemBosses: number
  improvingBosses: number
  averageTokensPerBoss: number
  averageDamagePerHitAcross: number
  averageEfficiencyPct: number
  isLoopTableOpen: boolean
  setIsLoopTableOpen: Dispatch<SetStateAction<boolean>>
  hasLaps: boolean
}) {
  return (
    <div className="mb-2">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat size="lg" label="Needs attention" value={problemBosses} />
        <Stat size="lg" label="Performing well" value={improvingBosses} />
        <Stat
          size="lg"
          label="Avg. tokens per target"
          value={formatNumber(averageTokensPerBoss, 0)}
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
