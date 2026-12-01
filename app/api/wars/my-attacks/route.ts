import { NextRequest, NextResponse } from 'next/server'
import { requireActiveMembershipForApi } from '@/app/lib/auth'
import { db } from '@/app/lib/db'
import { Errors, rethrowIfAppError } from '@/app/lib/errors/AppError'
import { createComponentLogger } from '@/app/lib/logging'
import { apiSecurityMiddleware } from '@/app/lib/middleware/api-security-middleware'
import { withErrorHandler } from '@/app/lib/middleware/errorHandler'
import { checkFeatureAccess } from '@/app/lib/services/feature-release-service'
import {
  MY_ATTACK_COLUMNS,
  parseMyAttacksPaging,
  toMyAttack,
  type MyAttackRow,
  type MyAttacksPage
} from '@/app/lib/war/my-attacks'

const logger = createComponentLogger('api.wars.my-attacks')

export const dynamic = 'force-dynamic'

/**
 * The caller's own guild-war attacks, newest first.
 *
 * Scope comes only from the signed-in membership: the guild and player id are
 * read from the caller's current profile and never from the request. The reads
 * use the caller's own session, so the guild-scoped row policy on the war
 * tables applies as a second boundary.
 */
export const GET = withErrorHandler(async (request: NextRequest) => {
  const limited = await apiSecurityMiddleware(request)
  if (limited) return limited

  const { user, profile } = await requireActiveMembershipForApi()

  try {
    const access = await checkFeatureAccess(user.id, 'war_tracking')
    if (!access.has_access) {
      throw Errors.forbidden('War tracking is not available to this account')
    }

    const guildCode = profile.guild_code
    // Imported attacker ids are stored trimmed and lower-cased.
    const playerId = profile.player_id?.trim().toLowerCase()
    if (!guildCode || !playerId) {
      return NextResponse.json({
        linked: false,
        attacks: [],
        hasMore: false
      } satisfies MyAttacksPage)
    }

    const { offset, limit } = parseMyAttacksPaging(request.nextUrl.searchParams)
    const supabase = await db()

    // One extra row tells the client whether another page exists.
    const { data, error } = await supabase
      .from('guild_war_battles')
      .select(MY_ATTACK_COLUMNS)
      .eq('guild_code', guildCode)
      .eq('attacker_player_id', playerId)
      .eq('is_guild_member', true)
      .order('attempt_end_time', { ascending: false, nullsFirst: false })
      .order('id', { ascending: false })
      .range(offset, offset + limit)
    if (error) {
      logger.error({ error }, 'Failed to read own war attacks')
      throw Errors.database('Failed to load war attacks')
    }

    const fetched = (data ?? []) as unknown as MyAttackRow[]
    const hasMore = fetched.length > limit
    const rows = hasMore ? fetched.slice(0, limit) : fetched

    const opponentByWar = new Map<string, string | null>()
    const warIds = [...new Set(rows.map((row) => row.war_id))]
    if (warIds.length > 0) {
      const { data: wars, error: warError } = await supabase
        .from('guild_war_matches')
        .select('war_id, opponent_guild_name')
        .eq('guild_code', guildCode)
        .in('war_id', warIds)
      if (warError) {
        logger.error({ error: warError }, 'Failed to read war opponents')
        throw Errors.database('Failed to load war attacks')
      }
      for (const war of wars ?? []) {
        opponentByWar.set(war.war_id, war.opponent_guild_name)
      }
    }

    const body: MyAttacksPage = {
      linked: true,
      attacks: rows.map((row) =>
        toMyAttack(row, opponentByWar.get(row.war_id) ?? null)
      ),
      hasMore
    }
    return NextResponse.json(body, {
      headers: { 'Cache-Control': 'private, no-store' }
    })
  } catch (error) {
    rethrowIfAppError(error)
    logger.error({ error }, 'Unexpected error reading own war attacks')
    throw Errors.fromResponse(500, { error: 'Internal server error' })
  }
})
