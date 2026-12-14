import { VALUE_MARGIN } from '@/app/lib/briefing/derive-next-move'
import { useId } from 'react'
import type { BossTargetRef, MoveEconomy } from '@/app/lib/briefing/types'

const damage = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })

function Average({
  name,
  when,
  value,
  maximum,
  emphasize
}: {
  name: string
  when: string
  value: number
  maximum: number
  emphasize: boolean
}) {
  return (
    <div className="grid min-w-0 grid-rows-subgrid row-span-3">
      <dt className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 text-xs wrap-anywhere">
        <span className="font-semibold text-primary-wh40k">{name}</span>
        <span className="text-secondary-wh40k">{when}</span>
      </dt>
      <dd className="row-span-2 grid grid-rows-subgrid">
        <span className="wrap-anywhere font-mono text-base font-bold tracking-tight tabular-nums text-primary-wh40k sm:text-lg">
          {value > 0 && value < 1 ? '<1' : damage.format(value)}
        </span>
        <span
          aria-hidden
          className="block h-1.5 w-full overflow-hidden rounded-full bg-[color-mix(in_srgb,var(--card-border)_55%,transparent)]"
        >
          <span
            className={
              'block h-full rounded-full ' +
              (emphasize ? 'bg-(--primary)' : 'bg-(--text-secondary)')
            }
            style={{ width: (maximum > 0 ? (value / maximum) * 100 : 0) + '%' }}
          />
        </span>
      </dd>
    </div>
  )
}

export function hasMoveComparison(
  target: BossTargetRef | undefined,
  economy: MoveEconomy | undefined
): economy is MoveEconomy & {
  currentValue: number
  comparison: NonNullable<MoveEconomy['comparison']>
} {
  if (!target || target.encounterId !== 0 || !economy?.comparison) return false
  const { currentValue, comparison } = economy
  return (
    currentValue != null &&
    Number.isFinite(currentValue) &&
    currentValue >= 0 &&
    Number.isFinite(comparison.value) &&
    comparison.value >= 0
  )
}

/** Compare measured averages on one zero-based scale. Only the arrival time is projected. */
export function MoveComparison({
  target,
  economy
}: {
  target: BossTargetRef
  economy: MoveEconomy
}) {
  const heading = useId()
  if (!hasMoveComparison(target, economy)) return null
  const { comparison, currentValue, waitFor } = economy
  const maximum = Math.max(comparison.value, currentValue)
  return (
    <div
      role="group"
      aria-labelledby={heading}
      className="space-y-1.5 border-t border-(--card-border) bg-(--surface-well) px-(--kit-pad) py-2.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <h4
          id={heading}
          className="font-mono text-micro font-semibold uppercase tracking-[0.08em] text-secondary-wh40k"
        >
          Your average damage per token
        </h4>
        {waitFor && (
          <span className="wrap-anywhere font-mono text-xs font-semibold tabular-nums text-primary-wh40k">
            {'+' +
              Math.round(waitFor.upliftPct) +
              '% on ' +
              waitFor.displayName}
          </span>
        )}
      </div>
      <dl className="grid grid-cols-2 grid-rows-[auto_auto_auto] gap-x-4 gap-y-1">
        <Average
          name={target.displayName}
          when={'Now · ' + target.levelCode}
          value={currentValue}
          maximum={maximum}
          emphasize={!waitFor}
        />
        <Average
          name={comparison.displayName}
          when={'In ' + comparison.etaLabel + ' · ' + comparison.levelCode}
          value={comparison.value}
          maximum={maximum}
          emphasize={!!waitFor}
        />
      </dl>
    </div>
  )
}

export function ArrivalBasis({
  comparison
}: {
  comparison: NonNullable<MoveEconomy['comparison']>
}) {
  const estimate =
    comparison.etaSource === 'history'
      ? 'Based on previous runs'
      : 'Based on estimated pace'
  const deadline =
    comparison.afterCap == null
      ? ' The token cap time is unavailable.'
      : comparison.afterCap
        ? ', after your token cap.'
        : ', by the time you reach your token cap.'
  return (
    <>
      <p className="text-sm text-secondary-wh40k">
        {estimate +
          ', your guild could reach ' +
          comparison.displayName +
          ' in ' +
          comparison.etaLabel +
          (comparison.afterCap == null ? '.' : '') +
          deadline}
      </p>
      <p className="text-sm text-secondary-wh40k">
        {'Save a token only if a boss is due by the cap, your average damage there is more than ' +
          Math.round(VALUE_MARGIN * 100) +
          '% higher and you would have no other token to spend on it.'}
      </p>
    </>
  )
}
