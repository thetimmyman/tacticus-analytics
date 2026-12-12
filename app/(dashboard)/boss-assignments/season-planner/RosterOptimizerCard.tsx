'use client'
import { ArrowRightLeft, ChevronRight } from 'lucide-react'
import { formatNumber } from '@tacticus/app-core/formatters'
import { DataTable, type DataTableColumn } from '@tacticus/ui-kit'
import { useMediaQuery } from '@/app/lib/hooks/useMediaQuery'
import type {
  RosterStrategyOptimizerCandidate as Candidate,
  RosterStrategyMember
} from './planner-types'
import { ChangeValue } from './RosterChanges'
import { quietClass } from './plan-controls'

interface Props {
  optimizer: Candidate[]
  guildLabel: (code: string) => string
  labelFor: (name: string) => string
  onReview: (row: Candidate) => void
  available: RosterStrategyMember[]
}
export default function RosterOptimizerCard({
  optimizer,
  guildLabel,
  labelFor,
  onReview,
  available
}: Props) {
  const narrow = useMediaQuery('(max-width: 767px)')
  const review = (row: Candidate) => {
    if (
      !available.some(
        (m) =>
          m.playerId === row.candidatePlayerId &&
          m.guildCode === row.candidateGuildCode
      ) ||
      !available.some((m) => m.playerId === row.replacedPlayerId)
    )
      return <span className="text-xs text-secondary-wh40k">Unavailable</span>
    return (
      <button
        type="button"
        className={quietClass}
        onClick={() => onReview(row)}
        aria-label={
          'Review ' +
          labelFor(row.candidateDisplayName) +
          ' for ' +
          labelFor(row.replacedDisplayName)
        }
      >
        Review
        <ChevronRight size={15} aria-hidden="true" />
      </button>
    )
  }
  const identity = (row: Candidate) => (
    <span className="block text-sm font-bold text-primary-wh40k wrap-anywhere">
      {labelFor(row.candidateDisplayName)}
      <span className="block text-xs font-medium text-secondary-wh40k">
        {guildLabel(row.candidateGuildCode)}
      </span>
    </span>
  )
  const columns: DataTableColumn<Candidate>[] = [
    {
      key: 'candidate',
      header: 'Candidate',
      sortable: false,
      rowHeader: true,
      render: identity
    },
    {
      key: 'out',
      header: 'Swap out',
      sortable: false,
      className: 'wrap-anywhere',
      render: (r) => labelFor(r.replacedDisplayName)
    },
    {
      key: 'clears',
      header: 'Clears',
      align: 'right',
      sortable: false,
      render: (r) => <ChangeValue value={r.delta.bossesDefeated} />
    },
    {
      key: 'rate',
      header: 'Damage/token',
      align: 'right',
      sortable: false,
      render: (r) => <ChangeValue value={r.delta.tokenEfficiency} />
    },
    {
      key: 'fit',
      header: 'Fit damage',
      align: 'right',
      sortable: false,
      render: (r) => formatNumber(r.fitDamage)
    },
    {
      key: 'samples',
      header: 'Samples',
      align: 'right',
      sortable: false,
      render: (r) => formatNumber(r.sampleCount)
    },
    {
      key: 'review',
      header: 'Swap',
      align: 'right',
      sortable: false,
      render: review
    }
  ]
  return (
    <section className="space-y-2 border-t border-(--card-border) pt-3">
      <h4 className="text-sm font-bold text-primary-wh40k">Roster optimizer</h4>
      {optimizer.length ? (
        <>
          <p className="text-xs leading-relaxed text-secondary-wh40k">
            Ranked by the projected benefit to your guild. Review a pair to
            check the effect on both guilds.
          </p>
          {narrow ? (
            <ol className="divide-y divide-(--card-border)">
              {optimizer.map((row) => (
                <li
                  key={row.candidatePlayerId + '-' + row.replacedPlayerId}
                  className="space-y-2 py-3"
                >
                  <div className="grid grid-cols-[1fr_auto_1fr] items-start gap-2">
                    {identity(row)}
                    <ArrowRightLeft
                      size={16}
                      className="mt-1 text-secondary-wh40k"
                      aria-hidden="true"
                    />
                    <div className="text-sm font-semibold text-primary-wh40k wrap-anywhere">
                      {labelFor(row.replacedDisplayName)}
                      <span className="block text-xs font-normal text-secondary-wh40k">
                        Swap out
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <dl className="flex gap-2 text-xs text-secondary-wh40k">
                      <div>
                        <dt>Clears</dt>
                        <dd>
                          <ChangeValue value={row.delta.bossesDefeated} />
                        </dd>
                      </div>
                      <div>
                        <dt>Damage/token</dt>
                        <dd>
                          <ChangeValue value={row.delta.tokenEfficiency} />
                        </dd>
                      </div>
                    </dl>
                    {review(row)}
                  </div>
                  <p className="text-xs text-secondary-wh40k tabular-nums">
                    {formatNumber(row.fitDamage)} fit damage ·{' '}
                    {formatNumber(row.sampleCount)} samples
                  </p>
                </li>
              ))}
            </ol>
          ) : (
            <DataTable
              columns={columns}
              rows={optimizer}
              rowKey={(row) =>
                row.candidatePlayerId + '-' + row.replacedPlayerId
              }
              density="compact"
              aria-label="Suggested swaps"
              stickyFirstColumn={false}
            />
          )}
          <details className="text-xs text-secondary-wh40k">
            <summary className="min-h-11 cursor-pointer py-3 text-sm font-medium text-primary-wh40k">
              How is fit damage estimated?
            </summary>
            <p className="pb-2 leading-relaxed">
              Fit damage adds up the candidate’s estimates for available
              encounters in the next ten stages of each projected season.
              Samples count the recent results behind those estimates.
            </p>
          </details>
        </>
      ) : (
        <p className="text-sm text-secondary-wh40k">
          No positive roster swaps were found for the selected window.
        </p>
      )}
    </section>
  )
}
