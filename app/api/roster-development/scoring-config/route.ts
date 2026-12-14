import { NextRequest, NextResponse } from 'next/server'
import { db, serviceDb } from '@/app/lib/db'
import { createComponentLogger } from '@/app/lib/logging'
const logger = createComponentLogger('api.roster-development.scoring-config')
import { checkFeatureAccess } from '@/app/lib/services/feature-release-service'
import { withErrorHandler } from '@/app/lib/middleware/errorHandler'
import { Errors, rethrowIfAppError } from '@/app/lib/errors/AppError'
import {
  requireSessionUser,
  resolveCurrentMembership
} from '@/app/lib/api/session-user'
import { isOfficerLeaderOrAdminRole } from '@/app/lib/auth/role-predicates'
import {
  isPrimarySource,
  SETTINGS_FIELDS,
  fetchAvailableRaritySets,
  loadConfigRow,
  readScoringConfig,
  buildConfigResponse
} from '@/app/lib/roster-development/scoring-config'
export const dynamic = 'force-dynamic'

export const GET = withErrorHandler(async (_request: NextRequest) => {
  try {
    const supabase = await db()
    const user = await requireSessionUser(supabase, () =>
      Errors.fromResponse(401, { error: 'Authentication required' })
    )

    const access = await checkFeatureAccess(user.id, 'roster_development')
    if (!access.has_access) {
      throw Errors.fromResponse(403, {
        error: 'Roster development access required'
      })
    }

    const profile = await resolveCurrentMembership(supabase, user.id)

    if (!profile?.guild_code) {
      throw Errors.fromResponse(403, {
        error: 'Profile not found or access denied'
      })
    }

    return NextResponse.json(
      await readScoringConfig(
        serviceDb(),
        profile.guild_code,
        isOfficerLeaderOrAdminRole(profile.role)
      )
    )
  } catch (error) {
    rethrowIfAppError(error)
    logger.error({ error }, 'scoring-config GET error')
    throw Errors.fromResponse(500, { error: 'Failed to load scoring settings' })
  }
})

export const PUT = withErrorHandler(async (request: NextRequest) => {
  try {
    const supabase = await db()
    const user = await requireSessionUser(supabase, () =>
      Errors.fromResponse(401, { error: 'Authentication required' })
    )

    const access = await checkFeatureAccess(user.id, 'roster_development')
    if (!access.has_access) {
      throw Errors.fromResponse(403, {
        error: 'Roster development access required'
      })
    }

    const profile = await resolveCurrentMembership(supabase, user.id)

    if (!profile?.guild_code) {
      throw Errors.fromResponse(403, {
        error: 'Profile not found or access denied'
      })
    }

    if (!isOfficerLeaderOrAdminRole(profile.role)) {
      throw Errors.fromResponse(403, { error: 'Insufficient permissions' })
    }

    const body = await request.json()

    if (!isPrimarySource(body?.primary_source)) {
      throw Errors.fromResponse(400, { error: 'Invalid primary_source value' })
    }

    const values = [
      body.tier_optimal_pct,
      body.tier_strong_pct,
      body.tier_suitable_pct
    ]
    if (
      values.some(
        (value) => !Number.isInteger(value) || value < 0 || value > 100
      ) ||
      body.tier_optimal_pct < body.tier_strong_pct ||
      body.tier_strong_pct < body.tier_suitable_pct
    ) {
      throw Errors.fromResponse(400, {
        error:
          'Choose whole percentages from 0 to 100, with Optimal at least Strong and Strong at least Suitable.'
      })
    }

    const serviceClient = serviceDb()
    const stages = await fetchAvailableRaritySets(serviceClient)
    if (
      body.strength_target_rarity_set != null &&
      !stages.includes(body.strength_target_rarity_set)
    ) {
      throw Errors.fromResponse(400, { error: 'Choose an available stage.' })
    }
    const guild = profile.guild_code
    // Older clients do not supply a version. Protect their read/write interval too.
    const expected =
      body.expected_updated_at === undefined
        ? ((await loadConfigRow(serviceClient, guild))?.updated_at ?? null)
        : body.expected_updated_at
    if (
      expected !== null &&
      (typeof expected !== 'string' || !Number.isFinite(Date.parse(expected)))
    )
      throw Errors.fromResponse(400, { error: 'Invalid scoring revision.' })
    const change = {
      primary_source: body.primary_source,
      strength_target_rarity_set: body.strength_target_rarity_set ?? null,
      tier_optimal_pct: body.tier_optimal_pct,
      tier_strong_pct: body.tier_strong_pct,
      tier_suitable_pct: body.tier_suitable_pct,
      updated_at: new Date().toISOString()
    }
    const { data, error } =
      expected === null
        ? await serviceClient
            .from('guild_roster_scoring_config')
            .insert({ ...change, guild_code: guild })
            .select(SETTINGS_FIELDS)
            .maybeSingle()
        : await serviceClient
            .from('guild_roster_scoring_config')
            .update(change)
            .eq('guild_code', guild)
            .eq('updated_at', expected)
            .select(SETTINGS_FIELDS)
            .maybeSingle()
    if (error?.code === '23505' || (!error && !data))
      throw Errors.conflict(
        'Scoring settings changed. Review the latest settings before saving.'
      )
    if (error || !data)
      throw Errors.fromResponse(500, {
        error: 'Failed to save scoring settings'
      })
    return NextResponse.json(buildConfigResponse(guild, data, stages, true))
  } catch (error) {
    rethrowIfAppError(error)
    logger.error({ error }, 'scoring-config PUT error')
    throw Errors.fromResponse(500, { error: 'Failed to save scoring settings' })
  }
})
