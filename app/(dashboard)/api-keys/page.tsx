import { getRuntimeProfile } from '@tacticus/app-core/runtime-profile'
import { DesktopCredentialGuide } from '@/app/components/navigation/DesktopCredentialGuide'
import { requireRole } from '@/app/lib/auth'
import { db } from '@/app/lib/db'
import { createPageMetadata } from '@/app/lib/metadata'
import { GuildConnection } from './GuildConnection'
import { GuildConnectionUnavailable } from './ApiKeyManagementClient'
import type { GuildConfig } from './connection'

export const metadata = createPageMetadata({
  title: 'Guild API key',
  description:
    'Manage the guild API key connection used for roster sync, raid data, and operational analytics.',
  path: '/api-keys'
})

export default async function ApiKeyManagementPage() {
  if (getRuntimeProfile() === 'desktop') return <DesktopCredentialGuide />
  // Any guild member may use this console (updating the key fixes a lagging roster sync).
  // Save/Replace need own-guild membership; Remove stays officer+ as it disables auto_sync.
  const { profile } = await requireRole('member')
  const supabase = await db()

  const { data: guildConfig, error } = await supabase
    .from('guild_config')
    .select(
      'id, guild_code, display_name, api_key_is_valid, enabled, api_key_last_validated, auto_sync_enabled, last_successful_sync'
    )
    .eq('guild_code', profile.guild_code ?? '')
    .single()

  if (error || !guildConfig) return <GuildConnectionUnavailable />

  // Presence and validation are separate. When no explicit presence is
  // available, a missing check alone can't tell us the key was removed.
  const { data: keyInfo } = await supabase
    .rpc('get_guild_api_key_info', { p_guild_code: profile.guild_code ?? '' })
    .maybeSingle()
  const config: GuildConfig = {
    ...guildConfig,
    has_api_key:
      keyInfo?.has_api_key ??
      (guildConfig.api_key_is_valid == null ? null : true)
  }

  // Mirrors requireGuildCredentialAuthority (lowercase-only) so members never see a Remove that 403s.
  const canRemove = profile.role === 'officer' || profile.role === 'leader'

  return (
    <GuildConnection
      key={guildConfig.guild_code}
      initialConfig={config}
      canRemove={canRemove}
    />
  )
}
