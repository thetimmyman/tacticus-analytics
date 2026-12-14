'use client'

import { useEffect, useRef, useState } from 'react'
import { Button, Chip, PageHeader, Panel } from '@tacticus/ui-kit'
import { RefreshCw, Shield, AlertTriangle, Network } from 'lucide-react'
import { formatGuildDisplayLabel } from '@/app/lib/format/guild'
import { useHasMounted } from '@/app/lib/hooks/useHasMounted'
import { ClusterOnboardingCard } from './ClusterOnboardingCard'
import { GuildSetupForm } from './GuildSetupForm'
import { SetupProgress } from './SetupProgress'
import type { OnboardingDashboardProps } from './onboarding-dashboard-types'
import { formatRelativeTime } from './onboarding-dashboard-utils'
import {
  JOB_STATUS_LABELS,
  ProfileClaimCard,
  SyncStatusCard
} from './OnboardingStatusCards'
import { useClusterOnboarding } from './useClusterOnboarding'
import { useGuildOnboardingSteps } from './useGuildOnboardingSteps'
import { useOnboardingProgress } from './useOnboardingProgress'

const syncLabels = {
  not_required: 'Not required',
  pending: 'Ready to sync',
  syncing: 'Syncing…',
  complete: 'Sync complete',
  failed: 'Sync failed'
}
function relativeTime(time: string | null | undefined, mounted: boolean) {
  if (!time || !mounted) return null
  const date = new Date(time)
  return Number.isNaN(date.getTime()) ? null : formatRelativeTime(date)
}

export default function OnboardingDashboardClient({
  user,
  initialProgress,
  initialSyncStatus,
  initialJob,
  initialCluster,
  initialClusterGuilds,
  initialClusterIssue,
  guildAwaitingFirstClaim = false,
  canSelfClaimSeat = null
}: OnboardingDashboardProps) {
  const hasMounted = useHasMounted()
  const [clusterOpen, setClusterOpen] = useState(false)
  const progressState = useOnboardingProgress({
    initialProgress,
    initialSyncStatus,
    initialJob,
    initialCluster,
    initialClusterGuilds,
    initialClusterIssue,
    watchCluster: clusterOpen,
    guildAwaitingFirstClaim,
    canSelfClaimSeat
  })
  const {
    progress,
    mode,
    pendingAction,
    setPendingAction,
    cluster,
    clusterGuilds,
    clusterIssue,
    importing,
    awaitingFirstClaim,
    canSelfClaimSeat: selfClaimSeat,
    seatClaimed,
    markSeatClaimed,
    refreshFailed,
    refreshProgress
  } = progressState
  const guildSteps = useGuildOnboardingSteps(progressState)
  const { syncApiKey, syncKeyRequired, handleSyncApiKeyChange, startSync } =
    guildSteps
  const clusterSteps = useClusterOnboarding({
    cluster,
    clusterGuilds,
    pendingAction,
    setPendingAction,
    refreshProgress
  })
  const {
    clusterForm,
    setClusterForm,
    clusterGuildForm,
    setClusterGuildForm,
    clusterRequeueTarget,
    clusterError,
    handleCreateCluster,
    handleAddClusterGuild,
    handleRequeueClusterGuild
  } = clusterSteps

  const progressGuildLabel = formatGuildDisplayLabel(
    { display_name: progress.guild_name, guild_code: progress.guild_code },
    progress.guild_code
  )
  const job =
    progressState.job?.guild_code === progress.guild_code
      ? progressState.job
      : null
  const syncMeta =
    progressState.syncMeta?.guild_code === progress.guild_code
      ? progressState.syncMeta
      : null
  const latestJobStatus = job ? JOB_STATUS_LABELS[job.status] : null
  const jobRelative = relativeTime(
    job?.updated_at ?? job?.completed_at ?? job?.started_at ?? job?.created_at,
    hasMounted
  )
  const lastSyncRelative = relativeTime(syncMeta?.last_sync, hasMounted)
  const failedImports = clusterGuilds.filter(
    (guild) => guild.job?.status === 'failed'
  ).length
  const checkCluster = clusterIssue !== null || refreshFailed
  const isLeader = progress.role_intent === 'leader'
  const guildComplete = progress.guild_status === 'complete'
  const syncComplete =
    progress.sync_status === 'complete' ||
    progress.sync_status === 'not_required'
  const profileComplete = progress.profile_status === 'complete'
  const allStepsComplete = guildComplete && syncComplete && profileComplete
  const [editing, setEditing] = useState(false)
  const current =
    !guildComplete || editing ? 0 : !syncComplete ? 1 : !profileComplete ? 2 : 3
  const task = useRef<HTMLDivElement>(null)
  const previous = useRef(current)
  useEffect(() => {
    const changed = previous.current !== current
    previous.current = current
    // When a step replaces the control that had focus, continue at the new
    // task. A background import must not steal focus from a cluster form.
    if (
      !changed ||
      !task.current ||
      (clusterOpen && document.activeElement === document.body)
    )
      return
    const focused = document.activeElement
    if (focused === document.body || task.current.contains(focused)) {
      task.current.focus({ preventScroll: true })
      task.current.scrollIntoView?.({ block: 'start' })
    }
  }, [current, clusterOpen])

  return (
    <div className="mx-auto max-w-5xl space-y-(--kit-gap) text-primary-wh40k">
      <PageHeader
        className="[&>div:first-child]:flex-1 [&>div:first-child]:basis-0 [&>div:last-child]:basis-auto"
        title="Guild setup"
        description={user.displayName || user.email}
        meta={
          <span role="status">
            {allStepsComplete ? (
              <Chip key="done" tone="good">
                Onboarding complete
              </Chip>
            ) : (
              <Chip key="active" tone="neutral">
                In progress
              </Chip>
            )}
          </span>
        }
        actions={
          <Button
            type="button"
            variant="outline"
            disabled={pendingAction !== null}
            onClick={() => void refreshProgress(true)}
            className="min-h-11 min-w-11 gap-2 text-sm max-[380px]:w-11 max-[380px]:px-0"
            aria-busy={pendingAction === 'refresh'}
          >
            <RefreshCw aria-hidden="true" className="size-4" />
            <span className="max-[380px]:sr-only">Refresh</span>
          </Button>
        }
      />
      {refreshFailed && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-(--card-border) bg-(--warning-bg) p-3 text-sm"
        >
          <AlertTriangle
            aria-hidden="true"
            className="mt-0.5 size-4 shrink-0"
          />
          Could not refresh your setup. Use Refresh to check the latest
          progress.
        </div>
      )}
      <div className="grid items-start gap-(--kit-gap) lg:grid-cols-[18rem_minmax(0,1fr)]">
        <Panel as="div" className="lg:p-2">
          <SetupProgress
            progress={progress}
            current={current}
            guildLabel={progressGuildLabel}
          />
        </Panel>
        <div
          ref={task}
          role="group"
          aria-label="Current setup task"
          tabIndex={-1}
          className="min-w-0 scroll-mt-3 space-y-(--kit-gap) rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2"
        >
          {guildComplete && !editing && (
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-xl border border-(--card-border) bg-(--card-bg) px-3 py-2">
              <div className="flex min-w-0 flex-1 basis-36 items-center gap-2">
                <Shield
                  className="size-5 shrink-0 text-(--accent)"
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <p className="text-xs text-secondary-wh40k">
                    Guild confirmed
                  </p>
                  <p className="font-semibold wrap-anywhere">
                    {progressGuildLabel}
                  </p>
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                disabled={
                  pendingAction !== null || progress.sync_status === 'syncing'
                }
                className="min-h-11 text-sm"
                onClick={() => setEditing(true)}
              >
                Change guild
              </Button>
            </div>
          )}
          {current === 0 ? (
            <GuildSetupForm
              state={progressState}
              fields={guildSteps}
              editing={editing && guildComplete}
              onClose={() => setEditing(false)}
            />
          ) : current === 1 ? (
            <SyncStatusCard
              progress={progress}
              status={{ label: syncLabels[progress.sync_status] }}
              busy={pendingAction !== null}
              job={job}
              latestJobStatus={latestJobStatus}
              jobRelative={jobRelative}
              lastSyncRelative={lastSyncRelative}
              syncMetaStatus={syncMeta?.status ?? null}
              guildComplete={guildComplete}
              syncComplete={syncComplete}
              mode={mode}
              pendingSync={pendingAction === 'sync'}
              onStartSync={startSync}
              apiKeyRequired={syncKeyRequired}
              apiKeyValue={syncApiKey}
              onApiKeyChange={handleSyncApiKeyChange}
            />
          ) : (
            <ProfileClaimCard
              progress={progress}
              status={{ label: 'Verifying player' }}
              profileComplete={profileComplete}
              guildComplete={guildComplete}
              syncComplete={syncComplete}
              guildAwaitingFirstClaim={awaitingFirstClaim}
              canSelfClaimSeat={selfClaimSeat}
              seatClaimed={seatClaimed}
              onSeatClaimed={markSeatClaimed}
              pending={pendingAction !== null}
              onClaimPending={(busy) => setPendingAction(busy ? 'claim' : null)}
            />
          )}
          {current > 1 &&
            (job || syncMeta || progress.sync_status === 'complete') && (
              <details className="rounded-xl border border-(--card-border) bg-(--card-bg) px-3 text-sm">
                <summary className="min-h-11 cursor-pointer rounded-md py-3 font-semibold">
                  Sync details
                </summary>
                <div className="space-y-1 pb-3 wrap-anywhere text-secondary-wh40k">
                  <p>
                    {progress.sync_status === 'not_required'
                      ? 'Your roster was already available.'
                      : new Intl.NumberFormat('en-US').format(
                          progress.sync_records_synced
                        ) + ' records synced'}
                  </p>
                  {syncMeta?.last_sync && (
                    <p>Last sync: {lastSyncRelative ?? '—'}</p>
                  )}
                  {job && (
                    <p>
                      Latest import · {latestJobStatus} · Attempts{' '}
                      {job.attempts}/{job.max_attempts}
                    </p>
                  )}
                  {jobRelative && <p>Updated {jobRelative}</p>}
                </div>
              </details>
            )}
        </div>
      </div>
      {isLeader && (
        <details
          onToggle={(event) => setClusterOpen(event.currentTarget.open)}
          className="group rounded-xl border border-(--card-border) bg-(--card-bg)"
        >
          <summary className="flex min-h-14 cursor-pointer list-none flex-wrap items-center gap-2 rounded-xl px-3 py-2 hover:bg-(--hover-bg)">
            <Network aria-hidden="true" className="size-5 text-(--accent)" />
            <span className="min-w-0 flex-1 font-semibold wrap-anywhere">
              {cluster?.display_name ||
                (checkCluster ? 'Your cluster' : 'Set up a cluster')}
            </span>
            <Chip
              className="text-xs"
              tone={checkCluster ? 'warn' : failedImports ? 'bad' : 'neutral'}
            >
              {checkCluster
                ? 'Check status'
                : cluster
                  ? clusterGuilds.length +
                    (clusterGuilds.length === 1 ? ' guild' : ' guilds') +
                    (failedImports ? ' · ' + failedImports + ' failed' : '')
                  : 'Optional'}
            </Chip>
            <span aria-hidden="true" className="text-lg group-open:hidden">
              +
            </span>
            <span
              aria-hidden="true"
              className="hidden text-lg group-open:block"
            >
              −
            </span>
          </summary>
          {clusterOpen && (
            <ClusterOnboardingCard
              cluster={cluster}
              clusterGuilds={clusterGuilds}
              issue={refreshFailed ? 'refresh' : clusterIssue}
              watching={importing}
              error={clusterError}
              clusterForm={clusterForm}
              setClusterForm={setClusterForm}
              clusterGuildForm={clusterGuildForm}
              setClusterGuildForm={setClusterGuildForm}
              pendingAction={pendingAction}
              clusterRequeueTarget={clusterRequeueTarget}
              onRefresh={() => refreshProgress(true)}
              onCreateCluster={handleCreateCluster}
              onAddGuild={handleAddClusterGuild}
              onRequeueGuild={handleRequeueClusterGuild}
            />
          )}
        </details>
      )}
    </div>
  )
}
