import { notFound } from 'next/navigation'
import { db } from '@/app/lib/db'
import { getRoleDisplayName } from '@/app/lib/auth/permissions'
import { formatGuildDisplayLabel, isGuildUuid } from '@/app/lib/format/guild'
import { labelForMember } from '@/app/lib/member-labels-server'
import { MemberProfile, MemberUnavailable } from './MemberProfile'

export const metadata = { title: 'Member profile' }
const profileId =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

async function guildName(
  client: Awaited<ReturnType<typeof db>>,
  code: string | null
) {
  if (!code) return 'No guild listed'
  const fallback = isGuildUuid(code)
    ? 'Name unavailable'
    : formatGuildDisplayLabel(null, code)
  try {
    const { data, error } = await client
      .from('guild_config')
      .select('display_name,guild_tag,guild_code')
      .eq('guild_code', code)
      .maybeSingle()
    return error || !data ? fallback : formatGuildDisplayLabel(data, code)
  } catch {
    return fallback
  }
}

export default async function ProfilePage({
  params
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  if (!profileId.test(id)) notFound()
  const client = await db()
  const { data, error } = await client.rpc('get_scoped_player_profile', {
    p_user_id: id
  })
  if (error) {
    if (error.code === '42501') notFound()
    return <MemberUnavailable retry />
  }
  const profile = data?.[0]
  if (!profile?.is_current) notFound()
  const [memberName, guild] = await Promise.all([
    labelForMember(profile.display_name),
    guildName(client, profile.guild_code)
  ])
  return (
    <MemberProfile
      name={memberName || 'Unnamed member'}
      guild={guild}
      role={profile.role === 'demo' ? 'Demo' : getRoleDisplayName(profile.role)}
      cluster={isGuildUuid(profile.cluster_code) ? null : profile.cluster_code}
      lastSync={profile.last_sync_at}
    />
  )
}
