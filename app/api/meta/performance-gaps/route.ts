import { NextResponse } from 'next/server'
import { db, serviceDb } from '@/app/lib/db'
import { getUserAccessLevels } from '@/app/lib/services/feature-release-service'
import { requireFeatureAccess } from '@/app/lib/services/feature-access-gate'
import { createComponentLogger } from '@/app/lib/logging'
import { withErrorHandler } from '@/app/lib/middleware/errorHandler'
import { Errors, rethrowIfAppError } from '@/app/lib/errors/AppError'
import { requireSessionUser } from '@/app/lib/api/session-user'

import { completeRows } from '@/app/lib/analytics/complete-rows'
import {
  MIN_BENCHMARK_ATTACKS,
  MIN_LINEUP_ATTACKS,
  MIN_SHORTFALL,
  eligibleLineups,
  prepareLineups,
  playerLineupKey,
  type AtlasBenchmark
} from '@/app/lib/meta/performance-comparison'
import { initNodeSolver } from '@/app/lib/boss-assignments/init-node-solver'

const logger = createComponentLogger('api.meta.performance-gaps')

export const GET = withErrorHandler(async (request: Request) => {
  const { searchParams } = new URL(request.url)
  const playerName = searchParams.get('player_name')
  const guildCode = searchParams.get('guild_code')
  let season = searchParams.get('season')?.trim()
  const minAttacks = Number(
    searchParams.get('min_attacks') || MIN_LINEUP_ATTACKS
  )
  const minGapPct = Number(searchParams.get('min_gap_pct') || MIN_SHORTFALL)
  const limit = Number(searchParams.get('limit') || 10)

  if (
    !Number.isSafeInteger(minAttacks) ||
    minAttacks < 1 ||
    !Number.isSafeInteger(limit) ||
    limit < 0 ||
    !Number.isFinite(minGapPct) ||
    minGapPct < 0
  ) {
    throw Errors.fromResponse(400, { error: 'Invalid comparison options' })
  }

  if (!playerName || !guildCode) {
    throw Errors.fromResponse(400, {
      error: 'player_name and guild_code are required'
    })
  }

  try {
    const authSupabase = await db()
    const user = await requireSessionUser(authSupabase, () =>
      Errors.fromResponse(401, { error: 'Authentication required' })
    )

    const accessLevels = await getUserAccessLevels(user.id)
    if (accessLevels.guild_code !== guildCode && !accessLevels.is_app_admin) {
      throw Errors.fromResponse(403, {
        error: 'You can only view performance gaps for your own guild'
      })
    }

    await requireFeatureAccess(
      user.id,
      'meta_atlas',
      'Meta Atlas feature access required'
    )

    const supabase = serviceDb()
    if (!season) {
      const current = await supabase.rpc('get_current_season')
      if (current.error || !current.data)
        throw Errors.fromResponse(500, {
          error: 'Failed to resolve current season'
        })
      season = current.data
    }

    const { data: playerTeams, error: playerError } = await supabase.rpc(
      'get_player_team_usage',
      {
        p_player_name: playerName,
        p_guild_code: guildCode,
        p_season: season
      }
    )

    if (playerError || !playerTeams) {
      logger.error({ error: playerError }, 'Player teams error')
      throw Errors.fromResponse(500, {
        error: 'Failed to fetch player team usage'
      })
    }
    const selectedSeason = season
    if (eligibleLineups(playerTeams.length)) await initNodeSolver()
    const { teams, compare } = prepareLineups(playerTeams)
    const hashes = [
      ...new Set(
        teams
          .filter((t) => t.attack_count >= minAttacks)
          .map((t) => t.team_hash)
      )
    ]
    const benchmarks: AtlasBenchmark[] = []
    // Bound the filter URL and page each response in a stable order.
    const batchSize = 50
    for (let start = 0; start < hashes.length; start += batchSize) {
      const batch = hashes.slice(start, start + batchSize)
      const rows = await completeRows<AtlasBenchmark>(
        (from, to) =>
          supabase
            .from('meta_atlas_data')
            .select(
              'team_hash,boss_type,rarity,set_num,encounter_index,season,damage_avg,damage_p75,damage_p90,attack_count',
              { count: 'exact' }
            )
            .eq('season', selectedSeason)
            .in('team_hash', batch)
            .gte('attack_count', MIN_BENCHMARK_ATTACKS)
            .order('team_hash')
            .order('boss_type')
            .order('encounter_index')
            .order('rarity')
            .order('set_num')
            .range(from, to),
        playerLineupKey
      )
      benchmarks.push(...rows)
    }

    return NextResponse.json({
      player_name: playerName,
      guild_code: guildCode,
      season: selectedSeason,
      ...compare(benchmarks, {
        season: selectedSeason,
        minAttacks,
        minGapPct,
        limit
      }),
      ...(teams.length
        ? {}
        : { message: 'No battle data found for this player' })
    })
  } catch (error) {
    rethrowIfAppError(error)
    logger.error({ error }, 'Performance gaps error')
    throw Errors.fromResponse(500, {
      error: 'Failed to analyze performance gaps'
    })
  }
})
