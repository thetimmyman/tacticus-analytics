import { NextRequest } from 'next/server'
import { serviceDb } from '@/app/lib/db'
import { createComponentLogger } from '@/app/lib/logging'
import { Errors, rethrowIfAppError } from '@/app/lib/errors/AppError'
import { withErrorHandler } from '@/app/lib/middleware/errorHandler'
import {
  callGlobalWarMetaRpc,
  loadGlobalWarMetaFilters
} from '@/app/api/wars/analytics/_global-meta-rpc'
import { parseGuildWarAnalyticsQuery } from '@/app/api/wars/analytics/_query-helpers'
import {
  PARTNER_WAR_META_SOURCES,
  partnerJson,
  partnerLimit,
  requirePartnerWarMetaKey
} from '@/app/lib/war/partner-meta-access'

const logger = createComponentLogger('api.wars.partner.lineups')
const ENDPOINT = '/api/wars/partner/v1/lineups'

/** Full five-hero teams with uses, wins and win rate, for offense or defense. */
export const GET = withErrorHandler(async (request: NextRequest) => {
  requirePartnerWarMetaKey(request, ENDPOINT)

  try {
    const { searchParams } = new URL(request.url)
    const { side, seasonCount, seasons, battlefieldLevels, minUses } =
      parseGuildWarAnalyticsQuery(searchParams, { limit: 100, minUses: 3 })
    const limit = partnerLimit(searchParams)
    const supabase = serviceDb()
    const [{ data, error }, filtersResult] = await Promise.all([
      callGlobalWarMetaRpc<unknown[]>(supabase, 'get_global_war_lineup_stats', {
        p_side: side,
        p_seasons: seasons ?? null,
        p_battlefield_levels: battlefieldLevels ?? null,
        p_limit: limit,
        p_min_uses: minUses,
        p_season_count: seasonCount
      }),
      loadGlobalWarMetaFilters(supabase)
    ])

    if (error) {
      logger.error({ error, side }, 'Partner lineup stats query failed')
      throw Errors.fromResponse(500, { error: 'Failed to load lineups' })
    }

    const lineups = data ?? []
    logger.info(
      {
        event: 'partner_war_meta_read',
        resource: 'lineups',
        side,
        rows: lineups.length
      },
      'Partner war meta read'
    )
    return partnerJson({
      side,
      lineups,
      filters: filtersResult.data ?? { seasons: [], battlefieldLevels: [] },
      sources: PARTNER_WAR_META_SOURCES
    })
  } catch (error) {
    rethrowIfAppError(error)
    logger.error({ error }, 'Partner lineup stats error')
    throw Errors.fromResponse(500, { error: 'Internal server error' })
  }
})
