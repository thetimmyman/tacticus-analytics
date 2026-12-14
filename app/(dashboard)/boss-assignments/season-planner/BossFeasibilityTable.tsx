'use client'

import StageBudget from './StageBudget'
import { useMediaQuery } from '@/app/lib/hooks/useMediaQuery'
import { BossPortrait } from '@/app/components/ui/BossPortrait'
import { passName, quietClass } from './plan-controls'
import { memo, useState } from 'react'
import { formatNumber } from '@tacticus/app-core/formatters'
import { DataTable, type DataTableColumn } from '@tacticus/ui-kit'
import type { BossStageEntry } from '@/app/lib/boss-assignments/season-sequence'
import { getBossDisplayName } from '@/app/lib/resolvers/boss-identity'
import {
  buildCumulativeFeasibility,
  reachableStageIndex,
  stageBudgetTokens,
  stageHasOfficerTarget
} from '@/app/lib/season-forecast/boss-feasibility-math'

interface BossFeasibilityTableProps {
  sequence: BossStageEntry[]
  /** Projected spendable tokens by season end; marks how far the guild can reach. */
  tokensSpendable?: number | null
}

/** Officer-skipped primes show "Skipped" instead of silently shrinking totals. */
function PrimesCell({ entry }: { entry: BossStageEntry }) {
  const primes = [entry.encounters.prime1, entry.encounters.prime2].filter(
    (prime): prime is NonNullable<typeof prime> => prime != null
  )
  const skippedCount = primes.filter((prime) => prime.skipped === true).length
  const activeCount = primes.length - skippedCount
  return (
    <>
      {activeCount > 0 ? `+${activeCount}` : '—'}
      {skippedCount > 0 && (
        <span className="ml-1 text-xs uppercase tracking-wide text-secondary-wh40k">
          {skippedCount} Skipped
        </span>
      )}
    </>
  )
}

interface FeasibilityRow {
  entry: BossStageEntry
  cumulative: number | null
  outOfReach: boolean
}

const stageKey = (entry: BossStageEntry) =>
  `${entry.stageCode}-${entry.loopIndex}`

// Primary colour is explicit because DataTable's `<td>` forces `text-secondary`.
const renderStageCell = (entry: BossStageEntry) => (
  <>
    {entry.stageCode}
    <span className="text-secondary-wh40k"> · {passName(entry.loopIndex)}</span>
    {entry.isCurrentStage && (
      <span className="ml-1 text-xs text-primary-wh40k">now</span>
    )}
  </>
)

const renderBossCell = (entry: BossStageEntry) => (
  <span className="text-primary-wh40k">
    {getBossDisplayName(entry.encounters.main.bossName)}
  </span>
)

const renderHpCell = (entry: BossStageEntry) => (
  <span className="text-primary-wh40k">
    {formatNumber(entry.encounters.main.remainingHp)} /{' '}
    {formatNumber(entry.encounters.main.maxHp)}
  </span>
)

const LOW_CONFIDENCE_COLUMNS: DataTableColumn<BossStageEntry>[] = [
  {
    key: 'stage',
    header: 'Stage',
    sortable: false,
    render: renderStageCell
  },
  { key: 'boss', header: 'Boss', sortable: false, render: renderBossCell },
  {
    key: 'remainingHp',
    header: 'Remaining HP',
    sortable: false,
    render: renderHpCell
  },
  {
    key: 'primes',
    header: 'Primes',
    sortable: false,
    render: (entry) => <PrimesCell entry={entry} />
  }
]

/** Never sorted: the rotation order is the data. */
function buildFeasibilityColumns(
  hasOfficerTargets: boolean
): DataTableColumn<FeasibilityRow>[] {
  return [
    {
      key: 'stage',
      header: 'Stage',
      sortable: false,
      render: ({ entry, outOfReach }) => (
        <>
          {renderStageCell(entry)}
          {outOfReach ? (
            <span className="block text-xs font-semibold text-secondary-wh40k">
              Over budget
            </span>
          ) : null}
        </>
      )
    },
    {
      key: 'boss',
      header: 'Boss',
      sortable: false,
      render: ({ entry }) => renderBossCell(entry)
    },
    {
      key: 'remainingHp',
      header: 'Remaining HP',
      sortable: false,
      render: ({ entry }) => renderHpCell(entry)
    },
    {
      key: 'primes',
      header: 'Primes',
      sortable: false,
      render: ({ entry }) => <PrimesCell entry={entry} />
    },
    {
      // With targets: source-labelled with variance, e.g. "Target 20 · est 26 (+6)".
      key: 'budget',
      header: hasOfficerTargets ? 'Budget' : 'Est. tokens',
      sortable: false,
      render: ({ entry }) => (
        <span className="text-primary-wh40k">
          {!(stageBudgetTokens(entry) > 0) ? (
            '—'
          ) : !hasOfficerTargets ? (
            formatNumber(entry.estimatedTokensNeeded)
          ) : stageHasOfficerTarget(entry) ? (
            <>
              Target {formatNumber(stageBudgetTokens(entry))}
              {typeof entry.budgetVarianceTokens === 'number' &&
                entry.budgetVarianceTokens !== 0 && (
                  <span className="ml-1 text-xs text-secondary-wh40k">
                    · est {formatNumber(entry.estimatedTokensNeeded)} (
                    {entry.budgetVarianceTokens > 0 ? '+' : ''}
                    {formatNumber(entry.budgetVarianceTokens)})
                  </span>
                )}
            </>
          ) : (
            <>Est {formatNumber(stageBudgetTokens(entry))}</>
          )}
        </span>
      )
    },
    {
      key: 'cumulative',
      header: 'Cumulative',
      sortable: false,
      render: ({ cumulative }) => (
        <span className="font-semibold text-primary-wh40k">
          {cumulative === null ? '—' : formatNumber(cumulative)}
        </span>
      )
    },
    {
      key: 'difficulty',
      header: 'Difficulty',
      sortable: false,
      render: ({ entry }) => (
        <span className="capitalize text-primary-wh40k">
          {entry.estimatedTokensNeeded > 0 ? entry.difficulty : '—'}
        </span>
      )
    }
  ]
}

function SmallBudgetList({
  rows,
  signal
}: {
  rows: FeasibilityRow[]
  signal: boolean
}) {
  const [expanded, setExpanded] = useState(false)
  const visible = expanded ? rows : rows.slice(0, 5)
  return (
    <>
      <ul className="divide-y divide-(--card-border)">
        {visible.map(({ entry, cumulative, outOfReach }) => {
          const cost = stageBudgetTokens(entry)
          const variance = entry.budgetVarianceTokens
          const boss = getBossDisplayName(entry.encounters.main.bossName)
          return (
            <li
              key={stageKey(entry)}
              className="flex items-start gap-2.5 py-2.5 text-xs leading-relaxed text-secondary-wh40k"
            >
              <span className="shrink-0" aria-hidden="true">
                <BossPortrait size="small" bossName={boss} />
              </span>
              <div className="min-w-0 flex-1 wrap-anywhere">
                <div className="flex flex-wrap items-center justify-between gap-x-2">
                  <strong className="text-sm text-primary-wh40k">
                    {entry.stageCode} · {boss}
                  </strong>
                  <span>
                    {passName(entry.loopIndex)}
                    {entry.isCurrentStage ? ' · Now' : ''}
                  </span>
                </div>
                <p>
                  HP {renderHpCell(entry)} · Primes <PrimesCell entry={entry} />
                </p>
                {signal ? (
                  <div className="mt-0.5 tabular-nums">
                    {cost > 0 ? (
                      <p>
                        <strong className="text-primary-wh40k">
                          {stageHasOfficerTarget(entry) ? 'Target' : 'Estimate'}{' '}
                          {formatNumber(cost)}
                        </strong>
                        {typeof variance === 'number' && variance !== 0
                          ? ' · model ' +
                            formatNumber(entry.estimatedTokensNeeded) +
                            ' (' +
                            (variance > 0 ? '+' : '') +
                            formatNumber(variance) +
                            ')'
                          : ''}
                        {entry.estimatedTokensNeeded > 0
                          ? ' · ' + entry.difficulty
                          : ''}
                      </p>
                    ) : (
                      <p>Cost unavailable</p>
                    )}
                    {cumulative !== null ? (
                      <p>
                        {formatNumber(cumulative)} tokens total
                        {outOfReach ? ' · Over budget' : ''}
                      </p>
                    ) : null}
                  </div>
                ) : null}
              </div>
            </li>
          )
        })}
      </ul>
      {rows.length > 5 ? (
        <button
          type="button"
          className={quietClass + ' w-full'}
          aria-expanded={expanded}
          onClick={() => setExpanded((value) => !value)}
        >
          {expanded
            ? 'Show fewer stages'
            : 'See all ' + rows.length + ' stages'}
        </button>
      ) : null}
    </>
  )
}

function BossFeasibilityTable({
  sequence,
  tokensSpendable
}: BossFeasibilityTableProps) {
  const narrow = useMediaQuery('(max-width:767px)')
  if (!sequence.length) return null
  const hasOfficerTargets = sequence.some(stageHasOfficerTarget)
  const hasDamageSignal = sequence.some((entry) => stageBudgetTokens(entry) > 0)
  const missing = sequence.findIndex((entry) => !(stageBudgetTokens(entry) > 0))
  const rows = buildCumulativeFeasibility(sequence)
  const reach =
    missing === -1 && tokensSpendable != null
      ? reachableStageIndex(rows, tokensSpendable)
      : null
  const displayRows: FeasibilityRow[] = rows.map(
    ({ entry, cumulative }, index) => ({
      entry,
      cumulative: missing >= 0 && index >= missing ? null : cumulative,
      outOfReach: reach !== null && index > reach
    })
  )
  const current = 'bg-[color-mix(in_srgb,var(--accent)_5%,transparent)]!'
  return (
    <div className="min-w-0 rounded-xl border border-(--card-border) bg-(--card-bg) p-(--kit-pad)">
      <h4 className="text-base font-bold text-primary-wh40k">
        Remaining boss feasibility
      </h4>
      <p className="mt-1 text-xs leading-relaxed text-secondary-wh40k">
        {!hasDamageSignal
          ? 'Not enough recent attack history to estimate token costs.'
          : hasOfficerTargets
            ? 'Each stage uses officer targets where set and estimates for the rest.'
            : 'Estimated cost to clear each stage in the remaining rotation.'}
      </p>
      {missing >= 0 && hasDamageSignal ? (
        <p className="mt-2 text-sm text-primary-wh40k">
          Some stages have no token estimate. Running totals stop at the first
          gap.
        </p>
      ) : null}
      {reach !== null && tokensSpendable != null ? (
        <StageBudget
          key={reach + '-' + tokensSpendable}
          rows={rows}
          reachable={reach}
          spendable={tokensSpendable}
        />
      ) : null}
      {narrow ? (
        <SmallBudgetList rows={displayRows} signal={hasDamageSignal} />
      ) : hasDamageSignal ? (
        <DataTable
          rows={displayRows}
          columns={buildFeasibilityColumns(hasOfficerTargets)}
          rowKey={({ entry }) => stageKey(entry)}
          rowClassName={({ entry }) =>
            entry.isCurrentStage ? current : undefined
          }
          stickyHeader
          maxHeight="31rem"
          className="mt-3"
          tableClassName="text-left"
        />
      ) : (
        <DataTable
          rows={sequence}
          columns={LOW_CONFIDENCE_COLUMNS}
          rowKey={stageKey}
          rowClassName={(entry) => (entry.isCurrentStage ? current : undefined)}
          stickyHeader
          maxHeight="31rem"
          className="mt-3"
          tableClassName="text-left"
        />
      )}
    </div>
  )
}

export default memo(BossFeasibilityTable)
