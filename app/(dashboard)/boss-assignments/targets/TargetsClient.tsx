'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { EmptyState } from '@tacticus/ui-kit'
import { AssignmentSeasonWindow } from '@/app/(dashboard)/boss-assignments/_components/AssignmentSeasonWindow'
import type { SeasonOption } from '@/app/components/ui/SeasonSelectorPills'
import type { EncounterOpsSlice } from '@/app/lib/boss-ops/encounter-ops-merge'
import { useTargetMutations } from './useTargetMutations'
import {
  encounterLabel,
  filterAndSortTargetRows,
  mergeTargetRows,
  targetRowKey,
  type MergedRow,
  type TargetRow,
  type SlotEntry,
  type TargetSortKey,
  type RecentTarget
} from './model'
import { TargetsAccordion } from './_components/TargetsAccordion'
import { TargetsTable, type TargetContext } from './_components/TargetRows'
import {
  TargetDialogs,
  type TargetConfirmation
} from './_components/TargetDialogs'
import {
  TargetFiltersBar,
  TargetScope,
  firstFilters,
  type TargetFilters
} from './_components/TargetFilters'
import { OpsSurface } from './_components/OpsSurface'
export { deriveSeedState, encounterLabel, levelLabel } from './model'
export type { MergedRow, TargetRow } from './model'

interface TargetsResponse {
  rows: TargetRow[]
}

interface ScheduleResponse {
  current: { config_id: string; season_number: number; slots: SlotEntry[] }
  upcoming: { config_id: string; season_number: number; slots: SlotEntry[] }
  selected: {
    config_id: string
    season_number: number
    slots: SlotEntry[]
  } | null
  all: { slots: SlotEntry[]; config_ids: string[] }
}

interface TargetsClientProps {
  guildCode: string
  /** Recent tokens-to-kill keyed `${bossType}__${rarity}__${set}__${encounter_id}`. */
  perBossActuals?: Record<string, RecentTarget>
  /** When false, mutation controls are hidden and handlers no-op. */
  canEdit?: boolean
  /** Narrower than `canEdit`: the seed endpoint is app-admin-only. */
  canSeed?: boolean
  /**
   * Keyed like `mergedRows`. `loadFailed` must disable every ops control: a failed read looks
   * empty, and saving the default "kill" would silently un-skip a prime.
   */
  opsSlice?: EncounterOpsSlice
  /** Own-guild officer/leader; the herald routes lack `canEdit`'s app-admin bypass. */
  canManageHerald?: boolean
  /** Writing season-blind Herald snapshot columns for a future season corrupts the current one. */
  isCurrentSeason?: boolean
  seasonOptions: SeasonOption[]
  /** URL `?season` (default: cluster live). Reads and writes are scoped to it. */
  selectedSeason: string
  desktopMode?: boolean
}

// An open editor belongs to one guild and season, including during App Router navigation.
export default function TargetsClient(props: TargetsClientProps) {
  return (
    <TargetWorkspace
      key={JSON.stringify([props.guildCode, props.selectedSeason])}
      {...props}
    />
  )
}

function TargetWorkspace({
  guildCode,
  perBossActuals,
  canEdit = false,
  canSeed = false,
  seasonOptions,
  selectedSeason,
  opsSlice,
  canManageHerald = false,
  isCurrentSeason = true,
  desktopMode = false
}: TargetsClientProps) {
  const router = useRouter()
  const queryClient = useQueryClient()
  const [all, showAll] = useState(false)
  const [filters, change] = useState<TargetFilters>(firstFilters)
  const [opsRow, setOpsRow] = useState<MergedRow | null>(null)
  const [confirmation, confirm] = useState<TargetConfirmation | null>(null)
  const actions = useTargetMutations({
    guildCode,
    selectedSeason,
    canEdit,
    canSeed
  })

  // Season-scoped key; invalidations use the `['boss-target-tokens', guildCode]` prefix.
  const targetsQuery = useQuery<TargetsResponse>({
    queryKey: ['boss-target-tokens', guildCode, selectedSeason] as const,
    queryFn: async ({ signal }) => {
      const res = await fetch(
        `/api/boss-assignments/target-tokens?guild_code=${encodeURIComponent(guildCode)}&season=${encodeURIComponent(selectedSeason)}`,
        { signal }
      )
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      return res.json()
    },
    enabled: !!guildCode,
    staleTime: 60_000
  })

  const scheduleQuery = useQuery<ScheduleResponse>({
    queryKey: ['target-tokens-schedule', selectedSeason] as const,
    queryFn: async ({ signal }) => {
      const res = await fetch(
        `/api/boss-assignments/target-tokens/schedule?season=${encodeURIComponent(selectedSeason)}`,
        { signal }
      )
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      return res.json()
    },
    staleTime: 10 * 60_000 // schedule changes rarely
  })

  const schedule = scheduleQuery.data
  const selected =
    schedule?.selected ??
    [schedule?.current, schedule?.upcoming].find(
      (item) => String(item?.season_number) === selectedSeason
    )
  const matches =
    !!selected && String(selected.season_number) === selectedSeason
  const slots = all
    ? schedule?.all?.slots
    : matches
      ? selected.slots
      : undefined
  const unavailable = targetsQuery.isError || scheduleQuery.isError
  const loading = targetsQuery.isLoading || scheduleQuery.isLoading
  const stale = unavailable && !!targetsQuery.data && !!schedule
  const retrying = targetsQuery.isFetching || scheduleQuery.isFetching
  const retry = (
    <button
      type="button"
      className="min-h-11 rounded-lg px-3 text-sm font-semibold underline hover:bg-(--hover-bg)"
      disabled={retrying}
      onClick={() => {
        if (scheduleQuery.isError || !matches) void scheduleQuery.refetch()
        if (targetsQuery.isError || !targetsQuery.data)
          void targetsQuery.refetch()
      }}
    >
      {retrying ? 'Retrying…' : 'Retry'}
    </button>
  )
  const rows = mergeTargetRows(slots ?? [], targetsQuery.data?.rows ?? [])
  const planSkips = new Set<string>()
  if (opsSlice && !opsSlice.loadFailed) {
    for (const [key, entry] of Object.entries(opsSlice.byKey))
      if (entry.behaviour === 'skip') planSkips.add(key)
  }
  const visible = filterAndSortTargetRows(rows, { ...filters, planSkips })
  const sort = (key: TargetSortKey) =>
    change({
      ...filters,
      sortKey: key,
      sortAsc:
        key === filters.sortKey
          ? !filters.sortAsc
          : key === 'boss' || key === 'tier'
    })
  const blocked = actions.busy || stale
  const context: TargetContext = {
    canEdit,
    canManageHerald,
    ops: opsSlice,
    season: selectedSeason,
    planSkips,
    actuals: perBossActuals ?? {},
    busy: blocked,
    edit: actions.startEdit,
    onReset: (row) => {
      actions.clearFeedback()
      confirm({ type: 'reset', row })
    },
    onSkip: actions.toggleSkip,
    onOps: setOpsRow,
    saveNotes: actions.saveNotes
  }
  const ops = opsRow && opsSlice?.byKey[targetRowKey(opsRow)]
  return (
    <div className="@container/targets min-w-0 space-y-(--kit-gap) text-primary-wh40k">
      <AssignmentSeasonWindow options={seasonOptions} value={selectedSeason} />
      <TargetScope
        all={all}
        change={showAll}
        season={selectedSeason}
        canSeed={canSeed}
        canEdit={canEdit}
        busy={blocked || loading || unavailable || !matches}
        desktopMode={desktopMode}
        onSeed={() => {
          actions.clearFeedback()
          confirm({ type: 'seed' })
        }}
      />
      {loading ? (
        <p
          className="py-4 text-center text-sm text-secondary-wh40k"
          role="status"
        >
          Loading targets…
        </p>
      ) : !targetsQuery.data || !schedule || !slots ? (
        <EmptyState
          title={'Targets unavailable for season ' + selectedSeason}
          action={retry}
        >
          The lineup and targets could not be matched. Retry or select another
          season.
        </EmptyState>
      ) : (
        <>
          {stale && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-(--card-border) bg-(--card-bg) px-3 text-sm">
              <span role="status">
                Showing earlier targets. Refresh before editing.
              </span>
              {retry}
            </div>
          )}
          {canManageHerald && opsSlice?.loadFailed && (
            <p role="alert" className="text-sm">
              Prime rules could not be loaded. Counts use target skips only.{' '}
              <button
                type="button"
                className="min-h-11 px-2 font-semibold underline"
                onClick={() => router.refresh()}
              >
                Reload rules
              </button>
            </p>
          )}
          {actions.notice && (
            <p role="status" className="text-sm font-semibold">
              {actions.notice}
            </p>
          )}
          {actions.seedStatus && (
            <p role="status" className="text-sm font-semibold">
              {actions.seedStatus}
            </p>
          )}
          {actions.saveError && !actions.editingKey && !confirmation && (
            <p role="alert" className="text-sm font-semibold wrap-anywhere">
              Save failed. {actions.saveError}
            </p>
          )}
          {rows.length === 0 ? (
            <EmptyState title="No target encounters">
              Choose another season or check all rotations.
            </EmptyState>
          ) : (
            <>
              <TargetFiltersBar
                scope={rows}
                visible={visible.length}
                filters={filters}
                change={change}
                sort={sort}
                planSkips={planSkips}
              />
              {visible.length === 0 ? (
                <EmptyState
                  title="No matching encounters"
                  action={
                    <button
                      type="button"
                      className="min-h-11 px-3 text-sm font-semibold underline"
                      onClick={() => change(firstFilters)}
                    >
                      Show all encounters
                    </button>
                  }
                >
                  Try another name or clear the current filters.
                </EmptyState>
              ) : (
                <>
                  <TargetsAccordion
                    rows={visible}
                    scope={rows}
                    context={context}
                  />
                  <TargetsTable
                    rows={visible}
                    sort={{
                      key: filters.sortKey,
                      direction: filters.sortAsc ? 'asc' : 'desc'
                    }}
                    onSort={sort}
                    context={context}
                  />
                </>
              )}
            </>
          )}
          <TargetDialogs
            actions={actions}
            confirmation={confirmation}
            close={() => confirm(null)}
            rows={rows}
            planSkips={planSkips}
            season={selectedSeason}
            actuals={context.actuals}
          />
          {canManageHerald && opsRow && ops && opsSlice && (
            <OpsSurface
              key={targetRowKey(opsRow)}
              isOpen
              onClose={() => setOpsRow(null)}
              title={
                opsRow.display_name +
                ' · ' +
                encounterLabel(opsRow.encounter_id)
              }
              ops={ops}
              canManage={canManageHerald}
              loadFailed={opsSlice.loadFailed || stale}
              seasonNumber={selectedSeason}
              isCurrentSeason={isCurrentSeason}
              guildCode={guildCode}
              currentTargetTokens={opsRow.target?.target_tokens ?? 0}
              reusableRoles={[]}
              onSaved={() => {
                // Prime rules can change both the season plan and the token target.
                void queryClient.invalidateQueries({
                  queryKey: ['boss-target-tokens', guildCode]
                })
                router.refresh()
              }}
            />
          )}
        </>
      )}
    </div>
  )
}
