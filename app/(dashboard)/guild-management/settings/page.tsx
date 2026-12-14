import { requireRole } from '@/app/lib/auth'
import GuildSettingsClient from './GuildSettingsClient'
import {
  fetchGuildSettings,
  createDefaultGuildSettings
} from '@/app/lib/services/guild-settings-service'
import { checkFeatureAccess } from '@/app/lib/services/feature-release-service'
import Link from 'next/link'
import { createPageMetadata } from '@/app/lib/metadata'
import { createComponentLogger } from '@/app/lib/logging'

const logger = createComponentLogger('guild-management.settings')

export const metadata = createPageMetadata({
  title: 'Guild Settings',
  description:
    'Configure guild identity, privacy, integrations, and raid management settings.',
  path: '/guild-management/settings'
})

export default async function GuildSettingsPage({
  searchParams
}: {
  searchParams: Promise<{ from?: string | string[] }>
}) {
  const { user, profile } = await requireRole('officer') // Officers can edit guild settings
  const fromThemeEditor = (await searchParams).from === 'theme'
  const proactiveTokenManagementAccess = await checkFeatureAccess(
    user.id,
    'proactive_token_management'
  )

  let guildConfig

  try {
    guildConfig = await fetchGuildSettings(profile.guild_code ?? '')
  } catch (error) {
    logger.error(
      {
        guildCode: profile.guild_code,
        err: error,
        userId: user.id
      },
      'Guild settings fetch failed'
    )

    if (
      error instanceof Error &&
      error.message.includes('not found in database')
    ) {
      try {
        const guildName =
          (profile as { guild_name?: string | null }).guild_name ??
          profile.guild_code
        guildConfig = await createDefaultGuildSettings(
          profile.guild_code ?? '',
          guildName ?? ''
        )
      } catch (createError) {
        logger.error({ err: createError }, 'Failed to create guild settings')
        return <GuildSettingsError />
      }
    } else return <GuildSettingsError />
  }

  return (
    <div className="w-full">
      <GuildSettingsClient
        initialConfig={guildConfig}
        fromThemeEditor={fromThemeEditor}
        userRole={profile.role}
        currentUserDisplayName={profile.display_name ?? null}
        isAppAdmin={profile.is_app_admin === true}
        proactiveTokenManagementEnabled={
          proactiveTokenManagementAccess.has_access
        }
      />
    </div>
  )
}

function GuildSettingsError() {
  return (
    <section className="rounded-xl border border-(--card-border) bg-(--card-bg) p-(--kit-pad) text-primary-wh40k">
      <h1 className="text-xl font-semibold">Guild settings unavailable</h1>
      <p role="alert" className="my-2 text-sm text-secondary-wh40k">
        We couldn’t load your guild configuration. Try again or contact support
        if this continues.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <a
          href="/guild-settings"
          className="inline-flex min-h-11 items-center rounded-lg bg-accent-wh40k px-4 text-sm font-semibold text-on-accent-wh40k"
        >
          Try again
        </a>
        <Link
          href="/home"
          className="inline-flex min-h-11 items-center px-2 text-sm underline"
        >
          Back home
        </Link>
      </div>
    </section>
  )
}
