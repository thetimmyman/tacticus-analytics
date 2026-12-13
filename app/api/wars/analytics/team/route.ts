import { NextRequest, NextResponse } from 'next/server'
import { requireActiveMembershipForApi } from '@/app/lib/auth'
import { serviceDb } from '@/app/lib/db'
import { createComponentLogger } from '@/app/lib/logging'
import { validAttack } from '@/app/lib/war/team-analysis'
import { readTeamAnalysis } from '@/app/lib/war/read-team-analysis'
import { withErrorHandler } from '@/app/lib/middleware/errorHandler'
import { Errors, rethrowIfAppError } from '@/app/lib/errors/AppError'

const logger = createComponentLogger('api.wars.analytics.team')
export const POST = withErrorHandler(async (request: NextRequest) => {
  const { profile } = await requireActiveMembershipForApi()

  try {
    const guildCode = profile.guild_code

    if (!guildCode) {
      throw Errors.fromResponse(400, { error: 'No guild associated with user' })
    }

    const body = await request.json().catch(() => null)
    const { heroKeys, seasonCount = 4 } = body ?? {}
    if (!validAttack(heroKeys)) {
      throw Errors.fromResponse(400, {
        error: 'heroKeys must be an array of exactly 5 hero IDs'
      })
    }
    if (!Number.isSafeInteger(seasonCount) || seasonCount < 1) {
      throw Errors.fromResponse(400, {
        error: 'Select a whole number of war seasons.'
      })
    }
    const analysis = await readTeamAnalysis(serviceDb(), guildCode, {
      heroKeys,
      seasonCount
    })
    return NextResponse.json({ analysis })
  } catch (error) {
    rethrowIfAppError(error)
    logger.error({ error }, 'Team analysis API error')
    throw Errors.fromResponse(500, {
      error: 'Failed to analyze team composition'
    })
  }
})
