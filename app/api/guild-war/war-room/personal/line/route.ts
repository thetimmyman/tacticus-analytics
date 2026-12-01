import { NextRequest, NextResponse } from 'next/server'
import { parseJsonBody } from '@/app/lib/api/parse-json-body'
import { Errors } from '@/app/lib/errors/AppError'
import { createComponentLogger } from '@/app/lib/logging'
import { withErrorHandler } from '@/app/lib/middleware/errorHandler'
import { parseLineBody } from '@/app/lib/war/personal-teams'
import { authorizePersonalTeams } from '@/app/lib/war/personal-teams-server'

const logger = createComponentLogger('api.guild-war.war-room.personal.line')

export const dynamic = 'force-dynamic'

/**
 * Replaces the signed-in member's defence line with these teams, in order.
 * The database function runs as the caller, so it can only place the caller's
 * own defence teams, and it applies the whole order in one statement.
 */
export const PUT = withErrorHandler(async (request: NextRequest) => {
  const gate = await authorizePersonalTeams(request)
  if (gate.limited) return gate.limited

  const rawBody = await parseJsonBody<unknown>(request, () =>
    Errors.validation('Invalid JSON body')
  )
  const teamIds = parseLineBody(rawBody)

  const { error } = await gate.supabase.rpc('set_war_personal_defence_line', {
    p_team_ids: teamIds
  })
  if (error) {
    if (error.code === 'P0002') throw Errors.notFound('Defence team')
    if (error.code === '22023') {
      throw Errors.validation('That defence line is not valid', {
        field: 'teamIds'
      })
    }
    logger.error({ error }, 'Defence line update failed')
    throw Errors.internal('Failed to update your defence line')
  }

  return NextResponse.json(
    { ok: true },
    { headers: { 'Cache-Control': 'private, no-store' } }
  )
})
