import { PersonalProfile } from './PersonalProfile'
import { getRuntimeProfile } from '@tacticus/app-core/runtime-profile'
import { ProfileOverview } from './ProfileOverview'
import { allThemes } from '@/app/lib/themes/definitions'
import { requireAuth } from '@/app/lib/auth'
import { labelForMember } from '@/app/lib/member-labels-server'
import { db } from '@/app/lib/db'
import {
  getUserAvatar,
  resolveAvatarFrameMap,
  resolvePlayerAvatar
} from '@/app/lib/utils/avatar'
import { getRoleDisplayName } from '@/app/lib/auth/permissions'
import { CURRENT_USER_PLAYER_MAPPING } from '@/app/lib/player-mapping-relations'
import { featureFlags } from '@/app/lib/utils/feature-flags'
import { ReweaveLink } from './ReweaveLink'
import { formatGuildDisplayLabel } from '@/app/lib/format/guild'
import { createPageMetadata } from '@/app/lib/metadata'

export const metadata = createPageMetadata({
  title: 'Profile',
  description:
    'Review your Tacticus Analytics profile, linked accounts, guild identity, and personal settings.',
  path: '/profile'
})

interface ProfilePageProps {
  searchParams?: Promise<{
    linkRequired?: string
    redirectTo?: string
    season?: string | string[]
  }>
}

export default async function ProfilePage({ searchParams }: ProfilePageProps) {
  const desktopMode = getRuntimeProfile() === 'desktop'
  const resolvedSearchParams = searchParams ? await searchParams : undefined
  const season = resolvedSearchParams?.season
  const supabase = await db()
  const { user, profile } = await requireAuth(supabase)
  const { data: onboardingState, error: onboardingStateError } = desktopMode
    ? { data: null, error: null }
    : await supabase.rpc('get_my_onboarding_state')
  const hasApiKey =
    !onboardingStateError && onboardingState?.[0]?.api_key_configured === true
  // A key Tacticus keeps rejecting stays configured but stops syncing.
  const apiKeyValid =
    !onboardingStateError && onboardingState?.[0]?.api_key_valid === true

  const discordUsername = profile.discord_username || null
  const discordUserId = profile.discord_user_id || null
  const hasDiscordLinked = Boolean(discordUserId)
  const linkRequiredParam = resolvedSearchParams?.linkRequired
  const redirectAfterLinkParam = resolvedSearchParams?.redirectTo
  const linkRequired =
    !desktopMode &&
    linkRequiredParam === 'discord' &&
    featureFlags.requireDiscordLink &&
    !hasDiscordLinked
  const redirectAfterLink = redirectAfterLinkParam

  const displayName =
    profile.display_name || user.email?.split('@')[0] || 'User'
  // Display label only; the raw `displayName` stays the avatar seed / playerName key.
  const displayLabel = profile.display_name
    ? await labelForMember(profile.display_name)
    : displayName
  const guildCode = profile.guild_code || 'No Guild'
  const defaultAvatarUrl = getUserAvatar(displayName, guildCode, 100)

  // Friendly guild label (display_name → guild_tag → fallback), never the raw UUID.
  let guildDisplayLabel: string = profile.guild_code ? '' : 'No Guild'
  if (profile.guild_code) {
    try {
      const { data: guildConfig } = await supabase
        .from('guild_config')
        .select('display_name, guild_tag, guild_code')
        .eq('guild_code', profile.guild_code)
        .maybeSingle()
      guildDisplayLabel = formatGuildDisplayLabel(
        guildConfig ?? null,
        profile.guild_code
      )
    } catch {
      guildDisplayLabel = formatGuildDisplayLabel(null, profile.guild_code)
    }
  }

  let avatarUrl = defaultAvatarUrl
  if (user.id) {
    try {
      const { data: playerMapping } = await supabase
        .from(CURRENT_USER_PLAYER_MAPPING)
        .select('avatar_unit_id')
        .eq('user_id', user.id)
        .eq('is_current', true)
        .single()

      const avatarUnitId = playerMapping?.avatar_unit_id
      if (avatarUnitId) {
        const frameMap = await resolveAvatarFrameMap(supabase, avatarUnitId)

        // No datamine fallback: the <Image> has no onError, so a 404 would show a broken image.
        avatarUrl = resolvePlayerAvatar({
          avatarUnitId,
          playerName: displayName,
          guildCode,
          size: 100,
          frameMap,
          datamineFallback: false
        })
      }
    } catch {
      // Fall back to the default avatar.
    }
  }

  const theme = profile.theme_preference
  const label =
    theme === 'guild'
      ? 'Guild theme'
      : theme
        ? (allThemes[theme]?.name ?? theme)
        : null

  return (
    <PersonalProfile
      details={{
        displayLabel,
        avatarUrl,
        guildLabel:
          guildDisplayLabel || formatGuildDisplayLabel(null, guildCode),
        role: getRoleDisplayName(profile.role),
        email: user.email,
        local: desktopMode,
        discord: discordUsername,
        discordLinked: hasDiscordLinked,
        canLink: featureFlags.discordAuth,
        level: profile.player_level,
        power: profile.player_power,
        playerId: profile.player_id,
        active: profile.is_active,
        joined: profile.created_at,
        timezone: profile.timezone,
        shareUrl: profile.tacticus_share_url,
        theme: label,
        preferences: [
          profile.primary_team,
          profile.secondary_team,
          profile.tertiary_team
        ]
      }}
      userId={user.id}
      guildCode={profile.guild_code ?? null}
      theme={theme}
      linkRequired={linkRequired}
      googleAuth={featureFlags.googleAuth}
      returnTo={redirectAfterLink}
      overview={
        <ProfileOverview
          local={desktopMode}
          id="api-key"
          statsHref={
            ['member', 'officer', 'leader'].includes(
              profile.role?.toLowerCase() ?? ''
            )
              ? '/player-stats' +
                (typeof season === 'string' && season
                  ? '?season=' + encodeURIComponent(season)
                  : '')
              : undefined
          }
        >
          <ReweaveLink
            hasKey={hasApiKey}
            keyValid={apiKeyValid}
            unavailable={!!onboardingStateError || !onboardingState?.[0]}
            lastVerified={profile.api_key_last_verified ?? null}
          />
        </ProfileOverview>
      }
    />
  )
}
