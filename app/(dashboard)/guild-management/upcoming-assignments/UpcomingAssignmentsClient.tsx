'use client'

import React, { useEffect, useMemo } from 'react'

import type { UpcomingAssignmentsClientProps } from './types'
import {
  useAssignmentState,
  useComputedValues
} from './hooks/useAssignmentState'
import { useBossData } from './hooks/useBossData'
import { usePlayerData, useSavedAssignmentsLoader } from './hooks/usePlayerData'
import { useCurrentBossStatus } from './hooks/useCurrentBossStatus'
import { useCurrentBossAttacks } from './hooks/useCurrentBossAttacks'
import { useGuildTokenAvailability } from './hooks/useGuildTokenAvailability'
import { useAutoSave } from './hooks/useAutoSave'
import { useQueueData } from './hooks/useQueueData'
import { useCurrentBossRows } from './hooks/useCurrentBossRows'
import { useLiveAttackReconciliation } from './hooks/useLiveAttackReconciliation'
import { useAllocationMigration } from './hooks/useAllocationMigration'

import type { CurrentBossAssignmentRow } from './components/CurrentBossAssignmentsPanel'
import { QueueViewPanel } from './components/QueueViewPanel'
import { AssignmentFAQ } from './components/AssignmentFAQ'
import { InlineAlert } from '@/app/components/ui/InlineAlert'

import { Spinner } from '@tacticus/ui-kit'
import { ConfirmDialog } from '@/app/components/ui/ConfirmDialog'

import { deriveStageCodeFromSetAndRarity } from '@/app/lib/boss-assignments/season-planner/snapshot-logic'
import './upcoming-assignments.css'

export type { UpcomingAssignmentsClientProps }

// Only save transitions toast; `saveMessage` also carries load provenance ("Loaded from ...").
function isSaveResultMessage(message: string): boolean {
  if (!message) return false
  return !/^Loaded from /i.test(message)
}

function UpcomingAssignmentsClient({
  initialProfile,
  initialPerformanceData,
  initialTokenPerformanceData,
  initialLatestSeason,
  initialPrimeHpData,
  initialBossHpData,
  guildConfig,
  mode = 'current',
  canEdit = false,
  lokiCurrentBosses,
  progressionConfig,
  initialHeraldBossConfigs = []
}: UpcomingAssignmentsClientProps) {
  const [state, actions] = useAssignmentState(
    initialPerformanceData,
    initialLatestSeason,
    initialPrimeHpData,
    initialBossHpData,
    initialTokenPerformanceData
  )

  const {
    computeTargetSeason,
    targetSeason,
    seasonDescriptor,
    primaryTokenValue,
    secondaryTokenValue
  } = useComputedValues(state, mode, guildConfig)

  const {
    data: queueViewData,
    loading: queueLoading,
    error: queueError,
    isStale: queueIsStale,
    fetchQueue
  } = useQueueData()

  const guildCode = initialProfile.guild_code ?? ''

  const avatarMap = useMemo(() => {
    const map = new Map<string, string | null>()
    state.players.forEach((p) => {
      map.set(p.player_id, p.avatar_unit_id ?? null)
    })
    return map
  }, [state.players])

  const currentBossStatusQuery = useCurrentBossStatus({
    guildCode: initialProfile.guild_code ?? '',
    seasonNumber: targetSeason,
    progressionConfig,
    enabled: mode === 'current' && Boolean(initialProfile.guild_code)
  })

  const tokenAvailabilityQuery = useGuildTokenAvailability({
    guildCode: initialProfile.guild_code ?? '',
    seasonNumber: targetSeason,
    enabled: mode === 'current' && Boolean(initialProfile.guild_code)
  })

  const tokenStatusByPlayerId = useMemo(
    () =>
      tokenAvailabilityQuery.data ??
      new Map<
        string,
        {
          tokensAvailable: number
          tokenCooldown: string | null
          nextTokenSeconds: number | null
        }
      >(),
    [tokenAvailabilityQuery.data]
  )

  const currentStageCode =
    mode === 'current' && currentBossStatusQuery.data?.hasData
      ? currentBossStatusQuery.data.stageCode
      : null
  const currentLoopIndex =
    mode === 'current' ? (currentBossStatusQuery.data?.loopIndex ?? null) : null
  const currentBossAdvancedStage =
    mode === 'current'
      ? (currentBossStatusQuery.data?.advancedStage ?? false)
      : false

  const currentBossHp = useMemo(() => {
    if (mode !== 'current' || !currentStageCode) {
      return {
        remainingHp: null as number | null,
        maxHp: null as number | null
      }
    }

    if (!currentBossAdvancedStage) {
      return {
        remainingHp: currentBossStatusQuery.data?.remainingHp ?? null,
        maxHp: currentBossStatusQuery.data?.maxHp ?? null
      }
    }

    const prefix = currentStageCode[0]?.toUpperCase()
    const maxHp =
      prefix === 'M'
        ? typeof initialBossHpData?.mythic?.[currentStageCode] === 'number'
          ? initialBossHpData.mythic[currentStageCode]
          : null
        : typeof initialBossHpData?.legendary?.[currentStageCode] === 'number'
          ? initialBossHpData.legendary[currentStageCode]
          : null

    return { remainingHp: maxHp, maxHp }
  }, [
    currentBossAdvancedStage,
    currentBossStatusQuery.data?.maxHp,
    currentBossStatusQuery.data?.remainingHp,
    currentStageCode,
    initialBossHpData?.legendary,
    initialBossHpData?.mythic,
    mode
  ])

  const lokiMainBoss = useMemo(() => {
    if (mode !== 'current') return null
    const bosses = lokiCurrentBosses ?? []
    if (!currentStageCode) return null

    const match =
      bosses.find(
        (boss) =>
          boss.encounter_id === 0 &&
          deriveStageCodeFromSetAndRarity(boss.set, boss.rarity) ===
            currentStageCode
      ) ?? null

    return match
  }, [currentStageCode, lokiCurrentBosses, mode])

  const currentBossName = useMemo(() => {
    if (mode !== 'current' || !currentStageCode) return null
    // Always from Loki rotation data, not state.selectedBosses, so the header is never stale.
    return (
      lokiMainBoss?.boss_type ??
      currentBossStatusQuery.data?.bossNameFromData ??
      null
    )
  }, [
    currentBossStatusQuery.data?.bossNameFromData,
    currentStageCode,
    lokiMainBoss,
    mode
  ])

  // Curated name for the header; currentBossName stays the raw boss_type for lookups.
  const catalog = useBossData(
    state,
    actions,
    initialProfile.guild_code ?? '',
    mode,
    targetSeason,
    lokiCurrentBosses
  )
  const players = usePlayerData(
    state,
    actions,
    initialProfile.guild_code ?? '',
    computeTargetSeason,
    mode,
    primaryTokenValue,
    secondaryTokenValue
  )
  useSavedAssignmentsLoader(
    state,
    actions,
    initialProfile.guild_code ?? '',
    computeTargetSeason,
    mode
  )

  const { autoSave, clearAssignments } = useAutoSave(
    state,
    actions,
    initialProfile.guild_code ?? '',
    initialProfile.cluster_code ?? undefined,
    computeTargetSeason,
    primaryTokenValue,
    secondaryTokenValue,
    mode,
    canEdit
  )

  useEffect(() => {
    if (targetSeason) void fetchQueue(mode, targetSeason)
  }, [fetchQueue, mode, targetSeason])

  const currentBossAttacksQuery = useCurrentBossAttacks({
    guildCode: initialProfile.guild_code ?? '',
    seasonNumber: targetSeason,
    stageCode: currentStageCode ?? 'M1',
    loopIndex: typeof currentLoopIndex === 'number' ? currentLoopIndex : 0,
    enabled:
      mode === 'current' &&
      Boolean(initialProfile.guild_code) &&
      typeof currentStageCode === 'string' &&
      currentStageCode.length > 0 &&
      typeof currentLoopIndex === 'number'
  })

  const currentBossRows: CurrentBossAssignmentRow[] = useCurrentBossRows({
    mode,
    currentStageCode,
    currentLoopIndex,
    currentBossName,
    currentBossHp,
    lokiCurrentBosses,
    currentBossStatusQuery,
    currentBossAttacksQuery,
    tokenStatusByPlayerId,
    state,
    queueViewData,
    initialBossHpData,
    initialHeraldBossConfigs
  })

  // Wait for the live reads to settle before comparing the plan with actual turns.
  const liveLoading =
    players.loading ||
    currentBossStatusQuery.isLoading ||
    currentBossAttacksQuery.isLoading
  useLiveAttackReconciliation({
    canEdit:
      canEdit &&
      !liveLoading &&
      !currentBossStatusQuery.isError &&
      !currentBossAttacksQuery.isError &&
      !players.failed &&
      !catalog.failed &&
      !queueError &&
      !queueLoading &&
      !!queueViewData,
    mode,
    currentStageCode,
    actions,
    currentBossRows,
    autoSave
  })

  useAllocationMigration(state, actions)

  if (
    state.loading &&
    !queueViewData &&
    !queueError &&
    !currentBossStatusQuery.data
  ) {
    return (
      <div
        role="status"
        className="flex min-h-36 items-center justify-center gap-2 text-sm text-secondary-wh40k"
      >
        <Spinner size="md" />
        Loading assignments…
      </div>
    )
  }

  const live =
    currentBossStatusQuery.data?.hasData &&
    currentStageCode &&
    typeof currentLoopIndex === 'number'
      ? {
          stageCode: currentStageCode,
          loopIndex: currentLoopIndex,
          ...currentBossHp,
          rows: currentBossRows,
          snapshotAt: currentBossStatusQuery.data.snapshotAt,
          bossName: currentBossName,
          advanced: currentBossAdvancedStage
        }
      : null
  function refresh() {
    void fetchQueue(mode, targetSeason)
    void currentBossStatusQuery.refetch()
    if (currentStageCode) void currentBossAttacksQuery.refetch()
    void tokenAvailabilityQuery.refetch()
    if (players.failed) void players.retry()
    if (catalog.failed) void catalog.retry()
  }

  return (
    <div className="min-w-0 space-y-(--kit-gap)">
      <QueueViewPanel
        season={targetSeason}
        live={live}
        liveLoading={liveLoading}
        liveError={currentBossStatusQuery.isError}
        attacksMissing={!!currentStageCode && currentBossAttacksQuery.isError}
        balancesMissing={tokenAvailabilityQuery.isError}
        playersMissing={players.failed}
        catalogMissing={catalog.failed}
        data={queueViewData}
        loading={queueLoading}
        error={queueError}
        isStale={queueIsStale}
        onRefresh={refresh}
        avatarMap={avatarMap}
        guildCode={guildCode}
        tokenPerformance={state.tokenPerformance}
        performanceData={state.performanceData}
      />

      {/* Edit control: never mounted for read-only members. */}
      {canEdit && (
        <ConfirmDialog
          open={state.showClearConfirm}
          title="Clear All Assignments?"
          description={
            <>
              This will remove all boss selections and player assignments for
              the {seasonDescriptor}. This action cannot be undone.
            </>
          }
          confirmLabel="Clear All Assignments"
          busyLabel="Clearing..."
          busy={state.clearing}
          onCancel={() => actions.setShowClearConfirm(false)}
          onConfirm={clearAssignments}
        />
      )}

      <AssignmentFAQ />

      {/* Auto-save status toast; writer-only. */}
      {canEdit && (state.saving || isSaveResultMessage(state.saveMessage)) && (
        <div className="fixed right-3 bottom-[calc(var(--mobile-navigation-offset,0px)+0.75rem)] z-40 max-w-[min(20rem,calc(100vw-1.5rem))] lg:bottom-4">
          <InlineAlert
            tone={
              state.saving
                ? 'info'
                : /fail/i.test(state.saveMessage)
                  ? 'danger'
                  : state.saveMessage.endsWith('...')
                    ? 'info'
                    : 'success'
            }
            role="status"
          >
            {state.saving ? 'Saving…' : state.saveMessage}
          </InlineAlert>
        </div>
      )}
    </div>
  )
}

export default React.memo(UpcomingAssignmentsClient)
