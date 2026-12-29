import { db } from '@/app/lib/db'
import { createComponentLogger } from '@/app/lib/logging'
const logger = createComponentLogger('lib.data.historical-boss-performance')
import { getCurrentDisplayName } from '@/app/lib/utils/player-resolution'
import { initNodeSolver } from '../boss-assignments/init-node-solver'
import {
  eligibleHistory,
  historicalPerformance,
  type BattleRow
} from './historical-performance-model'

export interface HistoricalBossPerformance {
  player_id: string
  player_name: string
  boss_name: string
  avg_vs_guild_pct: number // >0 = above guild avg
  battle_count: number
  season: string
}

export async function getComprehensiveHistoricalPerformance(
  guildCode: string
): Promise<Record<string, Record<string, number>>> {
  try {
    const supabase = await db()

    // Season is TEXT ('99' sorts before '100'), so the row cap would drop the newest rows.
    const { data: battleData, error } = (await supabase
      .from('EOT_GR_data')
      .select(
        'Season, userId, displayName, Name, damageDealt, rarity, encounterId, damageType, remainingHp, maxHp'
      )
      .eq('Guild', guildCode)
      .eq('damageType', 'Battle')
      .in('rarity', ['Legendary', 'Mythic'])
      .gt('damageDealt', 0)
      .order('startedOn', { ascending: false })) as {
      data: BattleRow[] | null
      error: Error | null
    }

    if (error) {
      logger.error({ err: error }, 'Error fetching historical battle data:')
      throw error
    }

    if (!battleData || battleData.length === 0) {
      return {}
    }

    const playerIdToName: Record<string, string> = {}
    const allPlayerIds = new Set<string>()

    battleData.forEach((row) => {
      if (row.userId) {
        allPlayerIds.add(row.userId)
      }
    })

    // Batch players with exactly one is_current mapping; the rest use the per-player fallback.
    const playerIdList = Array.from(allPlayerIds)
    const currentNameById = new Map<string, string>()
    const currentRowCount = new Map<string, number>()
    if (playerIdList.length > 0) {
      const { data: currentRows, error: currentErr } = await supabase
        .from('player_mapping')
        .select('player_id, display_name')
        .in('player_id', playerIdList)
        .eq('is_current', true)
      if (currentErr) {
        logger.warn(
          { err: currentErr },
          'Batch current-name resolution failed; falling back per player'
        )
      } else {
        currentRows?.forEach((row) => {
          if (!row.player_id) return
          currentRowCount.set(
            row.player_id,
            (currentRowCount.get(row.player_id) ?? 0) + 1
          )
          if (row.display_name) {
            currentNameById.set(row.player_id, row.display_name)
          }
        })
      }
    }

    for (const playerId of allPlayerIds) {
      if (currentRowCount.get(playerId) === 1) {
        const batched = currentNameById.get(playerId)
        if (batched) {
          playerIdToName[playerId] = batched
          continue
        }
      }
      try {
        const currentName = await getCurrentDisplayName(supabase, playerId)
        if (currentName) {
          playerIdToName[playerId] = currentName
        }
      } catch (error) {
        logger.warn(
          { err: error, playerId },
          'Could not resolve current player display name'
        )
      }
    }

    if (eligibleHistory(battleData.length)) await initNodeSolver()
    return historicalPerformance(battleData, playerIdToName)
  } catch (error) {
    logger.error(
      { err: error },
      'Error in getComprehensiveHistoricalPerformance:'
    )
    return {}
  }
}

export async function getHistoricalPerformanceForAssignments(
  guildCode: string,
  players: string[],
  bosses: string[]
): Promise<Record<string, Record<string, number>>> {
  try {
    const allPerformance =
      await getComprehensiveHistoricalPerformance(guildCode)

    const result: Record<string, Record<string, number>> = {}

    players.forEach((playerName) => {
      const playerPerformance = allPerformance[playerName]
      if (!playerPerformance) return
      result[playerName] = {}
      bosses.forEach((bossName) => {
        const value = playerPerformance[bossName]
        if (value !== undefined) {
          const playerResult = result[playerName]
          if (playerResult) {
            playerResult[bossName] = value
          }
        }
      })
    })

    return result
  } catch (error) {
    logger.error(
      { err: error },
      'Error fetching historical performance for assignments:'
    )
    return {}
  }
}
