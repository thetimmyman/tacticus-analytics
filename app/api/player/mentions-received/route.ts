import { completeRows } from '@/app/lib/analytics/complete-rows'
import { NextResponse } from 'next/server'
import { db } from '@/app/lib/db'
import { CURRENT_USER_PLAYER_MAPPING } from '@/app/lib/player-mapping-relations'
import { requireSessionUser } from '@/app/lib/api/session-user'
import { withErrorHandler } from '@/app/lib/middleware/errorHandler'
import { Errors } from '@/app/lib/errors/AppError'

export const dynamic = 'force-dynamic'

export const GET = withErrorHandler(async () => {
  const supabase = await db()

  const user = await requireSessionUser(supabase, () =>
    Errors.unauthorized('Authentication required')
  )

  const unavailable = () => Errors.fetchFailed('Role mentions unavailable')
  const { data: mapping, error: mappingError } = await supabase
    .from(CURRENT_USER_PLAYER_MAPPING)
    .select('guild_code, primary_team, secondary_team, tertiary_team')
    .eq('user_id', user.id)
    .eq('is_current', true)
    .maybeSingle()
  if (mappingError) throw unavailable()
  const guild = mapping?.guild_code
  if (!guild || !mapping)
    return NextResponse.json({ mentions: [], reason: 'no-guild' })

  // Role mappings use catalogue names, while memberships store catalogue IDs.
  // Ranked preferences still take precedence over team memberships.
  const names = [
    mapping.primary_team,
    mapping.secondary_team,
    mapping.tertiary_team
  ].filter((name): name is string => !!name)
  if (!names.length) {
    const { data: roles, error } = await supabase
      .from('player_meta_roles')
      .select('meta_team_id')
      .eq('user_id', user.id)
    if (error || !roles) throw unavailable()
    const ids = [
      ...new Set(roles.map((role) => role.meta_team_id).filter(Boolean))
    ]
    if (ids.length) {
      const { data: teams, error: catalogError } = await supabase
        .from('meta_teams')
        .select('team_name')
        .in('id', ids)
      if (catalogError || !teams) throw unavailable()
      names.push(...teams.map((team) => team.team_name).filter(Boolean))
    }
  }
  if (!names.length)
    return NextResponse.json({ mentions: [], reason: 'no-teams' })

  const { data: mappings, error } = await supabase
    .from('herald_meta_role_mapping')
    .select('discord_role_id, display_label, meta_team_slug')
    .eq('guild_code', guild)
    .eq('enabled', true)
    .in('meta_team_slug', names)
  if (error || !mappings) throw unavailable()
  const labels = new Map<string, Set<string>>()
  for (const row of mappings) {
    if (!row.display_label || !row.discord_role_id) continue
    const roles = labels.get(row.display_label) ?? new Set<string>()
    roles.add(row.discord_role_id)
    labels.set(row.display_label, roles)
  }
  if (!labels.size)
    return NextResponse.json({ mentions: [], reason: 'no-mapping' })

  const start = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString()
  // Keep the member's existing visibility. No visible history cannot be
  // interpreted as a measured zero for every role.
  const logs = await completeRows(
    (from, to) =>
      supabase
        .from('discord_webhook_logs')
        .select('id,mentioned_roles', { count: 'exact' })
        .eq('guild_code', guild)
        .eq('status', 'delivered')
        .eq('suppressed_by_master_toggle', false)
        .eq('manual_override', false)
        .gte('created_at', start)
        .not('mentioned_roles', 'is', null)
        .order('id')
        .range(from, to),
    (log) => log.id
  ).catch(() => {
    throw unavailable()
  })
  if (!logs.length)
    return NextResponse.json({ mentions: [], reason: 'no-history' })

  // A post mentioning several role IDs for one display label counts once.
  const mentions = Array.from(labels, ([role, ids]) => {
    let count = 0
    for (const log of logs) {
      if (
        Array.isArray(log.mentioned_roles) &&
        log.mentioned_roles.some((id) => typeof id === 'string' && ids.has(id))
      )
        count++
    }
    return { role, count }
  }).sort((a, b) => b.count - a.count || a.role.localeCompare(b.role, 'en'))
  return NextResponse.json({ mentions })
})
