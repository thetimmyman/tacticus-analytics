import { NextRequest, NextResponse } from 'next/server'
import { requireActiveMembershipForApi } from '@/app/lib/auth'
import { completeRows } from '@/app/lib/analytics/complete-rows'
import { serviceDb } from '@/app/lib/db'
import { createComponentLogger } from '@/app/lib/logging'
import { withErrorHandler } from '@/app/lib/middleware/errorHandler'
import { Errors, rethrowIfAppError } from '@/app/lib/errors/AppError'
import { isFeatureEnabled } from '@/app/lib/utils/feature-flags'
import {
  WAR_RANKING_MAX_WARS,
  WAR_RANKING_FORMULA_VERSION,
  buildPlayerRanking,
  type RankingBattleRow,
  type WarExclusion
} from '@/app/lib/war/war-ranking'
import {
  crossCheckZoneEvents,
  type ZoneEventRow
} from '@/app/lib/war/zone-chronology'
import { captureScoreCap } from '@/app/(dashboard)/wars/[warId]/board/board-utils'

const logger = createComponentLogger('api.wars.analytics.player-ranking')

const DEFAULT_WAR_COUNT = 6

/**
 * War leaderboard (formula war-ranking-v1). The guild comes from the caller's active
 * membership, never the body; serviceDb is reached only after that check.
 */
export const POST = withErrorHandler(async (request: NextRequest) => {
  if (!isFeatureEnabled('warPlayerRanking')) {
    throw Errors.fromResponse(404, { error: 'Not found' })
  }

  const { profile } = await requireActiveMembershipForApi()

  try {
    const guildCode = profile.guild_code
    if (!guildCode) {
      throw Errors.fromResponse(400, { error: 'No guild associated with user' })
    }

    // Parse errors, null, arrays and non-objects all become {}.
    const parsed = await request.json().catch(() => null)
    const body: Record<string, unknown> =
      parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : {}
    const formulaVersion = body['formulaVersion']
    const warCountRaw = body['warCount']
    if (
      formulaVersion != null &&
      formulaVersion !== WAR_RANKING_FORMULA_VERSION
    ) {
      throw Errors.fromResponse(400, {
        error: `Unknown formulaVersion; supported: ${WAR_RANKING_FORMULA_VERSION}`
      })
    }
    const warCount = Math.min(
      WAR_RANKING_MAX_WARS,
      Math.max(
        1,
        typeof warCountRaw === 'number' && Number.isFinite(warCountRaw)
          ? Math.floor(warCountRaw)
          : DEFAULT_WAR_COUNT
      )
    )

    const season = body['warSeason']
    if (
      season != null &&
      (typeof season !== 'number' ||
        !Number.isSafeInteger(season) ||
        season < 0 ||
        season > 2147483647)
    ) {
      throw Errors.fromResponse(400, { error: 'Invalid war season' })
    }
    const supabase = serviceDb()

    let matches = supabase
      .from('guild_war_matches')
      .select('war_id, opponent_guild_name, war_season, war_end_date')
      .eq('guild_code', guildCode)
      .eq('war_status', 'completed')
    if (season != null) matches = matches.eq('war_season', season)
    const { data: warRows, error: warError } = await matches
      .order('war_end_date', { ascending: false, nullsFirst: false })
      .order('war_id', { ascending: false })
      .limit(warCount)

    if (warError) {
      logger.error({ error: warError, guildCode }, 'Failed to fetch wars')
      throw Errors.fromResponse(500, { error: 'Failed to fetch wars' })
    }

    const wars = warRows ?? []
    const warIds = wars
      .map((w) => w.war_id)
      .filter((id): id is string => typeof id === 'string' && id.length > 0)
    if (warIds.length === 0) {
      return NextResponse.json({
        formulaVersion: WAR_RANKING_FORMULA_VERSION,
        wars: [],
        players: [],
        excludedWars: [],
        excludedBattles: {
          'no-result': 0,
          'no-before-hp': 0,
          'no-defenders-alive': 0
        },
        scoredBattles: 0,
        zoneEventPopulation: 0
      })
    }

    // A server page can be shorter than the requested range. Without
    // the full set, an event on the last page can change the ranking.
    const maxBattleRows = 100_000
    const battles = (await completeRows(
      (from, to) => {
        if (from >= maxBattleRows)
          throw Errors.fromResponse(500, { error: 'Battle set too large' })
        return supabase
          .from('guild_war_battles')
          .select(
            'id, war_id, zone_id, player_id:attacker_player_id, player_name:attacker_player_name, is_guild_member, defender_player_id, score_earned, attempt_result, attempt_end_time, buffs, attacker_units_json, defender_units_json, attacker_units_lost',
            { count: 'exact' }
          )
          .eq('guild_code', guildCode)
          .in('war_id', warIds)
          .eq('attempt_status', 'completed')
          .order('attempt_end_time', { ascending: true })
          .order('id', { ascending: true })
          .range(from, Math.min(to, maxBattleRows - 1))
      },
      (row) => row.id
    )) as unknown as RankingBattleRow[]
    const events = (await completeRows(
      (from, to) =>
        supabase
          .from('guild_war_zone_events')
          .select('id, war_id, zone_id, event_type', { count: 'exact' })
          .eq('guild_code', guildCode)
          .in('war_id', warIds)
          .order('id', { ascending: true })
          .range(from, to),
      (row) => row.id
    )) as unknown as ZoneEventRow[]

    // Always log the examined population: a clean report over 0 rows checked nothing.
    const crossCheck = crossCheckZoneEvents(battles, events)
    logger.info(
      {
        guildCode,
        wars: warIds.length,
        battles: battles.length,
        zoneEventPopulation: crossCheck.eventPopulation,
        crossCheckSkipped: crossCheck.skipped,
        checkedEvents: crossCheck.checkedEvents,
        matchedEvents: crossCheck.matchedEvents,
        incompleteWars: crossCheck.incompleteWarIds
      },
      'player-ranking zone-events cross-check'
    )
    const excludedWars: WarExclusion[] = crossCheck.incompleteWarIds.map(
      (warId) => ({
        warId,
        reason:
          'zone-events-mismatch: a destroyed zone has no detected capture — battle records for this war are incomplete'
      })
    )

    const capByWarId = new Map<string, number>()
    for (const warId of warIds) {
      const scores = battles
        .filter(
          (b) =>
            b.war_id === warId &&
            b.is_guild_member === true &&
            typeof b.score_earned === 'number' &&
            b.score_earned > 0
        )
        .map((b) => b.score_earned as number)
      capByWarId.set(warId, captureScoreCap(scores))
    }

    const ranking = buildPlayerRanking(battles, excludedWars, capByWarId)

    return NextResponse.json({
      ...ranking,
      wars: wars.filter((w) => !crossCheck.incompleteWarIds.includes(w.war_id)),
      zoneEventPopulation: crossCheck.eventPopulation
    })
  } catch (error) {
    rethrowIfAppError(error)
    logger.error({ error }, 'player-ranking API error')
    throw Errors.fromResponse(500, { error: 'Internal server error' })
  }
})
