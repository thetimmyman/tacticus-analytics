'use client'
import { useId } from 'react'
import { ModalShell } from '@/app/components/ui/ModalShell'
import { ConfirmDialog } from '@/app/components/ui/ConfirmDialog'
import { BossPortrait } from '@/app/components/ui/BossPortrait'
import {
  encounterLabel,
  levelLabel,
  targetRowKey,
  deriveSeedState,
  type MergedRow,
  type RecentTarget
} from '../model'
import type { useTargetMutations } from '../useTargetMutations'

export type TargetConfirmation =
  { type: 'reset'; row: MergedRow } | { type: 'seed' }
type Actions = ReturnType<typeof useTargetMutations>

export function EncounterHeading({
  row,
  season,
  id,
  title
}: {
  row: MergedRow
  season: string
  id: string
  title: string
}) {
  return (
    <header className="flex min-w-0 items-center gap-3">
      <span aria-hidden className="shrink-0">
        <BossPortrait bossName={row.boss_type} size="small" lazy={false} />
      </span>
      <div className="min-w-0">
        <p className="text-xs text-secondary-wh40k">
          Season {season} · {levelLabel(row.rarity, row.set)} ·{' '}
          {encounterLabel(row.encounter_id)}
        </p>
        <h2 id={id} className="text-base font-bold wrap-anywhere">
          {title} · {row.display_name}
        </h2>
      </div>
    </header>
  )
}

export const submitClass =
  'min-h-11 rounded-lg bg-linear-to-r/srgb from-(--cta-from) to-(--cta-to) px-4 text-sm font-semibold text-on-cta-wh40k hover:filter-none disabled:opacity-60'
export const cancelClass =
  'min-h-11 rounded-lg border border-(--card-border) px-4 text-sm font-medium hover:bg-(--hover-bg) disabled:opacity-60'

export function TokenEditor({
  row,
  season,
  actions,
  actual,
  planSkipped
}: {
  row: MergedRow
  season: string
  actions: Actions
  actual?: RecentTarget
  planSkipped: boolean
}) {
  const title = useId()
  const field = useId()
  const error = useId()
  const state = deriveSeedState(row.target)
  const busy = actions.busy
  return (
    <ModalShell
      size="sm"
      titleId={title}
      showCloseButton={false}
      onClose={busy ? undefined : actions.cancelEdit}
      closeOnBackdropClick={false}
    >
      <EncounterHeading
        id={title}
        row={row}
        season={season}
        title="Token target"
      />
      <form
        method="post"
        noValidate
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault()
          actions.saveEdit(row)
        }}
      >
        <div>
          <label htmlFor={field} className="block text-sm font-semibold">
            Guild tokens to defeat this{' '}
            {row.encounter_id === 0 ? 'boss' : 'prime'}
          </label>
          <input
            type="number"
            id={field}
            className="input-wh40k mt-1 min-h-11 w-full rounded-lg border border-(--card-border) bg-(--bg-primary) px-3 text-base font-semibold text-primary-wh40k tabular-nums"
            inputMode="decimal"
            step="any"
            value={actions.editValue}
            onChange={(e) => actions.setEditValue(e.target.value)}
            disabled={busy}
            aria-invalid={actions.invalid}
            aria-describedby={actions.saveError ? error : undefined}
          />
        </div>
        {actual && (
          <div className="rounded-lg bg-(--hover-bg) p-2.5 text-sm">
            <span className="font-semibold">
              Recent average · {actual.tokensToKill.toFixed(1)} tokens
            </span>
            <p className="text-xs text-secondary-wh40k">
              Season {actual.season} · {actual.sampleCount}{' '}
              {actual.sampleCount === 1 ? 'attack' : 'attacks'}
            </p>
          </div>
        )}
        <div className="space-y-1 text-sm text-secondary-wh40k">
          <p>
            Saving sets a manual target for season {season}.{' '}
            {state.isSkipped ? 'This clears the target skip.' : null}
          </p>
          {planSkipped && (
            <p className="font-semibold text-primary-wh40k">
              This prime stays skipped in the season plan until its rule is
              changed.
            </p>
          )}
          {row.target?.season_number === '' && (
            <p>The shared fallback stays unchanged.</p>
          )}
        </div>
        {actions.saveError && (
          <p
            id={error}
            role="alert"
            className="text-sm font-semibold wrap-anywhere"
          >
            {actions.invalid ? '' : 'Save failed. '}
            {actions.saveError}
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          <button
            className={cancelClass}
            type="button"
            onClick={actions.cancelEdit}
            disabled={busy}
          >
            Cancel
          </button>
          <button className={submitClass} type="submit" disabled={busy}>
            {busy ? 'Saving…' : 'Save'}
          </button>
        </div>
      </form>
    </ModalShell>
  )
}

export function TargetDialogs({
  confirmation,
  close,
  rows,
  season,
  actions,
  actuals,
  planSkips
}: {
  confirmation: TargetConfirmation | null
  close: () => void
  rows: MergedRow[]
  season: string
  actions: Actions
  actuals: Record<string, RecentTarget>
  planSkips: ReadonlySet<string>
}) {
  const edited = actions.editingKey
    ? rows.find((r) => targetRowKey(r) === actions.editingKey)
    : null
  if (edited)
    return (
      <TokenEditor
        row={edited}
        season={season}
        actions={actions}
        actual={actuals[targetRowKey(edited)]}
        planSkipped={planSkips.has(targetRowKey(edited))}
      />
    )
  if (!confirmation) return null
  const row = confirmation.type === 'reset' ? confirmation.row : null
  return (
    <ConfirmDialog
      open
      tone="warning"
      busy={actions.busy}
      busyLabel={row ? 'Resetting…' : 'Refreshing…'}
      title={
        row
          ? 'Reset target for ' + row.display_name + '?'
          : 'Refresh season ' + season + ' estimates?'
      }
      description={
        row ? (
          <>
            {levelLabel(row.rarity, row.set)} ·{' '}
            {encounterLabel(row.encounter_id)}.{' '}
            {row.target?.season_number === ''
              ? 'Removing this shared target also affects other seasons that use it.'
              : 'Removing this manual target for season ' +
                season +
                ' restores any available fallback.'}{' '}
            {row.target?.notes ? 'Its target note will also be removed.' : ''}
          </>
        ) : (
          <>
            Replace historical estimates for season {season} using recent
            rotations. Prime estimates use averages for the tier. Manual targets
            stay unchanged.
          </>
        )
      }
      onCancel={() => {
        actions.clearFeedback()
        close()
      }}
      onConfirm={() =>
        row ? actions.resetTarget(row, close) : actions.seedFromHistory(close)
      }
      confirmLabel={row ? 'Reset target' : 'Refresh estimates'}
    >
      {actions.saveError && (
        <p className="text-sm font-semibold" role="alert">
          {actions.saveError}
        </p>
      )}
    </ConfirmDialog>
  )
}
