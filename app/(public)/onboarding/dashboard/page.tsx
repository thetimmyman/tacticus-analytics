import { redirect } from 'next/navigation'
import { readSetupCluster } from '@/app/lib/onboarding/cluster-progress'
import { serviceDb } from '@/app/lib/db'
import { getOrCreateOnboardingProgress } from '@/app/lib/onboarding/progress'
import { applyLinkedProfileToProgress } from '@/app/lib/onboarding/linked-profile-progress'
import { fetchLatestJobForGuild } from '@/app/lib/onboarding/jobs'
import { resolveOnboardingMembershipState } from '@/app/lib/onboarding/membership-state'
import {
  hasGuildRegistrationReceipt,
  isGuildAwaitingFirstClaim
} from '@/app/lib/onboarding/first-claim'
import type {
  OnboardingProgress,
  OnboardingJob
} from '@tacticus/app-core/onboarding.types'
import OnboardingDashboardClient from '@/app/(public)/onboarding/dashboard/OnboardingDashboardClient'
import { createComponentLogger } from '@/app/lib/logging/client'
import { createPageMetadata } from '@/app/lib/metadata'
import { requireAuthAllowInactive } from '@/app/lib/auth'

export const dynamic = 'force-dynamic'
export const revalidate = 0

export const metadata = createPageMetadata({
  title: 'Onboarding Dashboard',
  description:
    'Track onboarding progress, guild setup, data sync status, and profile completion for new Tacticus Analytics users.',
  path: '/onboarding/dashboard'
})

const logger = createComponentLogger('onboarding.dashboard.page')

interface OnboardingProfile {
  role: string | null
  onboarding_complete: boolean | null
  onboarding_role_intent: string | null
  guild_code: string | null
  cluster_code: string | null
  display_name: string | null
}

type SyncStatusMeta = {
  guild_code: string
  status: string | null
  queue_status: string | null
  records_synced: number | null
  last_sync: string | null
  full_sync_success: boolean | null
  updated_at: string | null
}

export default async function OnboardingDashboardPage() {
  const user = await requireAuthAllowInactive()

  const serviceSupabase = serviceDb()
  const membershipState = await resolveOnboardingMembershipState(
    serviceSupabase,
    user.id
  )

  // Service authority is used past this point; lookup errors fail closed.
  if (membershipState === 'inactive') {
    redirect('/home')
  }
  if (membershipState === 'error') {
    redirect('/auth/error?error=membership_lookup_failed')
  }

  let progress: OnboardingProgress | null = null
  try {
    progress = await getOrCreateOnboardingProgress(serviceSupabase, user.id)
  } catch (error) {
    logger.error(
      { err: error },
      '[OnboardingDashboard] Failed to load progress'
    )
  }

  if (!progress) {
    redirect('/auth/error?error=onboarding_progress_missing')
  }

  let profile: OnboardingProfile | null = null
  try {
    const { data: playerRow } = await serviceSupabase
      .from('player_mapping')
      .select('player_id, role, guild_code, display_name, cluster_code')
      .eq('user_id', user.id)
      .eq('is_current', true)
      .maybeSingle()

    if (playerRow) {
      const pr = playerRow as Record<string, unknown>
      progress = applyLinkedProfileToProgress(progress, {
        guild_code: (pr.guild_code as string) ?? null,
        player_id: (pr.player_id as string) ?? null,
        display_name: (pr.display_name as string) ?? null
      })
      const effectiveOnboardingComplete =
        progress.guild_status === 'complete' &&
        (progress.sync_status === 'complete' ||
          progress.sync_status === 'not_required') &&
        progress.profile_status === 'complete'
      profile = {
        role: (pr.role as string) ?? null,
        onboarding_complete: effectiveOnboardingComplete ? true : null,
        onboarding_role_intent: progress.role_intent ?? null,
        guild_code: (pr.guild_code as string) ?? null,
        cluster_code: (pr.cluster_code as string) ?? null,
        display_name: (pr.display_name as string) ?? null
      }
    }
  } catch (error) {
    logger.warn(
      { error: error },
      '[OnboardingDashboard] Failed to load profile row'
    )
  }

  let syncStatus: SyncStatusMeta | null = null
  let latestJob: OnboardingJob | null = null

  if (progress?.guild_code) {
    try {
      const { data: syncRow, error: syncError } = await serviceSupabase
        .from('guild_sync_status')
        .select(
          'guild_code, status, queue_status, records_synced, last_sync, full_sync_success, updated_at'
        )
        .eq('guild_code', progress.guild_code)
        .maybeSingle()

      if (syncError) {
        logger.warn(
          { syncError: syncError },
          '[OnboardingDashboard] Failed to load sync status'
        )
      } else if (syncRow) {
        syncStatus = syncRow as unknown as SyncStatusMeta
      }

      latestJob = await fetchLatestJobForGuild(
        serviceSupabase,
        progress.guild_code
      )
    } catch (syncMetaError) {
      logger.warn(
        { syncMetaError: syncMetaError },
        '[OnboardingDashboard] Sync meta retrieval failed'
      )
    }
  }

  const setupCluster =
    progress.role_intent === 'leader'
      ? await readSetupCluster(serviceSupabase, user.id, profile?.cluster_code)
      : null

  // Shared with GET /api/onboarding/progress so first render and refreshes agree.
  const guildAwaitingFirstClaim = await isGuildAwaitingFirstClaim(
    serviceSupabase,
    progress.guild_code,
    user.id
  )
  // The seat route also requires this account's own guild-scoped registration receipt.
  const canSelfClaimSeat =
    guildAwaitingFirstClaim &&
    (await hasGuildRegistrationReceipt(
      serviceSupabase,
      user.id,
      progress.guild_code
    ))

  return (
    <OnboardingDashboardClient
      guildAwaitingFirstClaim={guildAwaitingFirstClaim}
      canSelfClaimSeat={canSelfClaimSeat}
      user={{
        id: user.id,
        email: user.email || '',
        displayName: profile?.display_name || null
      }}
      initialProgress={progress}
      initialSyncStatus={syncStatus}
      initialJob={latestJob}
      initialCluster={setupCluster?.cluster ?? null}
      initialClusterGuilds={setupCluster?.clusterGuilds ?? []}
      initialClusterIssue={setupCluster?.clusterIssue ?? null}
    />
  )
}
