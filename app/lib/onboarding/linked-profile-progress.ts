import type { OnboardingProgress } from '@tacticus/app-core/onboarding.types'

export interface LinkedPlayerMappingSummary {
  guild_code?: string | null
  player_id?: string | null
  display_name?: string | null
}

/**
 * Reflects a current same-guild player_mapping onto onboarding progress so
 * already-linked accounts skip the first-leader seat claim step (which rejects
 * with ALREADY_LINKED).
 */
export function applyLinkedProfileToProgress(
  progress: OnboardingProgress,
  linkedMapping: LinkedPlayerMappingSummary | null | undefined
): OnboardingProgress {
  if (
    progress.guild_status !== 'complete' ||
    !progress.guild_code ||
    progress.profile_status === 'complete' ||
    !linkedMapping?.guild_code ||
    linkedMapping.guild_code !== progress.guild_code
  ) {
    return progress
  }

  return {
    ...progress,
    profile_status: 'complete',
    player_id: progress.player_id ?? linkedMapping.player_id ?? null,
    player_name: progress.player_name ?? linkedMapping.display_name ?? null
  }
}
