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

const logger = createComponentLogger('api.wars.partner.cores')
const ENDPOINT = '/api/wars/partner/v1/cores'

/** Hero cores (2 to 5 heroes that appear together) with the flex picks around them. */
export const GET = withErrorHandler(async (request: NextRequest) => {
  requirePartnerWarMetaKey(request, ENDPOINT)

  try {
    const { searchParams } = new URL(request.url)
    const { side, seasonCount, minUses, seasons, battlefieldLevels } =
      parseGuildWarAnalyticsQuery(searchParams, { limit: 100, minUses: 5 })
    const limit = partnerLimit(searchParams)
    const rawCoreSize = searchParams.get('core_size')
    const coreSize = rawCoreSize === null ? 3 : Number(rawCoreSize)
    if (!Number.isInteger(coreSize) || coreSize < 2 || coreSize > 5) {
      throw Errors.fromResponse(400, {
        error: 'core_size must be an integer between 2 and 5'
      })
    }

    const supabase = serviceDb()
    const [{ data, error }, filtersResult] = await Promise.all([
      callGlobalWarMetaRpc<unknown[]>(
        supabase,
        'get_global_war_core_compositions',
        {
          p_side: side,
          p_seasons: seasons ?? null,
          p_battlefield_levels: battlefieldLevels ?? null,
          p_core_size: coreSize,
          p_min_uses: minUses,
          p_limit: limit,
          p_season_count: seasonCount
        }
      ),
      loadGlobalWarMetaFilters(supabase)
    ])

    if (error) {
      logger.error({ error, side }, 'Partner core compositions query failed')
      throw Errors.fromResponse(500, { error: 'Failed to load cores' })
    }

    const cores = data ?? []
    logger.info(
      {
        event: 'partner_war_meta_read',
        resource: 'cores',
        side,
        rows: cores.length
      },
      'Partner war meta read'
    )
    return partnerJson({
      side,
      core_size: coreSize,
      cores,
      filters: filtersResult.data ?? { seasons: [], battlefieldLevels: [] },
      sources: PARTNER_WAR_META_SOURCES
    })
  } catch (error) {
    rethrowIfAppError(error)
    logger.error({ error }, 'Partner core compositions error')
    throw Errors.fromResponse(500, { error: 'Internal server error' })
  }
})
