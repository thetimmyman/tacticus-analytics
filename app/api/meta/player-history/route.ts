import { NextResponse } from 'next/server'
import { db, serviceDb } from '@/app/lib/db'
import { getUserAccessLevels } from '@/app/lib/services/feature-release-service'
import { requireFeatureAccess } from '@/app/lib/services/feature-access-gate'
import { createComponentLogger } from '@/app/lib/logging'
const logger = createComponentLogger('api.meta.player-history')
import { withErrorHandler } from '@/app/lib/middleware/errorHandler'
import { Errors, rethrowIfAppError } from '@/app/lib/errors/AppError'
import { requireSessionUser } from '@/app/lib/api/session-user'

import { damageHistoryTrends } from '@/app/lib/player-stats/damage-history'
import {
  canBatchHistory,
  summarizeHistory
} from '@/app/lib/player-stats/history-batch'
import { initNodeSolver } from '@/app/lib/boss-assignments/init-node-solver'
import { plannerBatch } from '@/packages/solver-core/src/wasmLoader'

export const GET = withErrorHandler(async (request: Request) => {
  const { searchParams } = new URL(request.url)
  const playerName = searchParams.get('player_name')
  const guildCode = searchParams.get('guild_code')
  const limit = parseInt(searchParams.get('limit') || '10')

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
        error: 'You can only view player history for your own guild'
      })
    }

    await requireFeatureAccess(
      user.id,
      'meta_atlas',
      'Meta Atlas feature access required'
    )

    const supabase = serviceDb()

    // "Season" is TEXT and sorts lexically.
    const { data: seasonData, error: queryError } = await supabase
      .from('EOT_GR_data')
      .select('Season, Name, damageDealt')
      .eq('displayName', playerName)
      .eq('Guild', guildCode)
      .in('damageType', ['Battle', 'Bomb'])
      .not('Season', 'is', null)
      .order('season_num', { ascending: false })

    if (queryError) {
      logger.error(
        { playerName, guildCode, error: queryError },
        'Player history query error'
      )
      throw Errors.fromResponse(500, {
        error: 'Failed to fetch player history'
      })
    }

    if (!seasonData || seasonData.length === 0) {
      return NextResponse.json({
        player_name: playerName,
        guild_code: guildCode,
        seasons: [],
        boss_breakdown: [],
        trends: damageHistoryTrends([]),
        message: 'No historical data found for this player'
      })
    }

    const run =
      canBatchHistory(seasonData.length) && (await initNodeSolver())
        ? plannerBatch('player_history')
        : null
    const { seasonSummaries, bossBreakdown } = summarizeHistory(
      seasonData,
      limit,
      run
    )

    return NextResponse.json({
      player_name: playerName,
      guild_code: guildCode,
      seasons: seasonSummaries,
      boss_breakdown: bossBreakdown,
      trends: damageHistoryTrends(seasonSummaries)
    })
  } catch (error) {
    rethrowIfAppError(error)
    logger.error({ playerName, guildCode, error }, 'Player history error')
    throw Errors.fromResponse(500, { error: 'Failed to fetch player history' })
  }
})
