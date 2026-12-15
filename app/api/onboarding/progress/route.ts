import { NextResponse } from 'next/server'
import { db, serviceDb } from '@/app/lib/db'
import { CURRENT_USER_PLAYER_MAPPING } from '@/app/lib/player-mapping-relations'
import { GuildConfigService } from '@/app/lib/services/guild-config-service'
import { createComponentLogger } from '@/app/lib/logging'
const logger = createComponentLogger('api.onboarding.progress')
import { readSetupCluster } from '@/app/lib/onboarding/cluster-progress'
import { getOrCreateOnboardingProgress } from '@/app/lib/onboarding/progress'
import { fetchLatestJobForGuild } from '@/app/lib/onboarding/jobs'
import type { OnboardingJob } from '@tacticus/app-core/onboarding.types'
import { withErrorHandler } from '@/app/lib/middleware/errorHandler'
import { Errors, rethrowIfAppError } from '@/app/lib/errors/AppError'
import { requireSessionUser } from '@/app/lib/api/session-user'
import { sanitizeInactiveOnboardingProgress } from '@/app/lib/onboarding/inactive-progress'
import { applyLinkedProfileToProgress } from '@/app/lib/onboarding/linked-profile-progress'
import { resolveOnboardingMembershipState } from '@/app/lib/onboarding/membership-state'
import {
  hasGuildRegistrationReceipt,
  isGuildAwaitingFirstClaim
} from '@/app/lib/onboarding/first-claim'

export const GET = withErrorHandler(async () => {
  try {
    const supabase = await db()
    const user = await requireSessionUser(supabase, () =>
      Errors.fromResponse(401, { error: 'Unauthorized' })
    )
    const serviceSupabase = serviceDb()
    const membershipState = await resolveOnboardingMembershipState(
      serviceSupabase,
      user.id
    )

    if (membershipState === 'error') {
      throw Errors.fromResponse(503, {
        error: 'Unable to determine membership'
      })
    }

    const persistedProgress = await getOrCreateOnboardingProgress(
      supabase,
      user.id
    )

    if (!persistedProgress) {
      throw Errors.fromResponse(500, {
        error: 'Unable to load onboarding progress'
      })
    }

    const sanitizedProgress = sanitizeInactiveOnboardingProgress(
      persistedProgress,
      membershipState
    )

    const { data: playerMapping } = await supabase
      .from(CURRENT_USER_PLAYER_MAPPING)
      .select('player_id, display_name, guild_code, role, user_id, is_current')
      .eq('user_id', user.id)
      .eq('is_current', true)
      .maybeSingle()

    const progress = applyLinkedProfileToProgress(
      sanitizedProgress,
      playerMapping
    )

    let clusterCode: string | null = null
    if (playerMapping?.guild_code) {
      const guildConfig = await GuildConfigService.getBasic(
        serviceSupabase,
        playerMapping.guild_code
      )
      clusterCode = guildConfig?.cluster_code ?? null
    }

    const profile = playerMapping
      ? {
          user_id: playerMapping.user_id,
          role: playerMapping.role,
          onboarding_complete: !!playerMapping.user_id,
          guild_code: playerMapping.guild_code,
          display_name: playerMapping.display_name,
          cluster_code: clusterCode
        }
      : null

    type SyncStatusMeta = {
      guild_code: string
      status: string | null
      queue_status: string | null
      records_synced: number | null
      last_sync: string | null
      full_sync_success: boolean | null
      updated_at: string | null
    }

    let syncMeta: SyncStatusMeta | null = null
    let latestJob: OnboardingJob | null = null

    try {
      if (progress.guild_code) {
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
            'Onboarding sync status lookup failed'
          )
        } else if (syncRow) {
          syncMeta = {
            guild_code: syncRow.guild_code,
            status: syncRow.status,
            queue_status: syncRow.queue_status,
            records_synced: syncRow.records_synced,
            last_sync: syncRow.last_sync,
            full_sync_success: syncRow.full_sync_success,
            updated_at: syncRow.updated_at
          }
        }

        latestJob = await fetchLatestJobForGuild(
          serviceSupabase,
          progress.guild_code
        )
      }
    } catch (syncMetaError) {
      logger.warn(
        { syncMetaError: syncMetaError },
        'Onboarding sync meta retrieval failed'
      )
    }

    const setupCluster =
      membershipState !== 'inactive' && progress.role_intent === 'leader'
        ? await readSetupCluster(
            serviceSupabase,
            user.id,
            profile?.cluster_code
          )
        : null

    // RLS hides an unjoined guild's roster from the dashboard, so compute it here.
    const guildAwaitingFirstClaim = await isGuildAwaitingFirstClaim(
      serviceSupabase,
      progress.guild_code,
      user.id
    )
    // The seat route also requires this account's own guild-scoped registration receipt.
    const canSelfClaimSeat =
      guildAwaitingFirstClaim === true &&
      (await hasGuildRegistrationReceipt(
        serviceSupabase,
        user.id,
        progress.guild_code
      ))

    return NextResponse.json({
      progress,
      profile: profile || null,
      syncStatus: syncMeta,
      job: latestJob,
      cluster: setupCluster?.cluster ?? null,
      clusterGuilds: setupCluster?.clusterGuilds ?? [],
      clusterIssue: setupCluster?.clusterIssue ?? null,
      guildAwaitingFirstClaim,
      canSelfClaimSeat
    })
  } catch (error) {
    rethrowIfAppError(error)
    logger.error({ err: error }, 'Onboarding progress fetch failed')
    throw Errors.fromResponse(500, { error: 'Internal server error' })
  }
})
