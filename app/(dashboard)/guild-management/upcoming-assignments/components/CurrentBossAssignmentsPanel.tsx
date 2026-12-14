'use client'
import { ClientDate } from '@tacticus/ui-kit'
import { getBossDisplayName } from '@/app/lib/utils/bossNames'
import { formatNumber } from '@/app/lib/utils/number-format'
import { BossPortrait } from '@/app/components/ui/BossPortrait'
import { assignmentStatus, type Stage } from './assignment-stage'
import type { StageEncounterProjectionEntry } from '../types'
import { resolveSlotBossNameForStage } from './queue-helpers'

export type CurrentBossAssignmentRow = {
  playerId: string
  displayName: string
  unknownMember?: boolean
  tokensAvailable: number | null
  timeToNextToken: string | null
  target: string
  targetId: string
  targetRemainingHp: number | null
  planned: number
  used: number
  remaining: number
  avgDamage: number | null
  actualDamage: number
  estHpRemaining: number | null
  unplanned: boolean
  /** Original target when the cascade moved a mostly-overkill token to a later stage. */
  cascadedFromTarget?: string
}

export interface LiveStage {
  stageCode: string
  loopIndex: number
  remainingHp: number | null
  maxHp: number | null
  rows: CurrentBossAssignmentRow[]
  snapshotAt: string | null
  bossName?: string | null
  advanced?: boolean
}

function Health({
  remaining,
  max,
  estimated
}: {
  remaining: number | null
  max: number | null
  estimated: boolean
}) {
  const percent =
    typeof remaining === 'number' && typeof max === 'number' && max > 0
      ? Math.max(0, Math.min(100, (100 * remaining) / max))
      : null
  return (
    <div className="mt-1">
      <div className="flex flex-wrap justify-between gap-x-1 text-xs font-medium text-secondary-wh40k tabular-nums">
        <span>
          {estimated ? 'Projected HP' : 'HP'}{' '}
          {remaining == null ? 'unavailable' : formatNumber(remaining)}
          {max !== null && max > 0 && remaining != null
            ? ' / ' + formatNumber(max)
            : ''}
        </span>
        {percent != null && (
          <span>
            {percent > 0 && percent < 1 ? '<1' : Math.round(percent)}%
          </span>
        )}
      </div>
      {percent !== null && (
        <div
          aria-hidden
          className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-(--card-border)"
        >
          <div
            className="h-full rounded-full bg-accent-wh40k"
            style={{ width: percent + '%' }}
          />
        </div>
      )}
    </div>
  )
}
function Forecast({ entry }: { entry: StageEncounterProjectionEntry }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 border-t border-(--card-border) py-2">
      <span className="wrap-anywhere">
        {getBossDisplayName(entry.bossName)}
      </span>
      <span className="text-right text-secondary-wh40k tabular-nums">
        {entry.tokensPlanned} {entry.tokensPlanned === 1 ? 'turn' : 'turns'} ·{' '}
        {formatNumber(entry.projectedRemainingHp)} HP left
      </span>
    </div>
  )
}

export function CurrentBossAssignmentsPanel({
  stage,
  rows,
  attacksMissing,
  loading,
  stale,
  status,
  filter
}: {
  stage: Stage
  rows: CurrentBossAssignmentRow[]
  attacksMissing: boolean
  loading: boolean
  stale: boolean
  status: string
  filter: (v: string) => void
}) {
  const { current, assignments, estimate } = stage
  const projected = assignments?.projections
  const planned = rows.reduce((n, r) => n + r.planned, 0)
  const remaining = rows.reduce(
    (n, r) => n + (r.targetRemainingHp === 0 ? 0 : r.remaining),
    0
  )
  const used = rows.reduce((n, r) => n + r.used, 0)
  const extra = rows.reduce((n, r) => n + Math.max(0, r.used - r.planned), 0)
  const damaged = rows.reduce((n, r) => n + r.actualDamage, 0)
  const ready = new Set(
    rows
      .filter((row) => assignmentStatus(row, true, attacksMissing) === 'ready')
      .map((r) => r.playerId)
  ).size
  const unknown = rows.some(
    (row) => assignmentStatus(row, true, attacksMissing) === 'pending'
  )
  const need = assignments?.coverage.required ?? estimate?.estimatedTokensNeeded
  const metrics = current
    ? [
        ['Turns left', attacksMissing ? '—' : remaining],
        [
          'Ready',
          attacksMissing || (!ready && unknown)
            ? '—'
            : unknown
              ? ready + '+'
              : ready
        ],
        [
          'Used / plan',
          attacksMissing ? '— / ' + planned : used + ' / ' + planned
        ],
        [
          'Damage',
          attacksMissing ? '—' : formatNumber(damaged, { style: 'compact' })
        ]
      ]
    : [
        ['Planned', assignments ? planned : '—'],
        ['Needed', need ?? '—'],
        [
          'Players',
          assignments ? new Set(rows.map((r) => r.playerId)).size : '—'
        ],
        ['Difficulty', estimate?.difficulty || '—']
      ]
  const stamp = current
    ? stale
      ? 'Last known'
      : current.advanced
        ? 'Expected'
        : 'Live'
    : 'Projection'
  return (
    <section className="overflow-hidden rounded-xl border border-(--card-border) bg-(--card-bg) text-sm text-primary-wh40k">
      <div className="grid items-center gap-(--kit-pad) bg-linear-to-r from-[color-mix(in_srgb,var(--accent)_10%,transparent)] to-transparent p-(--kit-pad) md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 items-center gap-3">
          {stage.name && (
            <div className="shrink-0 rounded-full border-2 border-(--card-border) bg-(--bg-primary) p-0.5 shadow-sm">
              <BossPortrait
                bossName={stage.name}
                variant="icon"
                size="medium"
                className="rounded-full!"
                priority
                lazy={false}
              />
            </div>
          )}
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-1.5 text-xs text-secondary-wh40k tabular-nums">
              <span className="inline-flex items-center gap-1.5 font-semibold text-primary-wh40k">
                <span
                  aria-hidden
                  className={
                    'size-2 rounded-full ' +
                    (stamp === 'Live' ? 'bg-(--success)' : 'bg-accent-wh40k')
                  }
                />
                {stamp}
              </span>
              <span>
                {stage.stageCode} · Loop {stage.loopIndex}
              </span>
              {current?.snapshotAt && (
                <span>
                  · <ClientDate date={current.snapshotAt} format="smart" />
                </span>
              )}
            </div>
            <h2 className="text-lg leading-tight font-bold wrap-anywhere sm:text-xl">
              {stage.name ? getBossDisplayName(stage.name) : 'Current boss'}
            </h2>
            <Health
              remaining={
                current
                  ? current.remainingHp
                  : (projected?.main.projectedRemainingHp ?? null)
              }
              max={
                current ? current.maxHp : (projected?.main.startingHp ?? null)
              }
              estimated={!current || !!current.advanced}
            />
          </div>
        </div>
        <div className="grid grid-cols-4 items-center gap-1 text-center">
          {metrics.map(([label, value], i) => {
            const field = i === 0 ? 'left' : i === 1 ? 'ready' : null
            const enabled =
              field && current && !loading && !attacksMissing && value !== '—'
            const contents = (
              <>
                <span className="block font-mono text-micro font-semibold uppercase tracking-[0.08em] text-secondary-wh40k">
                  {label}
                </span>
                <span className="mt-0.5 block font-mono text-base font-bold wrap-anywhere capitalize tabular-nums text-primary-wh40k sm:text-lg">
                  {loading ? '—' : value}
                </span>
              </>
            )
            return enabled && field ? (
              <button
                key={label}
                type="button"
                aria-pressed={status === field}
                onClick={() => filter(status === field ? 'all' : field)}
                className="no-transition min-h-12 min-w-0 rounded-lg border border-(--card-border) bg-(--surface-well) px-1 py-1.5 font-medium hover:bg-(--hover-bg) aria-pressed:border-[color-mix(in_srgb,var(--accent)_45%,var(--card-border))] aria-pressed:bg-(--card-bg) aria-pressed:shadow-[inset_0_-2px_0_var(--accent)]"
              >
                {contents}
              </button>
            ) : (
              <div key={label} className="min-w-0">
                {contents}
              </div>
            )
          })}
        </div>
      </div>
      {current && extra > 0 && !attacksMissing && !loading && (
        <button
          type="button"
          aria-pressed={status === 'unplanned'}
          className="no-transition flex min-h-11 w-full items-center justify-between gap-1 border-t border-(--card-border) px-(--kit-pad) py-1 text-left text-xs text-primary-wh40k hover:bg-(--hover-bg) aria-pressed:bg-(--hover-bg)"
          onClick={() => filter(status === 'unplanned' ? 'all' : 'unplanned')}
        >
          <span>
            {extra} unplanned {extra === 1 ? 'turn' : 'turns'} included in
            damage
          </span>
          <span className="font-semibold underline underline-offset-4">
            {status === 'unplanned' ? 'Show all' : 'Review'}
          </span>
        </button>
      )}
      {estimate &&
        assignments?.targetCaps?.map((cap) => (
          <p
            key={cap.bossId}
            className="border-l-2 border-(--warning) bg-(--hover-bg) px-(--kit-pad) py-2 text-sm"
          >
            <strong>
              {getBossDisplayName(
                resolveSlotBossNameForStage(estimate, cap.bossId) ??
                  estimate.mainBoss
              )}{' '}
              · {cap.shortfallTokens}{' '}
              {cap.shortfallTokens === 1 ? 'token' : 'tokens'} short
            </strong>
            <span className="text-secondary-wh40k">
              {' '}
              · Limit {cap.capTokens}, estimated need {cap.modelTokensNeeded}
            </span>
          </p>
        ))}
      {projected && !current && (
        <details className="border-t border-(--card-border) px-(--kit-pad)">
          <summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold">
            Projected turns by target
          </summary>
          <Forecast entry={projected.main} />
          {projected.prime1 && <Forecast entry={projected.prime1} />}
          {projected.prime2 && <Forecast entry={projected.prime2} />}
        </details>
      )}
    </section>
  )
}
