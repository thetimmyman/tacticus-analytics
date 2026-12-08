import { NextRequest, NextResponse } from 'next/server'
import type { Json, TablesUpdate } from '@tacticus/app-core/database.generated'
import { requireActiveMembershipForApi } from '@/app/lib/auth'
import { parseJsonBody } from '@/app/lib/api/parse-json-body'
import { db } from '@/app/lib/db'
import { Errors } from '@/app/lib/errors/AppError'
import {
  MAX_SAVED_TEAMS,
  SAVED_TEAM_COLUMNS,
  parseSavedTeamBody,
  parseSavedTeamId,
  toSavedTeam,
  type HeroIdResolver,
  type SavedTeamRow
} from '@/app/lib/guild-teams/saved-teams'
import { createComponentLogger } from '@/app/lib/logging'
import { withErrorHandler } from '@/app/lib/middleware/errorHandler'
import { apiSecurityMiddleware } from '@/app/lib/middleware/api-security-middleware'

const logger = createComponentLogger('api.guild-teams.saved')

export const dynamic = 'force-dynamic'

const PRIVATE = { 'Cache-Control': 'private, no-store' }

type Supabase = Awaited<ReturnType<typeof db>>

/**
 * The gate every saved-teams call shares: rate limit and an active signed-in
 * membership. The owner is the session's user and nothing in the request can
 * replace it.
 */
async function authorize(
  request: NextRequest
): Promise<
  { limited: Response } | { limited: null; userId: string; supabase: Supabase }
> {
  const limited = await apiSecurityMiddleware(request)
  if (limited) return { limited }
  const { user } = await requireActiveMembershipForApi()
  return { limited: null, userId: user.id, supabase: await db() }
}

/** Resolves hero ids against the hero catalog the builder lists. */
async function loadHeroResolver(supabase: Supabase): Promise<HeroIdResolver> {
  const { data, error } = await supabase.from('hero_mappings').select('unit_id')
  if (error) {
    logger.error({ error }, 'Hero catalog read failed')
    throw Errors.internal('Failed to check heroes')
  }
  const known = new Set((data ?? []).map((row) => row.unit_id))
  return (unitId) => (known.has(unitId) ? unitId : null)
}

/**
 * The signed-in member's own saved custom teams. Every query is filtered to
 * the session's user, and the table's row policy applies the same boundary
 * again.
 */
export const GET = withErrorHandler(async (request: NextRequest) => {
  const gate = await authorize(request)
  if (gate.limited) return gate.limited

  const { data, error } = await gate.supabase
    .from('saved_custom_teams')
    .select(SAVED_TEAM_COLUMNS)
    .eq('user_id', gate.userId)
    .order('updated_at', { ascending: false })
  if (error) {
    logger.error({ error }, 'Saved teams read failed')
    throw Errors.internal('Failed to load your saved teams')
  }

  return NextResponse.json(
    { teams: ((data ?? []) as SavedTeamRow[]).map(toSavedTeam) },
    { headers: PRIVATE }
  )
})

export const POST = withErrorHandler(async (request: NextRequest) => {
  const gate = await authorize(request)
  if (gate.limited) return gate.limited

  const rawBody = await parseJsonBody<unknown>(request, () =>
    Errors.validation('Invalid JSON body')
  )
  const resolve = await loadHeroResolver(gate.supabase)
  const body = parseSavedTeamBody(rawBody, 'create', resolve)

  const { count, error: countError } = await gate.supabase
    .from('saved_custom_teams')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', gate.userId)
  if (countError) {
    logger.error({ error: countError }, 'Saved team count failed')
    throw Errors.internal('Failed to save team')
  }
  if ((count ?? 0) >= MAX_SAVED_TEAMS) {
    throw Errors.validation(
      `You can keep at most ${MAX_SAVED_TEAMS} saved teams`,
      { field: 'name' }
    )
  }

  const { data, error } = await gate.supabase
    .from('saved_custom_teams')
    .insert({
      user_id: gate.userId,
      name: body.name!,
      heroes: body.heroes! as unknown as Json
    })
    .select(SAVED_TEAM_COLUMNS)
    .single()
  if (error) {
    if (error.code === '23505') {
      throw Errors.validation('You already have a saved team with that name', {
        field: 'name'
      })
    }
    logger.error({ error }, 'Saved team create failed')
    throw Errors.internal('Failed to save team')
  }

  return NextResponse.json(
    { team: toSavedTeam(data as SavedTeamRow) },
    { status: 201, headers: PRIVATE }
  )
})

export const PATCH = withErrorHandler(async (request: NextRequest) => {
  const gate = await authorize(request)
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
  const id = parseSavedTeamId(rawId)

  const resolve = await loadHeroResolver(gate.supabase)
  const body = parseSavedTeamBody(fields, 'update', resolve)

  const patch: TablesUpdate<'saved_custom_teams'> = {}
  if (body.name !== undefined) patch.name = body.name
  if (body.heroes !== undefined) patch.heroes = body.heroes as unknown as Json

  const { data, error } = await gate.supabase
    .from('saved_custom_teams')
    .update(patch)
    .eq('id', id)
    .eq('user_id', gate.userId)
    .select(SAVED_TEAM_COLUMNS)
    .single()
  if (error) {
    if (error.code === '23505') {
      throw Errors.validation('You already have a saved team with that name', {
        field: 'name'
      })
    }
    if (error.code === 'PGRST116') throw Errors.notFound('Team')
    logger.error({ error }, 'Saved team update failed')
    throw Errors.internal('Failed to update team')
  }

  return NextResponse.json(
    { team: toSavedTeam(data as SavedTeamRow) },
    { headers: PRIVATE }
  )
})

export const DELETE = withErrorHandler(async (request: NextRequest) => {
  const gate = await authorize(request)
  if (gate.limited) return gate.limited

  const id = parseSavedTeamId(request.nextUrl.searchParams.get('id'))

  const { data, error } = await gate.supabase
    .from('saved_custom_teams')
    .delete()
    .eq('id', id)
    .eq('user_id', gate.userId)
    .select('id')
    .maybeSingle()
  if (error) {
    logger.error({ error }, 'Saved team delete failed')
    throw Errors.internal('Failed to delete team')
  }
  if (!data) throw Errors.notFound('Team')

  return NextResponse.json({ ok: true }, { headers: PRIVATE })
})
