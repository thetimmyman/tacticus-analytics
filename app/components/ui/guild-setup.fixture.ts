import type {
  OnboardingProgress,
  OnboardingJob
} from '@tacticus/app-core/onboarding.types'
import type { OnboardingDashboardProps } from '@/app/(public)/onboarding/dashboard/onboarding-dashboard-types'

const time = '2026-04-02T12:20:00Z'
export function setupExample(
  overrides: Partial<OnboardingProgress> = {}
): OnboardingDashboardProps {
  const initialProgress: OnboardingProgress = {
    user_id: 'sample-account',
    guild_attempt_generation: 1,
    guild_mode: 'existing_guild',
    role_intent: 'member',
    guild_status: 'not_started',
    guild_code: null,
    guild_name: null,
    guild_error_message: null,
    guild_can_retry: true,
    guild_lock_expires_at: null,
    sync_status: 'not_required',
    sync_progress: 0,
    sync_records_synced: 0,
    sync_error_message: null,
    sync_can_retry: true,
    profile_status: 'not_started',
    player_id: null,
    player_name: null,
    profile_error_message: null,
    profile_can_retry: true,
    created_at: time,
    updated_at: time,
    ...overrides
  }
  return {
    user: {
      id: 'sample-account',
      email: 'player@example.invalid',
      displayName: null
    },
    initialProgress,
    initialJob: null,
    initialSyncStatus: null,
    initialCluster: null,
    initialClusterGuilds: []
  }
}

export const sampleGuild = {
  guild_status: 'complete',
  guild_code: 'SAMPLE',
  guild_name: 'Example Chapter'
} as const
export function setupJob(
  status: OnboardingJob['status'],
  code = 'SAMPLE'
): OnboardingJob {
  return {
    id: 'import-sample-' + code,
    user_id: 'sample-account',
    guild_code: code,
    cluster_code: null,
    job_type: 'guild_initial_sync',
    status,
    attempts: 1,
    max_attempts: 3,
    payload: null,
    result: null,
    error_message:
      status === 'failed' ? 'The game did not respond in time.' : null,
    last_error_at: null,
    created_at: time,
    started_at: status === 'queued' ? null : time,
    completed_at: status === 'completed' ? time : null,
    updated_at: time
  }
}
