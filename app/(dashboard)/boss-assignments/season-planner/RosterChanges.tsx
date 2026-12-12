'use client'

import { useState } from 'react'
import { fieldClass, quietClass } from './plan-controls'
import { DataTable, type DataTableColumn } from '@tacticus/ui-kit'
import { ArrowRight } from 'lucide-react'
import type { RosterStrategyPayload, StrategyPlanDelta } from './planner-types'
import { signedNumber } from './planner-format'

const measures = [
  { label: 'Damage per token', key: 'tokenEfficiency' },
  { label: 'Boss clears', key: 'bossesDefeated' },
  { label: 'Applied damage', key: 'appliedDamage' },
  { label: 'Loops', key: 'loopAdvances' }
] as const
type Measure = (typeof measures)[number]['key']
const total = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })
const number = (value: number) =>
  Number.isFinite(value) ? total.format(value) : '—'
type Change = {
  key: keyof StrategyPlanDelta
  label: string
  direction?: -1 | 0
}

const changes: Change[] = [
  { key: 'bossesDefeated', label: 'Clears' },
  { key: 'loopAdvances', label: 'Loops' },
  { key: 'tokenEfficiency', label: 'Damage per token' },
  { key: 'appliedDamage', label: 'Applied damage' },
  { key: 'tokensSpent', label: 'Tokens spent', direction: 0 },
  { key: 'wastedTokens', label: 'Wasted tokens', direction: -1 },
  { key: 'overkillDamage', label: 'Overkill', direction: -1 },
  { key: 'score', label: 'Score' }
]

/** Preserve the calculation's two decimals, including small negative changes. */
const score = new Intl.NumberFormat('en-US', {
  maximumFractionDigits: 2,
  useGrouping: false,
  signDisplay: 'exceptZero'
})

export function ChangeValue({
  value,
  direction = 1,
  showScore = false
}: {
  value: number
  direction?: number
  showScore?: boolean
}) {
  if (!Number.isFinite(value)) return <>—</>
  const impact = value * direction
  return (
    <span
      title={score.format(value)}
      className={
        'inline-block rounded-md px-1 py-0.5 font-semibold whitespace-nowrap tabular-nums ' +
        (impact > 0
          ? 'bg-(--success)/12 text-primary-wh40k'
          : impact < 0
            ? 'bg-(--danger)/12 text-primary-wh40k'
            : 'text-secondary-wh40k')
      }
    >
      {showScore ? score.format(value) : signedNumber(value)}
    </span>
  )
}

export default function RosterChanges({
  swap,
  guildLabel,
  changePair,
  labelFor
}: {
  swap: NonNullable<RosterStrategyPayload['swap']>
  guildLabel: (guild: string) => string
  changePair: () => void
  labelFor: (name: string) => string
}) {
  const { targetGuildDelta, partnerGuildDelta, combinedDelta } = swap
  const [measure, setMeasure] = useState<Measure>('tokenEfficiency')
  const extent = Math.max(
    1,
    Math.abs(targetGuildDelta[measure]),
    Math.abs(partnerGuildDelta[measure])
  )
  // The combined rate uses total damage and spend across both guilds. It
  // cannot be obtained by adding (or averaging) the two deltas.
  const deltaColumn = (
    key: string,
    header: string,
    delta: StrategyPlanDelta
  ): DataTableColumn<Change> => ({
    key,
    header,
    align: 'right',
    sortable: false,
    render: ({ key, direction }) => (
      <ChangeValue
        value={delta[key]}
        direction={direction}
        showScore={key === 'score'}
      />
    )
  })
  const columns: DataTableColumn<Change>[] = [
    {
      key: 'name',
      header: 'Change',
      rowHeader: true,
      sortable: false,
      align: 'left',
      render: (row) => row.label,
      headerClassName: 'w-[26%]'
    },
    deltaColumn('target', 'Yours', targetGuildDelta),
    deltaColumn('partner', 'Partner', partnerGuildDelta),
    {
      ...deltaColumn('combined', 'Combined', combinedDelta),
      headerClassName: 'w-[27%]',
      className: 'bg-(--accent)/5'
    }
  ]
  const moves = [
    {
      side: 'Your guild',
      delta: targetGuildDelta[measure],
      member: swap.incoming,
      before: swap.targetGuildBefore,
      after: swap.targetGuildAfter
    },
    {
      side: 'Partner',
      delta: partnerGuildDelta[measure],
      member: swap.outgoing,
      before: swap.partnerGuildBefore,
      after: swap.partnerGuildAfter
    }
  ]
  return (
    <div className="min-w-0 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-sm font-bold text-primary-wh40k">Swap forecast</h4>
        <button type="button" className={quietClass} onClick={changePair}>
          Change pair
        </button>
      </div>
      <div className="overflow-hidden rounded-lg border border-(--card-border) @min-[34rem]/strategy:grid @min-[34rem]/strategy:grid-cols-[14rem_1fr]">
        <div className="flex flex-wrap items-center gap-2 bg-(--hover-bg) px-2 pt-2 @min-[34rem]/strategy:pb-2">
          <select
            className={
              fieldClass + ' flex-1 basis-44 @min-[28rem]/strategy:max-w-52'
            }
            aria-label="Compare swap by"
            value={measure}
            onChange={(event) => {
              const selected = measures.find(
                (item) => item.key === event.target.value
              )
              if (selected) setMeasure(selected.key)
            }}
          >
            {measures.map((item) => (
              <option key={item.key} value={item.key}>
                {item.label}
              </option>
            ))}
          </select>
        </div>
        <div
          role="status"
          aria-label="Swap forecast"
          className="@min-[34rem]/strategy:contents"
        >
          <div className="flex flex-wrap items-center justify-between gap-x-3 bg-(--hover-bg) px-2.5 py-2 text-xs text-secondary-wh40k @min-[34rem]/strategy:justify-end">
            <strong className="text-sm font-bold text-primary-wh40k tabular-nums">
              {signedNumber(combinedDelta[measure])} combined
            </strong>
            <span>Center is no change</span>
          </div>
          <div className="col-span-full grid grid-cols-2 divide-x divide-(--card-border)">
            {moves.map(({ side, member, before, after, delta }) => (
              <div
                className="flex min-w-0 flex-col gap-1 p-2.5 text-xs wrap-anywhere"
                key={side}
              >
                <div className="font-medium text-secondary-wh40k">
                  {side} · {guildLabel(after.guildCode)}
                </div>
                <p className="flex items-start gap-1 text-sm font-bold text-primary-wh40k">
                  <ArrowRight
                    className="mt-0.5 size-4 shrink-0 text-(--accent)"
                    aria-hidden="true"
                  />
                  <span>
                    <span className="sr-only">Receives </span>
                    {labelFor(member.displayName)}
                  </span>
                </p>
                <div className="mt-auto flex flex-wrap items-center justify-between gap-x-2 tabular-nums">
                  <span className="text-secondary-wh40k">
                    {number(before.aggregate[measure])} →{' '}
                    {number(after.aggregate[measure])}
                  </span>
                  <ChangeValue value={delta} />
                </div>
                <div
                  className="relative mt-1 h-2 rounded-full bg-(--hover-bg)"
                  aria-hidden="true"
                >
                  {Number.isFinite(delta) && delta !== 0 && (
                    <span
                      className={
                        'absolute inset-y-0 min-w-px rounded-sm motion-safe:transition-[width] ' +
                        (delta > 0
                          ? 'left-1/2 bg-(--success)'
                          : 'right-1/2 bg-(--danger)')
                      }
                      style={{ width: (Math.abs(delta) / extent) * 50 + '%' }}
                    />
                  )}
                  <span className="absolute -inset-y-0.5 left-1/2 w-px bg-(--text-secondary)" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
      <DataTable
        aria-label="Projected changes"
        density="compact"
        columns={columns}
        rows={changes}
        rowKey={(row) => row.key}
        tableClassName="w-full text-xs! sm:text-sm! [&_tbody_th]:font-medium [&_tbody_th]:px-1 [&_td]:px-0.5 [&_th]:wrap-anywhere [&_td]:wrap-anywhere sm:[&_td]:px-2"
        rowClassName={(row) => (row.key === measure ? 'bg-(--hover-bg)' : '')}
      />
      <details className="text-xs text-secondary-wh40k">
        <summary className="min-h-11 cursor-pointer py-3 text-sm font-medium text-primary-wh40k">
          How to read these changes
        </summary>
        <p className="pb-2 leading-relaxed">
          Each value compares the forecast after the swap with the same roster
          before it. The combined damage rate uses both guilds’ total damage and
          tokens. Lower waste and overkill help the score. It gives the most
          weight to clears and loops.
        </p>
      </details>
    </div>
  )
}
