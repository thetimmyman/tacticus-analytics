import type { NextRequest } from 'next/server'
import { warRoomCatalog } from '@/app/(dashboard)/war-room/catalog'
import { requireActiveMembershipForApi } from '@/app/lib/auth'
import {
  buildHeroCatalog,
  HERO_MAPPINGS_SELECT
} from '@/app/lib/catalogs/heroes'
import { db } from '@/app/lib/db'
import { Errors } from '@/app/lib/errors/AppError'
import { createComponentLogger } from '@/app/lib/logging'
import { apiSecurityMiddleware } from '@/app/lib/middleware/api-security-middleware'
import { checkFeatureAccess } from '@/app/lib/services/feature-release-service'
import type { HeroIdResolver } from './personal-teams'

const logger = createComponentLogger('lib.war.personal-teams')

/**
 * The gate every personal-teams route shares: rate limit, an active signed-in
 * membership, and the war release gate. The owner is the session's user and
 * nothing in the request can replace it.
 */
export async function authorizePersonalTeams(
  request: NextRequest
): Promise<
  | { limited: Response }
  | { limited: null; userId: string; supabase: Awaited<ReturnType<typeof db>> }
> {
  const limited = await apiSecurityMiddleware(request)
  if (limited) return { limited }

  const { user } = await requireActiveMembershipForApi()
  const access = await checkFeatureAccess(user.id, 'war_tracking')
  if (!access.has_access) {
    throw Errors.forbidden('War teams are not available to this account')
  }
  return { limited: null, userId: user.id, supabase: await db() }
}

/** Resolves hero ids against the hero catalog, as the War Room form lists them. */
export async function loadHeroResolver(
  supabase: Awaited<ReturnType<typeof db>>
): Promise<HeroIdResolver> {
  const { data, error } = await supabase
    .from('hero_mappings')
    .select(HERO_MAPPINGS_SELECT)
  if (error) {
    logger.error({ error }, 'Hero catalog read failed')
    throw Errors.internal('Failed to check heroes')
  }
  const catalog = warRoomCatalog(buildHeroCatalog(data))
  return (unitId) => catalog?.getById(unitId)?.unitId ?? null
}
