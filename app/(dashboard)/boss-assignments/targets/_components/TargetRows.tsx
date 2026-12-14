'use client'
import { RotateCcw, Pencil, Settings2 } from 'lucide-react'
import { useHasMounted } from '@/app/lib/hooks/useHasMounted'
import { BossPortrait } from '@/app/components/ui/BossPortrait'
import {
  DataTable,
  type DataTableColumn,
  type SortDirection
} from '@tacticus/ui-kit'
import type { EncounterOpsSlice } from '@/app/lib/boss-ops/encounter-ops-merge'
import {
  deriveSeedState,
  encounterLabel,
  levelLabel,
  targetRowKey,
  targetStatus,
  type MergedRow,
  type RecentTarget,
  type TargetSortKey
} from '../model'
import { TargetNotes } from './TargetNotes'

export interface TargetContext {
  canEdit: boolean
  canManageHerald: boolean
  season: string
  busy: boolean
  actuals: Record<string, RecentTarget>
  planSkips: ReadonlySet<string>
  ops?: EncounterOpsSlice
  edit: (row: MergedRow) => void
  onReset: (row: MergedRow) => void
  onSkip: (row: MergedRow) => void
  onOps: (row: MergedRow) => void
  saveNotes: (row: MergedRow, notes: string) => Promise<void>
}
type LineProps = { row: MergedRow; context: TargetContext }

function Source({ row, context }: { row: MergedRow; context: TargetContext }) {
  const seed = deriveSeedState(row.target)
  const planSkip = context.planSkips.has(targetRowKey(row))
  const seeded = row.target?.source === 'historical_seed'
  if (seed.isSkipped || planSkip) {
    return (
      <span className="font-semibold">
        {seed.isSkipped
          ? planSkip
            ? 'Skipped in both'
            : 'Skipped'
          : 'Skipped in plan'}
      </span>
    )
  }
  if (!row.target) return <span>Unset</span>
  if (seed.isNoneAvailable) return <span>None available</span>
  if (seed.isTierFallback)
    return (
      <span title={row.target.seeded_from_seasons ?? undefined}>
        Fallback: {seed.tierFallbackLabel}
      </span>
    )
  return (
    <span
      title={
        seeded && row.target.seeded_from_seasons
          ? 'Seeded from ' + row.target.seeded_from_seasons
          : undefined
      }
    >
      {seeded ? 'Seeded' : 'Manual'}
    </span>
  )
}
function Actual({ row, context }: LineProps) {
  const recent = context.actuals[targetRowKey(row)]
  if (!recent) return null
  const label =
    'Recent guild actual: ' +
    recent.tokensToKill.toFixed(1) +
    ' tokens to kill (S' +
    recent.season +
    ', ' +
    recent.sampleCount +
    ' attacks)'
  return (
    <span className="text-xs text-secondary-wh40k tabular-nums" title={label}>
      actual ≈ {recent.tokensToKill.toFixed(1)}
    </span>
  )
}

function Amount({
  row,
  context,
  narrow = false
}: LineProps & { narrow?: boolean }) {
  const value =
    targetStatus(row, context.planSkips) === 'set' && row.target
      ? String(row.target.target_tokens)
      : '—'
  if (!narrow || !context.canEdit)
    return (
      <strong className="text-base text-primary-wh40k tabular-nums">
        {value}
      </strong>
    )
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      aria-label={'Edit target tokens for ' + row.display_name + ', ' + value}
      data-testid="targets-mutation-control"
      disabled={context.busy}
      onClick={() => context.edit(row)}
      className="inline-flex min-h-11 max-w-[48%] min-w-16 shrink-0 items-center wrap-anywhere justify-center gap-1 rounded-lg border border-(--card-border) bg-(--bg-primary) px-2 text-sm font-semibold text-primary-wh40k tabular-nums hover:bg-(--hover-bg)"
    >
      {value}
      <Pencil className="size-3" aria-hidden />
    </button>
  )
}
function Updated({ row }: { row: MergedRow }) {
  const ready = useHasMounted()
  const stamp = row.target?.updated_at
  if (!stamp || !Number.isFinite(Date.parse(stamp))) return null
  return (
    <time className="text-xs tabular-nums" dateTime={stamp}>
      {ready ? new Date(stamp).toLocaleDateString() : null}
    </time>
  )
}
function Notes({ row, context }: LineProps) {
  return (
    <TargetNotes
      row={row}
      season={context.season}
      canEdit={context.canEdit}
      disabled={context.busy}
      onSave={context.saveNotes}
    />
  )
}
const actionClass =
  'inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg px-1.5 text-xs font-semibold hover:bg-(--hover-bg) disabled:opacity-60'
function Controls({
  row,
  context,
  narrow = false
}: LineProps & { narrow?: boolean }) {
  const { canEdit, canManageHerald, ops, busy } = context
  const config = ops?.byKey[targetRowKey(row)]
  const skipped = deriveSeedState(row.target).isSkipped
  const name = row.display_name
  return (
    <>
      {!narrow && canEdit && (
        <button
          type="button"
          className={actionClass}
          aria-label={'Edit target for ' + name}
          disabled={busy}
          data-testid="targets-mutation-control"
          onClick={() => context.edit(row)}
          aria-haspopup="dialog"
        >
          Edit
        </button>
      )}
      {canEdit && row.target?.source === 'officer_manual' && (
        <button
          type="button"
          aria-label={
            (narrow ? 'Reset target for ' : 'Reset manual target for ') + name
          }
          title="Reset manual target"
          data-testid="targets-mutation-control"
          className={actionClass}
          disabled={busy}
          onClick={() => context.onReset(row)}
          aria-haspopup="dialog"
        >
          <RotateCcw aria-hidden className="size-4" />
        </button>
      )}
      {canEdit && row.encounter_id !== 0 && (
        <label className={actionClass + ' cursor-pointer gap-1'}>
          <input
            type="checkbox"
            checked={skipped}
            aria-label={
              (narrow ? 'Skip target for ' : 'Skip prime target for ') + name
            }
            disabled={busy}
            data-testid="targets-mutation-control"
            onChange={() => context.onSkip(row)}
            className="size-4 accent-(--accent)"
          />
          Skip
        </label>
      )}
      {canManageHerald && (
        <button
          type="button"
          className={actionClass}
          disabled={busy || !config}
          onClick={() => context.onOps(row)}
          data-testid="targets-mutation-control"
          aria-haspopup="dialog"
          aria-label={'Open ops settings for ' + name}
          title={
            config
              ? 'Ping roles, notes and prime rules'
              : 'No settings available for this encounter'
          }
        >
          <Settings2 className="size-4" aria-hidden />
        </button>
      )}
    </>
  )
}
export function TargetEncounter({ row, context }: LineProps) {
  return (
    <div className="px-(--kit-pad) py-2">
      <div className="flex min-w-0 items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="text-sm font-semibold wrap-anywhere">
            {row.display_name}
          </div>
          <div className="text-xs text-secondary-wh40k">
            {encounterLabel(row.encounter_id)} ·{' '}
            <Source row={row} context={context} />
            {row.target?.season_number === '' ? ' · Shared' : ''}
          </div>
        </div>
        <Amount row={row} context={context} narrow />
      </div>
      <div className="mt-1 flex min-w-0 flex-wrap items-center gap-x-2 text-primary-wh40k [&>p]:order-first [&>p]:mb-1 [&>p]:basis-full">
        <div className="flex w-full flex-wrap items-center gap-2 text-xs text-secondary-wh40k @min-[37rem]/targets:mr-auto @min-[37rem]/targets:w-auto">
          <Actual row={row} context={context} />
          {row.target?.updated_at && (
            <span>
              Updated <Updated row={row} />
            </span>
          )}
        </div>
        <Notes row={row} context={context} />
        <Controls row={row} context={context} narrow />
      </div>
    </div>
  )
}
type Sort = { key: TargetSortKey; direction: SortDirection }
export function TargetsTable({
  rows,
  context,
  sort,
  onSort
}: {
  rows: MergedRow[]
  context: TargetContext
  sort: Sort
  onSort: (key: TargetSortKey) => void
}) {
  const columns: DataTableColumn<MergedRow, TargetSortKey | 'actions'>[] = [
    {
      key: 'boss',
      header: 'Boss',
      className: 'w-[23%]',
      render: (r) => (
        <div className="flex min-w-0 items-center gap-2">
          <span className="shrink-0" aria-hidden>
            <BossPortrait
              bossName={r.boss_type}
              size="small"
              variant="thumbnail"
            />
          </span>
          <div className="min-w-0 text-left text-sm text-primary-wh40k wrap-anywhere">
            <strong>{r.display_name}</strong>
            {r.encounter_id !== 0 && (
              <span className="block text-xs text-secondary-wh40k">
                {r.boss_type}
              </span>
            )}
          </div>
        </div>
      )
    },
    {
      key: 'tier',
      header: 'Tier',
      align: 'center',
      render: (r) => levelLabel(r.rarity, r.set)
    },
    {
      key: 'encounter',
      header: 'Encounter',
      render: (r) => encounterLabel(r.encounter_id)
    },
    {
      key: 'target',
      header: 'Tokens',
      align: 'right',
      render: (r) => (
        <div className="flex flex-col items-end">
          <Amount row={r} context={context} />
          <Actual row={r} context={context} />
        </div>
      )
    },
    {
      key: 'source',
      header: 'Source',
      render: (r) => (
        <div className="text-xs">
          <Source row={r} context={context} />
          {r.target?.season_number === '' && (
            <span className="block">Shared</span>
          )}
        </div>
      )
    },
    {
      key: 'updated',
      header: 'Updated',
      render: (r) => (
        <div className="min-w-0">
          <Updated row={r} /> <Notes row={r} context={context} />
        </div>
      )
    },
    ...(context.canEdit || context.canManageHerald
      ? [
          {
            key: 'actions' as const,
            header: 'Actions',
            align: 'right' as const,
            sortable: false,
            render: (r: MergedRow) => (
              <div className="flex justify-end text-primary-wh40k">
                <Controls row={r} context={context} />
              </div>
            )
          }
        ]
      : [])
  ]
  return (
    <div className="hidden min-w-0 overflow-hidden rounded-xl border border-(--card-border) bg-(--card-bg) @min-[55rem]/targets:block">
      <DataTable
        rows={rows}
        columns={columns}
        rowKey={targetRowKey}
        density="compact"
        sort={sort}
        onSortChange={(s) => {
          if (s.key !== 'actions') onSort(s.key)
        }}
        externallySorted
        stickyFirstColumn={false}
      />
    </div>
  )
}
