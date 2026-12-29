import { plannerBatch } from '../../../packages/solver-core/src/wasmLoader.ts'
import type { EOTGRData } from '@tacticus/app-core/types'

export type BattleRow = Pick<
  EOTGRData,
  | 'Season'
  | 'userId'
  | 'displayName'
  | 'Name'
  | 'damageDealt'
  | 'rarity'
  | 'encounterId'
  | 'damageType'
  | 'remainingHp'
  | 'maxHp'
>

interface DamageStat {
  total: number
  count: number
}

export function eligibleHistory(size: number) {
  return size >= 256 && size <= 100_000
}

function indexOfKey(keys: Map<string, number>, key: string) {
  const known = keys.get(key)
  if (known !== undefined) return known
  const index = keys.size
  keys.set(key, index)
  return index
}

function batchHistory(rows: BattleRow[]) {
  const batch = plannerBatch('historical_performance')
  if (!batch) return null
  const players = new Map<string, number>()
  const bosses = new Map<string, number>()
  const hits: BattleRow[] = []
  const input = new Float64Array(rows.length * 4)
  for (const row of rows) {
    const {
      userId,
      displayName,
      Name,
      Season,
      damageDealt,
      remainingHp,
      maxHp
    } = row
    if (!userId || !displayName || !Name || !Season || damageDealt == null)
      continue
    if (remainingHp === 0 && (maxHp ?? 0) > 0 && damageDealt < (maxHp ?? 0))
      continue
    const season = Number(Season)
    // Noncanonical text can produce distinct groups with equal parseInt ranks.
    if (
      !Number.isSafeInteger(season) ||
      String(season) !== Season ||
      !Number.isFinite(damageDealt) ||
      damageDealt <= 0 ||
      userId in Object.prototype ||
      Name in Object.prototype
    )
      return null
    const offset = hits.length * 4
    input[offset] = indexOfKey(players, userId)
    input[offset + 1] = indexOfKey(bosses, Name)
    input[offset + 2] = season
    input[offset + 3] = damageDealt
    hits.push(row)
  }
  if (!eligibleHistory(hits.length)) return null
  const scores = batch(input.subarray(0, hits.length * 4))
  if (scores.length !== hits.length) return null
  const result: Record<string, Record<string, number>> = {}
  for (const [i, score] of scores.entries()) {
    if (Number.isNaN(score)) continue
    const row = hits[i]
    if (!row?.userId || !row.Name || !Number.isFinite(score)) return null
    const byBoss = (result[row.userId] ??= {})
    if (row.Name in byBoss) return null
    byBoss[row.Name] = score
  }
  return Object.keys(result).length === players.size ? result : null
}

export function historicalPerformance(
  battleData: BattleRow[],
  playerIdToName: Record<string, string>
) {
  if (eligibleHistory(battleData.length)) {
    try {
      const result = batchHistory(battleData)
      if (result) return result
    } catch {
      // Keep the reference calculation available during rollout.
    }
  }
  const playerBossSeasonData: Record<
    string,
    Record<string, Record<string, DamageStat>>
  > = {}
  const guildBossSeasonData: Record<string, Record<string, DamageStat>> = {}
  battleData.forEach((row) => {
    const isSweep =
      row.remainingHp === 0 &&
      (row.maxHp ?? 0) > 0 &&
      (row.damageDealt ?? 0) < (row.maxHp ?? 0)
    if (isSweep) return

    const playerId = row.userId
    const playerName = row.displayName
    const bossName = row.Name
    const season = row.Season
    const damage = row.damageDealt

    if (!playerId || !playerName) return

    if (!playerIdToName[playerId]) {
      playerIdToName[playerId] = playerName
    }

    if (!bossName || !season || damage == null) return

    if (!playerBossSeasonData[playerId]) {
      playerBossSeasonData[playerId] = {}
    }
    if (!playerBossSeasonData[playerId][bossName]) {
      playerBossSeasonData[playerId][bossName] = {}
    }
    if (!playerBossSeasonData[playerId][bossName][season]) {
      playerBossSeasonData[playerId][bossName][season] = {
        total: 0,
        count: 0
      }
    }

    playerBossSeasonData[playerId][bossName][season].total += damage
    playerBossSeasonData[playerId][bossName][season].count += 1

    if (!guildBossSeasonData[bossName]) {
      guildBossSeasonData[bossName] = {}
    }
    if (!guildBossSeasonData[bossName][season]) {
      guildBossSeasonData[bossName][season] = { total: 0, count: 0 }
    }
    guildBossSeasonData[bossName][season].total += damage
    guildBossSeasonData[bossName][season].count += 1
  })

  const result: Record<string, Record<string, number>> = {}

  Object.entries(playerBossSeasonData).forEach(([playerId, bosses]) => {
    result[playerId] = {}

    Object.entries(bosses).forEach(([bossName, seasons]) => {
      const sortedSeasons = Object.keys(seasons).sort(
        (a, b) => parseInt(b, 10) - parseInt(a, 10)
      )
      const mostRecentSeason = sortedSeasons[0]

      if (mostRecentSeason) {
        const playerData = seasons[mostRecentSeason]
        if (!playerData || playerData.count === 0) return
        const playerAvg = playerData.total / playerData.count

        const guildData = guildBossSeasonData[bossName]?.[mostRecentSeason]
        if (guildData && guildData.count > 0) {
          const guildAvg = guildData.total / guildData.count

          const avgVsGuildPct = (playerAvg / guildAvg - 1) * 100

          const playerResult = result[playerId]
          if (playerResult) {
            playerResult[bossName] = avgVsGuildPct
          }
        }
      }
    })
  })

  return result
}
