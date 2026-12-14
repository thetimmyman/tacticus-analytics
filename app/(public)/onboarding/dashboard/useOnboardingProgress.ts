'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import type {
  ClusterGuildSummary,
  ClusterSummary,
  GuildMode,
  OnboardingJob,
  OnboardingProgress
} from '@tacticus/app-core/onboarding.types'
import { isGuildUuid } from '@/app/lib/format/guild'
import { useToast } from '@/app/hooks/useToast'
import type {
  OnboardingDashboardProps,
  PendingAction,
  SyncStatusMeta
} from './onboarding-dashboard-types'

function editableCode(code: string | null) {
  return code && !isGuildUuid(code) ? code : ''
}
type ProgressInputs = Pick<
  OnboardingDashboardProps,
  | 'initialProgress'
  | 'initialSyncStatus'
  | 'initialJob'
  | 'initialCluster'
  | 'initialClusterGuilds'
  | 'initialClusterIssue'
  | 'guildAwaitingFirstClaim'
  | 'canSelfClaimSeat'
> & { watchCluster?: boolean }

export function useOnboardingProgress({
  initialProgress,
  initialSyncStatus,
  initialJob,
  initialCluster,
  initialClusterGuilds,
  initialClusterIssue = null,
  watchCluster = false,
  guildAwaitingFirstClaim = false,
  canSelfClaimSeat = null
}: ProgressInputs) {
  const { toast } = useToast()
  const [progress, setProgress] = useState<OnboardingProgress>(initialProgress)
  const [mode, setMode] = useState<GuildMode>(initialProgress.guild_mode)
  const [existingGuildCode, setExistingGuildCode] = useState(
    editableCode(initialProgress.guild_code)
  )
  const [refreshFailed, setRefreshFailed] = useState(false)
  const checking = useRef(false)
  const [pendingAction, setPendingAction] = useState<PendingAction>(null)
  const [syncMeta, setSyncMeta] = useState<SyncStatusMeta | null>(
    initialSyncStatus
  )
  const [job, setJob] = useState<OnboardingJob | null>(initialJob)
  const [cluster, setCluster] = useState<ClusterSummary | null>(initialCluster)
  const [clusterIssue, setClusterIssue] = useState(initialClusterIssue)
  const [clusterGuilds, setClusterGuilds] =
    useState<ClusterGuildSummary[]>(initialClusterGuilds)
  const [awaitingFirstClaim, setAwaitingFirstClaim] = useState<boolean | null>(
    guildAwaitingFirstClaim
  )
  const [canSelfClaimSeatState, setCanSelfClaimSeat] = useState<boolean | null>(
    canSelfClaimSeat
  )
  const [claimedGuild, setClaimedGuild] = useState<string | null>(null)
  const seatClaimed = !!claimedGuild && claimedGuild === progress.guild_code

  useEffect(() => {
    setProgress(initialProgress)
    setMode(initialProgress.guild_mode)
    setExistingGuildCode(editableCode(initialProgress.guild_code))
  }, [initialProgress])

  useEffect(() => setSyncMeta(initialSyncStatus), [initialSyncStatus])
  useEffect(() => setJob(initialJob), [initialJob])
  useEffect(() => {
    setCluster(initialCluster)
    setClusterGuilds(initialClusterGuilds)
    setClusterIssue(initialClusterIssue)
  }, [initialCluster, initialClusterGuilds, initialClusterIssue])

  // Changes only after a server refresh, so it cannot clobber a locally invalidated `null`.
  useEffect(() => {
    setAwaitingFirstClaim(guildAwaitingFirstClaim)
  }, [guildAwaitingFirstClaim])
  useEffect(() => {
    setCanSelfClaimSeat(canSelfClaimSeat)
  }, [canSelfClaimSeat])

  const refreshProgress = useCallback(
    async (showToast = false) => {
      if (checking.current) return
      checking.current = true
      setPendingAction('refresh')
      try {
        const response = await fetch('/api/onboarding/progress')
        if (!response.ok) {
          throw new Error('Unable to refresh onboarding state.')
        }
        const data = await response.json()
        if (!data?.progress)
          throw new Error('Unable to refresh onboarding state.')
        const latest: OnboardingProgress = data.progress
        setProgress(latest)
        setMode(latest.guild_mode)
        // A failed lookup must leave the typed guild code available for correction.
        if (
          latest.guild_status === 'complete' &&
          latest.guild_code !== progress.guild_code
        ) {
          setExistingGuildCode(editableCode(latest.guild_code))
        }
        setRefreshFailed(false)
        setSyncMeta(
          data?.syncStatus ? (data.syncStatus as SyncStatusMeta) : null
        )
        setJob(data?.job ? (data.job as OnboardingJob) : null)
        setClusterIssue(data.clusterIssue ?? null)
        setCluster(data?.cluster ? (data.cluster as ClusterSummary) : null)
        setClusterGuilds(
          Array.isArray(data?.clusterGuilds)
            ? (data.clusterGuilds as ClusterGuildSummary[])
            : []
        )
        setAwaitingFirstClaim(
          typeof data?.guildAwaitingFirstClaim === 'boolean'
            ? data.guildAwaitingFirstClaim
            : null
        )
        setCanSelfClaimSeat(
          typeof data?.canSelfClaimSeat === 'boolean'
            ? data.canSelfClaimSeat
            : null
        )
        if (showToast && !data.clusterIssue) {
          toast.success(
            'Progress updated',
            'Fetched the latest onboarding state.'
          )
        }
      } catch {
        // Successful guild changes invalidate the old claim options. Never
        // reapply another guild's answer if the new lookup was interrupted.
        setRefreshFailed(true)
      } finally {
        checking.current = false
        setPendingAction(null)
      }
    },
    [progress.guild_code, toast]
  )

  const importing =
    watchCluster &&
    progress.role_intent === 'leader' &&
    !clusterIssue &&
    clusterGuilds.some(
      (guild) =>
        guild.job?.status === 'queued' || guild.job?.status === 'processing'
    )
  useEffect(() => {
    if (
      (progress.sync_status !== 'syncing' && !importing) ||
      pendingAction !== null
    )
      return undefined
    const interval = window.setInterval(() => refreshProgress(false), 10000)
    return () => window.clearInterval(interval)
  }, [progress.sync_status, importing, pendingAction, refreshProgress])

  return {
    progress,
    setProgress,
    mode,
    setMode,
    existingGuildCode,
    setExistingGuildCode,
    pendingAction,
    setPendingAction,
    syncMeta,
    job,
    setJob,
    cluster,
    setCluster,
    clusterIssue,
    importing,
    clusterGuilds,
    setClusterGuilds,
    awaitingFirstClaim,
    setAwaitingFirstClaim,
    canSelfClaimSeat: canSelfClaimSeatState,
    seatClaimed,
    markSeatClaimed: () => setClaimedGuild(progress.guild_code),
    refreshFailed,
    refreshProgress
  }
}
