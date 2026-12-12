import type { NextRequest } from 'next/server'
import { serviceDb } from '@/app/lib/db'
import { createComponentLogger } from '@/app/lib/logging'
import { Errors, rethrowIfAppError } from '@/app/lib/errors/AppError'
import { withErrorHandler } from '@/app/lib/middleware/errorHandler'
import {
  partnerJson,
  requirePartnerWarMetaKey
} from '@/app/lib/war/partner-meta-access'
import {
  listPartnerWarExports,
  loadPartnerWarAttempts,
  PARTNER_WAR_ATTEMPTS_MAX_LIMIT,
  PARTNER_WAR_ATTEMPTS_MAX_OFFSET,
  PARTNER_WAR_ATTEMPTS_SCHEMA_VERSION
} from '@/app/lib/war/partner-war-snapshot'

const logger = createComponentLogger('api.wars.partner.attempts')

function parseStrictInt(
  raw: string | null,
  min: number,
  max: number
): number | null {
  if (raw === null || !/^(0|[1-9]\d*)$/.test(raw)) return null
  const value = Number.parseInt(raw, 10)
  return Number.isInteger(value) && value >= min && value <= max ? value : null
}

function badRequest(message: string) {
  return Response.json(
    { error: message },
    { status: 400, headers: { 'Cache-Control': 'private, no-store' } }
  )
}

export function partnerWarSnapshotRoute(kind: 'exports' | 'attempts') {
  const endpoint = '/api/wars/partner/v1/' + kind

  return withErrorHandler(async (request: NextRequest) => {
    requirePartnerWarMetaKey(request, endpoint)

    try {
      const supabase = serviceDb()

      if (kind === 'exports') {
        const exports = await listPartnerWarExports(supabase)
        logger.info(
          {
            event: 'partner_war_meta_read',
            resource: 'exports',
            seasons: exports.length
          },
          'Partner war exports read'
        )
        return partnerJson({
          schemaVersion: PARTNER_WAR_ATTEMPTS_SCHEMA_VERSION,
          exports
        })
      }

      const query = request.nextUrl.searchParams
      const season = parseStrictInt(query.get('season'), 1, 1000)
      const offset = parseStrictInt(
        query.get('offset') ?? '0',
        0,
        PARTNER_WAR_ATTEMPTS_MAX_OFFSET
      )
      const limit = parseStrictInt(
        query.get('limit') ?? '200',
        1,
        PARTNER_WAR_ATTEMPTS_MAX_LIMIT
      )
      const rawLevel = query.get('battlefield_level')
      const battlefieldLevel =
        rawLevel === null ? undefined : parseStrictInt(rawLevel, 1, 5)

      if (
        season === null ||
        offset === null ||
        limit === null ||
        battlefieldLevel === null
      ) {
        return badRequest(
          'Expected season 1-1000, offset 0-500000, limit 1-500, optional battlefield_level 1-5'
        )
      }

      const page = await loadPartnerWarAttempts(supabase, {
        season,
        offset,
        limit,
        battlefieldLevel
      })

      if (!page) {
        return Response.json(
          { error: 'Completed season not available; reload exports' },
          { status: 404, headers: { 'Cache-Control': 'private, no-store' } }
        )
      }

      logger.info(
        {
          event: 'partner_war_meta_read',
          resource: 'attempts',
          season,
          offset,
          rows: page.attempts.length
        },
        'Partner war attempts read'
      )
      return partnerJson({ ...page })
    } catch (error) {
      rethrowIfAppError(error)
      logger.error({ error, resource: kind }, 'Partner war attempts error')
      throw Errors.fromResponse(500, { error: 'Internal server error' })
    }
  })
}
