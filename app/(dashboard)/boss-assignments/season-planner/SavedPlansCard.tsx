'use client'

import { useEffect, useRef, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { useMediaQuery } from '@/app/lib/hooks/useMediaQuery'
import { ConfirmDialog } from '@/app/components/ui/ConfirmDialog'
import { InlineAlert } from '@/app/components/ui/InlineAlert'
import { quietClass } from './plan-controls'
import { DataTable, type DataTableColumn } from '@tacticus/ui-kit'
import { formatDateTime } from '@/app/(dashboard)/boss-assignments/season-planner/planner-format'
import type { SavedPlanSummary } from '@/app/(dashboard)/boss-assignments/season-planner/planner-types'

interface SavedPlansCardProps {
  desktopMode: boolean
  saving: boolean
  editingPlanId: string | null
  canEdit?: boolean
  editSavedPlan?: (id: string) => Promise<void>
  deleteSavedPlan?: (id: string) => Promise<void>
  deletingPlanId?: string | null
  savedPlans: SavedPlanSummary[]
  savedPlansLoading: boolean
  savedPlansError: string | null
  snapshotSeasonId: string | null
  loadSavedPlans: (seasonId: string) => Promise<void>
  loadSavedPlan: (planId: string) => Promise<void>
  loadingSavedPlanId: string | null
  activeSavedPlanId: string | null
  timeZone: string
  hasMounted: boolean
}

export default function SavedPlansCard({
  desktopMode,
  saving,
  editingPlanId,
  canEdit = false,
  editSavedPlan,
  deleteSavedPlan,
  deletingPlanId = null,
  savedPlans,
  savedPlansLoading,
  savedPlansError,
  snapshotSeasonId,
  loadSavedPlans,
  loadSavedPlan,
  loadingSavedPlanId,
  activeSavedPlanId,
  timeZone,
  hasMounted
}: SavedPlansCardProps) {
  const archive = useRef<HTMLElement>(null)
  const removing = useRef<string | null>(null)
  const [selection, setSelection] = useState<SavedPlanSummary | null>(null)
  const narrow = useMediaQuery('(max-width:767px)')
  const locked =
    !!loadingSavedPlanId || !!deletingPlanId || saving || savedPlansLoading
  useEffect(() => {
    if (!deletingPlanId && removing.current) {
      if (removing.current === snapshotSeasonId) {
        archive.current?.focus({ preventScroll: true })
        archive.current?.scrollIntoView?.({ block: 'start' })
      }
      removing.current = null
    }
  }, [deletingPlanId, snapshotSeasonId, savedPlans, savedPlansError])
  const selected =
    selection &&
    savedPlans.find(
      (row) =>
        row.id === selection.id && row.updated_at === selection.updated_at
    )
  const stamp = (value: string | null) =>
    value ? formatDateTime(value, timeZone, hasMounted) : '—'
  const kind = (row: SavedPlanSummary) =>
    row.kind === 'baseline' ? 'Baseline' : 'Replan'
  const source = (row: SavedPlanSummary) =>
    row.trigger === 'ui_generate' ? 'Generated' : row.trigger

  const actions = (row: SavedPlanSummary) => (
    <div data-saved-plan-row="" className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        className={quietClass}
        disabled={locked}
        onClick={() => void loadSavedPlan(row.id)}
      >
        {loadingSavedPlanId === row.id
          ? 'Loading...'
          : activeSavedPlanId === row.id
            ? 'Loaded'
            : 'Load'}
      </button>
      {canEdit && editSavedPlan ? (
        <button
          type="button"
          className={quietClass}
          disabled={locked}
          onClick={() => void editSavedPlan(row.id)}
        >
          {editingPlanId === row.id ? 'Editing' : 'Edit'}
        </button>
      ) : null}
      {canEdit && deleteSavedPlan ? (
        <button
          type="button"
          className={quietClass}
          disabled={locked}
          onClick={() => setSelection(row)}
        >
          {deletingPlanId === row.id ? 'Deleting…' : 'Delete'}
        </button>
      ) : null}
    </div>
  )

  const columns: DataTableColumn<SavedPlanSummary>[] = [
    {
      key: 'created',
      header: 'Created',
      sortable: false,
      render: (row) => stamp(row.created_at)
    },
    { key: 'kind', header: 'Kind', sortable: false, render: kind },
    { key: 'trigger', header: 'Source', sortable: false, render: source },
    {
      key: 'snapshot',
      header: 'Snapshot',
      sortable: false,
      render: (row) => stamp(row.snapshot_at)
    },
    { key: 'actions', header: 'Actions', sortable: false, render: actions }
  ]
  return (
    <section
      ref={archive}
      aria-label="Saved season plans"
      tabIndex={-1}
      id="planner-saved"
      className="min-w-0 space-y-2 rounded-xl border border-(--card-border) bg-(--card-bg) p-(--kit-pad)"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-base font-bold text-primary-wh40k">
            Saved plans{savedPlans.length ? ' · ' + savedPlans.length : ''}
          </h3>
          <p className="text-xs text-secondary-wh40k">
            {desktopMode ? 'Selected season' : 'Seasons with this rotation'} ·{' '}
            {timeZone}
          </p>
        </div>
        <button
          type="button"
          className={quietClass}
          aria-label="Refresh saved plans"
          title="Refresh saved plans"
          disabled={locked || !snapshotSeasonId}
          onClick={() =>
            snapshotSeasonId && void loadSavedPlans(snapshotSeasonId)
          }
        >
          <RefreshCw
            size={16}
            className={savedPlansLoading ? 'motion-safe:animate-spin' : ''}
            aria-hidden="true"
          />
        </button>
      </div>
      {savedPlansError ? (
        <InlineAlert role="alert" tone="warning" title="Saved plans">
          {savedPlansError}
        </InlineAlert>
      ) : null}
      {!savedPlans.length && !savedPlansError ? (
        <p role="status" className="text-sm text-secondary-wh40k">
          {savedPlansLoading
            ? 'Checking saved plans…'
            : !snapshotSeasonId
              ? 'Choose a season to see its saved plans.'
              : 'No saved plans yet.'}
        </p>
      ) : null}
      {savedPlans.length > 0 &&
        (narrow ? (
          <ul className="divide-y divide-(--card-border)">
            {savedPlans.map((row) => (
              <li
                key={row.id}
                className="space-y-2 py-2 text-sm text-primary-wh40k"
              >
                <div className="flex flex-wrap justify-between gap-2">
                  <strong>
                    {kind(row)} · {stamp(row.created_at)}
                  </strong>
                  <span className="text-xs text-secondary-wh40k wrap-anywhere">
                    {source(row)}
                  </span>
                </div>
                <p className="text-xs text-secondary-wh40k">
                  Snapshot · {stamp(row.snapshot_at)}
                </p>
                {actions(row)}
              </li>
            ))}
          </ul>
        ) : (
          <DataTable
            rows={savedPlans}
            columns={columns}
            rowKey={(row) => row.id}
            empty={null}
            stickyHeader
            maxHeight="26rem"
          />
        ))}
      {canEdit && deleteSavedPlan && selected ? (
        <ConfirmDialog
          open
          title="Delete saved plan?"
          tone="danger"
          description={
            'The ' +
            kind(selected).toLowerCase() +
            ' created ' +
            stamp(selected.created_at) +
            ' ' +
            timeZone +
            ' will be permanently removed.'
          }
          confirmLabel="Delete plan"
          onCancel={() => setSelection(null)}
          onConfirm={() => {
            if (locked) return
            setSelection(null)
            removing.current = snapshotSeasonId
            void deleteSavedPlan(selected.id)
          }}
        />
      ) : null}
    </section>
  )
}
