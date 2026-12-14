import { NextResponse } from 'next/server'
import { db } from '@/app/lib/db'
import { completeRows } from '@/app/lib/analytics/complete-rows'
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

  const { data: mapping, error } = await supabase
    .from(CURRENT_USER_PLAYER_MAPPING)
    .select('player_id')
    .eq('user_id', user.id)
    .eq('is_current', true)
    .maybeSingle()
  if (error) throw Errors.fetchFailed('Lifetime activity unavailable')
  const player = mapping?.player_id
  if (!player) {
    return NextResponse.json({
      linked: false,
      seasonsParticipated: 0,
      lordsFelled: 0,
      bestDamage: null,
      submissionCount: 0,
      guildWarsParticipated: 0
    })
  }

  // Derive the four raid facts from the same rows. The previous separate
  // totals and top hit could disagree with a truncated list of seasons.
  const [raids, wars] = await Promise.all([
    completeRows(
      (from, to) =>
        supabase
          .from('EOT_GR_data')
          .select('id,Season,remainingHp,damageDealt,Name', { count: 'exact' })
          .eq('userId', player)
          .order('id')
          .range(from, to),
      (row) => row.id
    ),
    completeRows(
      (from, to) =>
        supabase
          .from('guild_war_player_attempts')
          .select('id,war_id', { count: 'exact' })
          .eq('player_id', player)
          .order('id')
          .range(from, to),
      (row) => row.id
    )
  ]).catch(() => {
    throw Errors.fetchFailed('Lifetime activity unavailable')
  })

  const seasons = new Set<string>()
  let lordsFelled = 0
  let bestDamage: { damage: number; bossName: string | null } | null = null
  for (const row of raids) {
    if (row.Season != null) seasons.add(row.Season)
    if (row.remainingHp === 0) lordsFelled++
    if (
      row.damageDealt != null &&
      (!bestDamage || row.damageDealt > bestDamage.damage)
    ) {
      bestDamage = { damage: row.damageDealt, bossName: row.Name }
    }
  }
  return NextResponse.json({
    seasonsParticipated: seasons.size,
    lordsFelled,
    bestDamage,
    submissionCount: raids.length,
    guildWarsParticipated: new Set(wars.map((row) => row.war_id)).size
  })
})
