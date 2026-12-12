'use client'

import { formatNumber } from '@/app/lib/utils/number-format'
import { useId } from 'react'
import { BossPortrait } from '@/app/components/ui/BossPortrait'
import { ModalShell } from '@/app/components/ui/ModalShell'
import type { TokenPerformanceEntry } from '@/app/lib/boss-assignments/token-performance-types'
import { scoreLoss, type HeatBoss, type HeatRow } from './target-heatmap'

const sources: Record<TokenPerformanceEntry['tier'], string> = {
  officer_target: 'Officer target',
  per_boss: 'Boss history',
  rarity_set_guild: 'Guild average at this level',
  rarity_set_cluster: 'Cluster average at this level',
  rarity_set_global: 'Global average at this level',
  skipped: 'Skipped encounter',
  insufficient: 'No reliable target'
}

function heat(score: number | null) {
  if (score == null) return 'var(--hover-bg)'
  if (score === 1)
    return 'color-mix(in srgb, var(--accent) 12%, var(--dropdown-bg-solid))'
  const tint = score > 1 ? '#10b981' : '#f97351'
  const intensity = 8 + Math.round(Math.min(Math.abs(1 - score), 0.5) * 35)
  return (
    'color-mix(in srgb, ' +
    tint +
    ' ' +
    intensity +
    '%, var(--dropdown-bg-solid))'
  )
}

export type Inspection = {
  row: HeatRow
  boss: HeatBoss
  entry: TokenPerformanceEntry
}
const decimal = (value: number | null) =>
  value == null ? '—' : value.toFixed(2)

export function HeatCell({
  row,
  boss,
  loss,
  inspect
}: {
  row: HeatRow
  boss: HeatBoss
  loss: boolean
  inspect: (selection: Inspection) => void
}) {
  const entry = row.entries[boss.key]
  if (!entry || entry.tokensSpent <= 0)
    return (
      <span className="block text-center text-sm text-secondary-wh40k">
        —<span className="sr-only">No battles</span>
      </span>
    )
  const lost = scoreLoss(entry)
  const primary = loss ? lost : entry.score
  const player = row.name + (row.loop == null ? '' : ', loop ' + (row.loop + 1))
  const value = decimal(primary)
  return (
    <button
      type="button"
      onClick={() => inspect({ row, boss, entry })}
      aria-haspopup="dialog"
      className="group flex min-h-11 w-full min-w-14 flex-col items-center justify-center rounded-lg px-1 text-sm font-semibold text-primary-wh40k tabular-nums hover:inset-ring-2 focus-visible:-outline-offset-2"
      style={{ backgroundColor: heat(entry.score) }}
    >
      <span className="sr-only">
        {player +
          ', ' +
          boss.label +
          ', ' +
          (primary == null ? '' : loss ? 'token loss ' : 'score ')}
      </span>
      {primary == null ? (
        <span className="text-xs font-medium">Unscored</span>
      ) : (
        value
      )}
      {!loss && lost != null && lost >= 0.15 && (
        <span className="text-xs font-medium">
          −{decimal(lost)}
          <span className="sr-only"> token loss</span>
        </span>
      )}
      <span className="sr-only">{', ' + entry.tokensSpent + ' tokens'}</span>
    </button>
  )
}

export function TargetInspection({
  value,
  onClose
}: {
  value: Inspection
  onClose: () => void
}) {
  const titleId = useId()
  const { row, boss, entry } = value
  const score = entry.score
  const lost = scoreLoss(entry)
  const metrics = [
    ['Damage', formatNumber(entry.actualDamage)],
    [
      'Expected damage',
      entry.expectedDamage == null
        ? '—'
        : formatNumber(Math.round(entry.expectedDamage))
    ],
    ['Tokens used', formatNumber(entry.tokensSpent)],
    ['Token loss', decimal(lost)]
  ]
  return (
    <ModalShell onClose={onClose} titleId={titleId} size="sm">
      <header className="flex min-w-0 items-center gap-3">
        {boss.portrait && (
          <span aria-hidden>
            <BossPortrait
              bossName={boss.portrait}
              size="small"
              variant="thumbnail"
            />
          </span>
        )}
        <div className="min-w-0">
          <h2 id={titleId} className="text-lg font-bold wrap-anywhere">
            {row.name}
          </h2>
          <p className="text-sm text-secondary-wh40k wrap-anywhere">
            {boss.label}
            {row.loop != null ? ' · Loop ' + (row.loop + 1) : ''}
          </p>
        </div>
      </header>
      <div
        className="flex flex-wrap items-baseline justify-between gap-2 rounded-lg px-3 py-2.5"
        style={{ backgroundColor: heat(score) }}
      >
        <strong className="text-2xl tabular-nums">
          {score == null ? 'Unscored' : decimal(score)}
        </strong>
        {score != null && (
          <span className="text-sm font-semibold">
            {score === 1
              ? 'On target'
              : (Math.abs(1 - score) * 100).toFixed(1) +
                '% ' +
                (score > 1 ? 'above' : 'below') +
                ' target'}
          </span>
        )}
      </div>
      <dl className="grid grid-cols-2 gap-3 tabular-nums">
        {metrics.map(([label, number]) => (
          <div key={label}>
            <dt className="text-xs text-secondary-wh40k">{label}</dt>
            <dd className="text-base font-semibold wrap-anywhere">{number}</dd>
          </div>
        ))}
      </dl>
      <div className="space-y-1 border-t border-(--card-border) pt-3 text-sm text-secondary-wh40k">
        <p className="font-semibold text-primary-wh40k">
          {sources[entry.tier]}
          {entry.expectedTokens != null
            ? ' · ' + decimal(entry.expectedTokens) + ' tokens'
            : ''}
        </p>
        {score == null ? (
          <p>
            Damage and tokens still count. This encounter adds no score or loss.
          </p>
        ) : (
          <p>
            Score divides damage by expected damage. Loss estimates the
            shortfall in tokens at the target rate.{' '}
          </p>
        )}
      </div>
    </ModalShell>
  )
}
