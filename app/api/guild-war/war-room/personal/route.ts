import { NextRequest, NextResponse } from 'next/server'
import type { Json, TablesUpdate } from '@tacticus/app-core/database.generated'
import { parseJsonBody } from '@/app/lib/api/parse-json-body'
import { Errors } from '@/app/lib/errors/AppError'
import { createComponentLogger } from '@/app/lib/logging'
import { withErrorHandler } from '@/app/lib/middleware/errorHandler'
import {
  MAX_TEAMS_PER_SIDE,
  PERSONAL_TEAM_COLUMNS,
  parsePersonalTeamBody,
  parseTeamId,
  toPersonalTeam,
  type PersonalTeamRow
} from '@/app/lib/war/personal-teams'
import {
  authorizePersonalTeams,
  loadHeroResolver
} from '@/app/lib/war/personal-teams-server'

const logger = createComponentLogger('api.guild-war.war-room.personal')

export const dynamic = 'force-dynamic'

const PRIVATE = { 'Cache-Control': 'private, no-store' }

/**
 * The signed-in member's own war teams. Every query is filtered to the
 * session's user, and the table's row policy applies the same boundary again.
 */
export const GET = withErrorHandler(async (request: NextRequest) => {
  const gate = await authorizePersonalTeams(request)
  if (gate.limited) return gate.limited

  const { data, error } = await gate.supabase
    .from('war_personal_teams')
    .select(PERSONAL_TEAM_COLUMNS)
    .eq('user_id', gate.userId)
    .order('side', { ascending: true })
    .order('priority', { ascending: true, nullsFirst: false })
    .order('created_at', { ascending: true })
  if (error) {
    logger.error({ error }, 'Personal teams read failed')
    throw Errors.internal('Failed to load your teams')
  }

  return NextResponse.json(
    { teams: ((data ?? []) as PersonalTeamRow[]).map(toPersonalTeam) },
    { headers: PRIVATE }
  )
})

export const POST = withErrorHandler(async (request: NextRequest) => {
  const gate = await authorizePersonalTeams(request)
  if (gate.limited) return gate.limited

  const rawBody = await parseJsonBody<unknown>(request, () =>
    Errors.validation('Invalid JSON body')
  )
  const resolve = await loadHeroResolver(gate.supabase)
  const body = parsePersonalTeamBody(rawBody, 'create', resolve)
  const side = body.side!

  const { count, error: countError } = await gate.supabase
    .from('war_personal_teams')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', gate.userId)
    .eq('side', side)
  if (countError) {
    logger.error({ error: countError }, 'Personal team count failed')
    throw Errors.internal('Failed to create team')
  }
  if ((count ?? 0) >= MAX_TEAMS_PER_SIDE) {
    throw Errors.validation(
      `You can keep at most ${MAX_TEAMS_PER_SIDE} ${side} teams`,
      { field: 'side' }
    )
  }

  const { data, error } = await gate.supabase
    .from('war_personal_teams')
    .insert({
      user_id: gate.userId,
      side,
      name: body.name!,
      priority: body.priority ?? null,
      notes: body.notes ?? null,
      heroes: body.heroes! as unknown as Json
    })
    .select(PERSONAL_TEAM_COLUMNS)
    .single()
  if (error) {
    if (error.code === '23505') {
      throw Errors.validation('You already have a team with that name', {
        field: 'name'
      })
    }
    logger.error({ error }, 'Personal team create failed')
    throw Errors.internal('Failed to create team')
  }

  return NextResponse.json(
    { team: toPersonalTeam(data as PersonalTeamRow) },
    { status: 201, headers: PRIVATE }
  )
})

export const PATCH = withErrorHandler(async (request: NextRequest) => {
  const gate = await authorizePersonalTeams(request)
  if (gate.limited) return gate.limited

  const rawBody = await parseJsonBody<unknown>(request, () =>
    Errors.validation('Invalid JSON body')
  )
  if (
    typeof rawBody !== 'object' ||
    rawBody === null ||
    Array.isArray(rawBody)
  ) {
    throw Errors.validation('Request body must be a JSON object')
  }
  const { id: rawId, ...fields } = rawBody as Record<string, unknown>
  const id = parseTeamId(rawId)

  const resolve = await loadHeroResolver(gate.supabase)
  const body = parsePersonalTeamBody(fields, 'update', resolve)

  const patch: TablesUpdate<'war_personal_teams'> = {}
  if (body.name !== undefined) patch.name = body.name
  if (body.priority !== undefined) patch.priority = body.priority
  if (body.notes !== undefined) patch.notes = body.notes
  if (body.heroes !== undefined) patch.heroes = body.heroes as unknown as Json

  const { data, error } = await gate.supabase
    .from('war_personal_teams')
    .update(patch)
    .eq('id', id)
    .eq('user_id', gate.userId)
    .select(PERSONAL_TEAM_COLUMNS)
    .single()
  if (error) {
    if (error.code === '23505') {
      throw Errors.validation('You already have a team with that name', {
        field: 'name'
      })
    }
    if (error.code === 'PGRST116') throw Errors.notFound('Team')
    logger.error({ error }, 'Personal team update failed')
    throw Errors.internal('Failed to update team')
  }

  return NextResponse.json(
    { team: toPersonalTeam(data as PersonalTeamRow) },
    { headers: PRIVATE }
  )
})

export const DELETE = withErrorHandler(async (request: NextRequest) => {
  const gate = await authorizePersonalTeams(request)
  if (gate.limited) return gate.limited

  const id = parseTeamId(request.nextUrl.searchParams.get('id'))

  const { data, error } = await gate.supabase
    .from('war_personal_teams')
    .delete()
    .eq('id', id)
    .eq('user_id', gate.userId)
    .select('id')
    .maybeSingle()
  if (error) {
    logger.error({ error }, 'Personal team delete failed')
    throw Errors.internal('Failed to delete team')
  }
  if (!data) throw Errors.notFound('Team')

  return NextResponse.json({ ok: true }, { headers: PRIVATE })
})
