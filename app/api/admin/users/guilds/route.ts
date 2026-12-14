import { completeRows } from '@/app/lib/analytics/complete-rows'
import { withAdminGuards } from '@/app/api/admin/_lib/with-admin-guards'
import { NextResponse } from 'next/server'
import { serviceDb } from '@/app/lib/db'
import { createComponentLogger } from '@/app/lib/logging'
import { Errors } from '@/app/lib/errors/AppError'

const logger = createComponentLogger('api.admin.users.guilds')

export const GET = withAdminGuards({ guard: 'app-admin' }, async () => {
  const supabase = serviceDb()

  const { data: guilds, error } = await supabase
    .from('guild_config')
    .select('guild_code, display_name, cluster_code')
    .eq('auto_sync_enabled', true)
    .order('display_name', { ascending: true })

  if (error) {
    logger.error({ err: error }, 'Sync-enabled guild list query failed')
    throw Errors.internal('Failed to load guilds')
  }

  const guildCodes = (guilds || []).map((g) => g.guild_code)

  if (!guildCodes.length) return NextResponse.json({ guilds: [] })
  const counts = new Map<
    string,
    { member_count: number; accounts_count: number }
  >()
  try {
    const members = await completeRows(
      (from, to) =>
        supabase
          .from('player_mapping')
          .select('id,guild_code,user_id', { count: 'exact' })
          .in('guild_code', guildCodes)
          .eq('is_current', true)
          .order('id')
          .range(from, to),
      (row) => row.id
    )
    for (const member of members) {
      if (!member.guild_code) continue
      const row = counts.get(member.guild_code) ?? {
        member_count: 0,
        accounts_count: 0
      }
      row.member_count++
      if (member.user_id) row.accounts_count++
      counts.set(member.guild_code, row)
    }
    for (const code of guildCodes)
      if (!counts.has(code))
        counts.set(code, { member_count: 0, accounts_count: 0 })
  } catch {
    // The directory can still use the guild names. Unknown counts must
    // never be mistaken for a guild with no accounts.
    logger.warn('Guild membership counts unavailable')
  }

  const result = (guilds ?? []).map((g) => ({
    guild_code: g.guild_code,
    guild_name: g.display_name,
    cluster_code: g.cluster_code,
    ...(counts.get(g.guild_code) ?? {
      member_count: null,
      accounts_count: null
    })
  }))
  return NextResponse.json({ guilds: result })
})
