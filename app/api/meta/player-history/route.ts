import { NextResponse } from 'next/server'
import { db, serviceDb } from '@/app/lib/db'
import { getUserAccessLevels } from '@/app/lib/services/feature-release-service'
import { requireFeatureAccess } from '@/app/lib/services/feature-access-gate'
import { createComponentLogger } from '@/app/lib/logging'
const logger = createComponentLogger('api.meta.player-history')
import { withErrorHandler } from '@/app/lib/middleware/errorHandler'
import { Errors, rethrowIfAppError } from '@/app/lib/errors/AppError'
import { requireSessionUser } from '@/app/lib/api/session-user'

import {
  damageHistoryTrends,
  type SeasonPerformance,
  type SeasonSummary
} from '@/app/lib/player-stats/damage-history'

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
        error: 'Failed to fetch player history',
        details: queryError.message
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

    const seasonBossMap = new Map<
      string,
      Map<string, { damages: number[]; total: number }>
    >()

    for (const row of seasonData) {
      const season = String(row.Season)
      const boss = row.Name || 'Unknown'
      const damage = row.damageDealt || 0

      if (!seasonBossMap.has(season)) {
        seasonBossMap.set(season, new Map())
      }
      const bossMap = seasonBossMap.get(season)!
      if (!bossMap.has(boss)) {
        bossMap.set(boss, { damages: [], total: 0 })
      }
      const bossData = bossMap.get(boss)!
      bossData.damages.push(damage)
      bossData.total += damage
    }

    const bossBreakdown: SeasonPerformance[] = []
    const seasonSummaries: SeasonSummary[] = []

    const sortedSeasons = Array.from(seasonBossMap.keys())
      .sort((a, b) => parseInt(b) - parseInt(a))
      .slice(0, limit)

    for (const season of sortedSeasons) {
      const bossMap = seasonBossMap.get(season)!
      let seasonTotalDamage = 0
      let seasonTotalAttacks = 0
      let bestBoss: string | null = null
      let bestBossDamage = 0

      for (const [boss, data] of bossMap) {
        const avgDamage =
          data.damages.length > 0 ? data.total / data.damages.length : 0
        const maxDamage = Math.max(...data.damages, 0)

        bossBreakdown.push({
          season,
          boss_type: boss,
          avg_damage: Math.round(avgDamage),
          total_damage: Math.round(data.total),
          total_attacks: data.damages.length,
          best_damage: Math.round(maxDamage)
        })

        seasonTotalDamage += data.total
        seasonTotalAttacks += data.damages.length

        if (data.total > bestBossDamage) {
          bestBossDamage = data.total
          bestBoss = boss
        }
      }

      seasonSummaries.push({
        season,
        total_damage: Math.round(seasonTotalDamage),
        total_attacks: seasonTotalAttacks,
        avg_damage_per_attack:
          seasonTotalAttacks > 0
            ? Math.round(seasonTotalDamage / seasonTotalAttacks)
            : 0,
        bosses_fought: bossMap.size,
        best_boss: bestBoss,
        best_boss_damage: Math.round(bestBossDamage)
      })
    }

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
