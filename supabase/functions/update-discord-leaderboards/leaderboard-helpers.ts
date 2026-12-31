import { logger } from '../_shared/logger.ts'

export interface LeaderboardBattleRow {
  cluster_code?: string | null
  Guild?: string | null
  set?: number | string | null
  rarity?: string | null
  heroDetails?: string | null
  machineOfWarDetails?: string | null
  userId?: string | null
  displayName?: string | null
  damageDealt: number
  type?: string | null
  Name?: string | null
  encounterIndex?: number | string | null
}

export type ProcessedBattle = Omit<LeaderboardBattleRow, 'encounterIndex'> & {
  bossCode: string
  position: string
  encounterIndex: number
  teamHash: string
}

type EmojiMap = ReadonlyMap<string, string>

export { formatTimestamp as formatLeaderboardTimestamp } from '../_shared/formatters.ts'

export function createTeamHash(
  heroDetails: string | null | undefined,
  machineOfWarDetails: string | null | undefined,
  parse = JSON.parse
) {
  let heroString = 'null'
  if (heroDetails) {
    try {
      const heroes = parse(heroDetails)
      if (Array.isArray(heroes)) {
        heroString = heroes
          .map((hero) => hero.unitId || hero.name || '')
          .filter(Boolean)
          .sort()
          .join(',')
      }
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error)
      logger.warn(
        `[update-discord-leaderboards] Failed to parse heroDetails JSON: ${reason}`
      )
    }
  }

  let mowString = 'null'
  if (machineOfWarDetails) {
    try {
      const mow = parse(machineOfWarDetails)
      mowString = mow.unitId || mow.name || 'null'
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error)
      logger.warn(
        `[update-discord-leaderboards] Failed to parse machineOfWarDetails JSON: ${reason}`
      )
    }
  }
  return `heroes:${heroString}_mow:${mowString}`
}

export function formatTeam(
  heroDetails: string | null | undefined,
  machineOfWarDetails: string | null | undefined,
  emojiMap: EmojiMap,
  parse = JSON.parse
) {
  const teamParts: string[] = []
  if (heroDetails) {
    try {
      const heroes = parse(heroDetails)
      if (Array.isArray(heroes)) {
        const heroEmojis = [...heroes]
          .sort((a, b) => {
            const aId = a.unitId || a.name || ''
            const bId = b.unitId || b.name || ''
            return aId.localeCompare(bId)
          })
          .map((hero) => {
            const id = hero.unitId || hero.name
            return emojiMap.get(id) || id
          })
          .filter(Boolean)
        if (heroEmojis.length > 0) teamParts.push(heroEmojis.join(' '))
      }
    } catch (error) {
      logger.error('Error parsing heroes:', error)
    }
  }

  try {
    if (machineOfWarDetails) {
      const mow = parse(machineOfWarDetails)
      const mowId = mow.unitId || mow.name
      const mowEmoji = emojiMap.get(mowId) || mowId
      if (mowEmoji) teamParts.push(mowEmoji)
    }
  } catch (error) {
    logger.error('Error parsing MOW:', error)
  }
  return teamParts.length > 0 ? teamParts.join(' & ') : 'No team data'
}

export const delay = (ms: number) =>
  new Promise((resolve) => setTimeout(resolve, ms))

type Board = Map<string, Map<string, ProcessedBattle>>

// Update both scopes in query order. Merging finished guild boards would
// lose the first insertion order of players who moved between guilds.
export function indexLeaderboards(
  battles: LeaderboardBattleRow[],
  activeGuilds: string[],
  clusterCode: string | null,
  emojiMap: EmojiMap
) {
  const guilds = new Map<string, Board>()
  for (const guild of activeGuilds) guilds.set(guild, new Map())
  const cluster: Board = new Map()
  const decoded = new Map<string, ReturnType<typeof JSON.parse>>()
  const parse = (raw: string) => {
    if (!decoded.has(raw)) decoded.set(raw, JSON.parse(raw))
    return decoded.get(raw)
  }
  const hashes = new Map<string, Map<string, string>>()
  for (const entry of battles) {
    if (
      clusterCode === null
        ? entry.cluster_code
        : entry.cluster_code !== clusterCode
    )
      continue
    const guild = entry.Guild == null ? undefined : guilds.get(entry.Guild)
    if (!guild && clusterCode === null) continue
    const setNum = parseInt(String(entry.set)) || 0
    const encounterIndex = parseInt(String(entry.encounterIndex)) || 0
    const bossCode = `${entry.rarity === 'Mythic' ? 'M' : 'L'}${setNum + 1}`
    const position = encounterIndex === 0 ? 'Main' : `Prime${encounterIndex}`
    const bossKey = `${bossCode}_${position}`
    // Key on userId so a renamed player stays one entry.
    const heroes = entry.heroDetails || ''
    const machine = entry.machineOfWarDetails || ''
    const machines = hashes.get(heroes) ?? new Map<string, string>()
    let teamHash = machines.get(machine)
    if (teamHash === undefined) {
      teamHash = createTeamHash(heroes, machine, parse)
      machines.set(machine, teamHash)
      hashes.set(heroes, machines)
    }
    const stablePlayerId =
      entry.userId ??
      `${(entry.Guild || '').trim().toUpperCase()}::${(entry.displayName || '').trim().toLowerCase()}`
    const uniqueKey = `${stablePlayerId}_${teamHash}`
    const hit = { ...entry, bossCode, position, encounterIndex, teamHash }
    if (guild) record(guild, bossKey, uniqueKey, hit)
    if (clusterCode !== null) record(cluster, bossKey, uniqueKey, hit)
  }
  return {
    guilds,
    cluster,
    team: (hit: ProcessedBattle) =>
      formatTeam(hit.heroDetails, hit.machineOfWarDetails, emojiMap, parse)
  }
}

function record(board: Board, boss: string, key: string, hit: ProcessedBattle) {
  const players = board.get(boss) ?? new Map<string, ProcessedBattle>()
  const prior = players.get(key)
  if (!prior || prior.damageDealt < hit.damageDealt) players.set(key, hit)
  board.set(boss, players)
}

export function topFive(battles: Map<string, ProcessedBattle>) {
  const best: ProcessedBattle[] = []
  for (const hit of battles.values()) {
    if (!Number.isFinite(hit.damageDealt)) {
      return [...battles.values()]
        .sort((a, b) => b.damageDealt - a.damageDealt)
        .slice(0, 5)
    }
    let i = best.length
    while (i && best[i - 1]!.damageDealt < hit.damageDealt) i--
    if (i < 5) {
      best.splice(i, 0, hit)
      if (best.length > 5) best.pop()
    }
  }
  return best
}

export function getSortedBossKeys(
  bossBattles: Map<string, Map<string, ProcessedBattle>>
) {
  return Array.from(bossBattles.keys()).sort((a, b) => {
    const [aCode, aPos] = a.split('_')
    const [bCode, bPos] = b.split('_')
    const aPrefix = aCode.charAt(0)
    const bPrefix = bCode.charAt(0)
    const aLevelNum = parseInt(aCode.substring(1))
    const bLevelNum = parseInt(bCode.substring(1))
    if (aPrefix !== bPrefix) return aPrefix === 'L' ? -1 : 1
    if (aLevelNum !== bLevelNum) return aLevelNum - bLevelNum
    const positionOrder: Record<string, number> = {
      Main: 0,
      Prime1: 1,
      Prime2: 2
    }
    return (positionOrder[aPos] ?? 999) - (positionOrder[bPos] ?? 999)
  })
}
