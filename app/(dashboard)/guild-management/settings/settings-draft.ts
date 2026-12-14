import { DEFAULT_OBFUSCATION_PERCENT } from '@tacticus/app-core/privacy'
import type {
  GuildSettingsRecord,
  UpdateGuildSettingsInput
} from '@/app/lib/services/guild-settings-service'

/** Only the fields saved together by the guild settings form. */
export function loadDraft(saved: GuildSettingsRecord) {
  return {
    tagline: saved.tagline ?? '',
    description: saved.description ?? '',
    website: saved.social_links?.website ?? '',
    twitter: saved.social_links?.twitter ?? '',
    discordInvite: saved.social_links?.discord ?? '',
    enabled: saved.enabled ?? false,
    privacy: [...(saved.explore_privacy_mode ?? ['public'])],
    obfuscation:
      saved.explore_obfuscation_percent ?? DEFAULT_OBFUSCATION_PERCENT
  }
}
export type GuildDraft = ReturnType<typeof loadDraft>
export function changedSections(
  config: GuildSettingsRecord,
  draft: GuildDraft
) {
  const saved = loadDraft(config)
  const changed: ('identity' | 'privacy' | 'danger')[] = []
  const fields = [
    'tagline',
    'description',
    'website',
    'twitter',
    'discordInvite'
  ] as const
  if (fields.some((name) => saved[name] !== draft[name]))
    changed.push('identity')
  if (
    draft.obfuscation !== saved.obfuscation ||
    draft.privacy.length !== saved.privacy.length ||
    saved.privacy.some((flag) => !draft.privacy.includes(flag))
  )
    changed.push('privacy')
  if (draft.enabled !== saved.enabled) changed.push('danger')
  return changed
}
export function saveInput(
  config: GuildSettingsRecord,
  draft: GuildDraft
): UpdateGuildSettingsInput {
  return {
    guildCode: config.guild_code,
    enabled: draft.enabled,
    tokenOffenderThreshold: config.token_offender_threshold ?? 0,
    tokenAbuserThreshold: config.token_abuser_threshold ?? 0,
    primaryAssignmentTokens: config.primary_assignment_tokens ?? 3,
    secondaryAssignmentTokens: config.secondary_assignment_tokens ?? 2,
    tagline: draft.tagline || null,
    description: draft.description || null,
    logoUrl: config.logo_url || null,
    timezone: config.timezone ?? 'UTC',
    themePreset: config.theme_preset ?? 'default',
    previousThemePreset: config.theme_preset,
    socialLinks: {
      discord: draft.discordInvite || null,
      website: draft.website || null,
      twitter: draft.twitter || null
    },
    explorePrivacyMode: [...draft.privacy],
    exploreObfuscationPercent: draft.obfuscation
  }
}
