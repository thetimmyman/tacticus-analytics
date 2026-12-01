import type { NextRequest } from 'next/server'
import { requireActiveMembershipForApi } from '@/app/lib/auth'
import { db } from '@/app/lib/db'
import { Errors } from '@/app/lib/errors/AppError'
import { createComponentLogger } from '@/app/lib/logging'
import { apiSecurityMiddleware } from '@/app/lib/middleware/api-security-middleware'

const logger = createComponentLogger('lib.season-start.claims')

type Supabase = Awaited<ReturnType<typeof db>>

export interface ClaimActor {
  userId: string
  guildCode: string
  /** The member's own player id in this guild, if they have one. */
  playerId: string | null
  /** Officer or leader of this guild, read from the member's own mapping row. */
  canManage: boolean
  supabase: Supabase
}

/**
 * The gate every claim route shares: rate limit, an active signed-in
 * membership and a guild. The guild, the member and their role come from the
 * session and the member's own mapping row, never from the request; the table
 * policies apply the same boundary again.
 */
export async function authorizeClaims(
  request: NextRequest
): Promise<{ limited: Response } | { limited: null; actor: ClaimActor }> {
  const limited = await apiSecurityMiddleware(request)
  if (limited) return { limited }

  const { user, profile } = await requireActiveMembershipForApi()
  const guildCode = profile.guild_code?.trim()
  if (!guildCode) {
    throw Errors.forbidden('Join a guild to use the season start board')
  }

  const supabase = await db()
  const { data, error } = await supabase
    .from('player_mapping')
    .select('player_id, role')
    .eq('user_id', user.id)
    .eq('guild_code', guildCode)
    .eq('is_current', true)
    .limit(1)
    .maybeSingle()
  if (error) {
    logger.error({ error }, 'Member mapping read failed')
    throw Errors.internal('Failed to load the season start board')
  }
  const role = String(data?.role ?? '').toLowerCase()
  return {
    limited: null,
    actor: {
      userId: user.id,
      guildCode,
      playerId: data?.player_id ?? null,
      canManage: role === 'officer' || role === 'leader',
      supabase
    }
  }
}
