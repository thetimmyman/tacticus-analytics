import { NextRequest, NextResponse } from 'next/server'
import { createComponentLogger } from '@/app/lib/logging'
import { Errors, rethrowIfAppError } from '@/app/lib/errors/AppError'
import { withErrorHandler } from '@/app/lib/middleware/errorHandler'
import {
  loadPartnerCounterEvidence,
  type CounterEvidenceArgs
} from '@/app/lib/war/partner-counter-evidence'
import {
  partnerJson,
  requirePartnerWarMetaKey
} from '@/app/lib/war/partner-meta-access'

const logger = createComponentLogger('api.wars.partner.counters')
const ENDPOINT = '/api/wars/partner/v1/counters'
const CATALOG_ID = /^[A-Za-z][A-Za-z0-9_]{0,127}$/

function catalogIdParam(
  searchParams: URLSearchParams,
  name: string
): string | undefined {
  const value = searchParams.get(name)?.trim()
  if (!value) return undefined
  if (!CATALOG_ID.test(value)) {
    throw Errors.fromResponse(400, { error: `${name} is not a valid id` })
  }
  return value
}

/**
 * Attacking teams recorded against one five-hero defense: attempts, captures
 * and how closely each recorded defense matched the one asked about.
 */
const getCounters = withErrorHandler(async (request: NextRequest) => {
  requirePartnerWarMetaKey(request, ENDPOINT)

  try {
    const { searchParams } = new URL(request.url)
    const defenders = (searchParams.get('defenders') ?? '')
      .split(',')
      .map((value) => value.trim())
    if (
      defenders.length !== 5 ||
      new Set(defenders).size !== 5 ||
      defenders.some((hero) => !CATALOG_ID.test(hero))
    ) {
      throw Errors.fromResponse(400, {
        error: 'defenders must list five distinct hero ids, comma separated'
      })
    }
    const battlefieldLevel = Number(searchParams.get('battlefield_level'))
    if (
      !Number.isInteger(battlefieldLevel) ||
      battlefieldLevel < 1 ||
      battlefieldLevel > 5
    ) {
      throw Errors.fromResponse(400, {
        error: 'battlefield_level must be an integer between 1 and 5'
      })
    }
    const rawLimit = searchParams.get('limit')
    const limit = rawLimit === null ? 10 : Number(rawLimit)
    if (!Number.isInteger(limit) || limit < 1 || limit > 10) {
      throw Errors.fromResponse(400, {
        error: 'limit must be an integer between 1 and 10'
      })
    }

    const args: CounterEvidenceArgs = {
      p_defender_heroes: defenders,
      p_battlefield_level: battlefieldLevel,
      p_limit: limit
    }
    const boardId = catalogIdParam(searchParams, 'board_id')
    if (boardId) args.p_board_id = boardId
    const defenderMow = catalogIdParam(searchParams, 'defender_mow')
    if (defenderMow) args.p_defender_mow_id = defenderMow

    const evidence = await loadPartnerCounterEvidence(args)
    if (!evidence || evidence.status === 'data_unavailable') {
      return NextResponse.json(
        { error: 'Counter evidence is temporarily unavailable' },
        {
          status: 503,
          headers: { 'Retry-After': '120', 'Cache-Control': 'no-store' }
        }
      )
    }

    logger.info(
      {
        event: 'partner_war_meta_read',
        resource: 'counters',
        status: evidence.status
      },
      'Partner war meta read'
    )
    return partnerJson({ counters: evidence })
  } catch (error) {
    rethrowIfAppError(error)
    logger.error({ error }, 'Partner counter evidence error')
    throw Errors.fromResponse(500, { error: 'Internal server error' })
  }
})

export async function GET(request: NextRequest) {
  const response = await getCounters(request)
  if (response.status === 503) {
    response.headers.set('Retry-After', '120')
    response.headers.set('Cache-Control', 'private, no-store')
  }
  return response
}
