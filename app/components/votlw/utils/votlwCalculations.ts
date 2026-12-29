import type {
  BattleEntry,
  TokenUsagePlayer,
  PlayerPoints,
  SetWinner,
  SeasonResults
} from '@tacticus/app-core/votlw.types'
import { getRarityPrefix } from '@tacticus/app-core/rarity-utils'
import { applyQualifyingSweepException } from '@/app/lib/calculations/utils/sweep-helpers'

interface PlayerBattleStats {
  totalDamage: number
  effectiveTokenCount: number
  battleTokenCount: number
  firstTokenTime?: string
  sweepCount: number
  oneShotCount: number
  bombCount: number
  crashCount: number
}

export type PlayerStats = Record<string, PlayerBattleStats>

export type RawBattleEntry = BattleEntry & {
  [key: string]: unknown
}

// `offenders` is populated only when the guild opted in; empty means include everyone.
const includePlayer = (
  player: string | undefined | null,
  offenders: Set<string>
): boolean => {
  if (!player) return true
  return !offenders.has(player)
}

export const normalizeBattleEntry = (entry: RawBattleEntry): BattleEntry => {
  const getNumber = (keys: string[], fallback = 0): number => {
    for (const key of keys) {
      const value = entry[key as keyof RawBattleEntry]
      if (typeof value === 'number') {
        return value
      }
    }
    return fallback
  }

  const getString = (keys: string[]): string | undefined => {
    for (const key of keys) {
      const value = entry[key as keyof RawBattleEntry]
      if (typeof value === 'string') {
        return value
      }
    }
    return undefined
  }

  return {
    Guild: getString(['Guild', 'guild', 'guild_code']) ?? '',
    Season: getString(['Season', 'season']) ?? '',
    displayName:
      getString(['displayName', 'display_name', 'player', 'player_name']) ??
      'Unknown',
    userId: getString(['userId', 'user_id']),
    Name: getString(['Name', 'boss_name', 'Boss', 'boss']) ?? '',
    damageDealt: getNumber(['damageDealt', 'damage_dealt', 'damage']),
    damageType:
      (entry.damageType as BattleEntry['damageType']) ??
      (entry.damage_type as BattleEntry['damageType']) ??
      'Battle',
    remainingHp: getNumber(['remainingHp', 'remaining_hp', 'enemyHpLeft']),
    maxHp: getNumber(['maxHp', 'max_hp']),
    tier: getNumber(['tier'], 0),
    set: (entry.set as BattleEntry['set']) ?? getNumber(['set_number']),
    loopIndex: getNumber(['loopIndex', 'loop_index']),
    encounterId: getNumber(
      ['encounterId', 'encounter_id', 'EncounterIndex'],
      0
    ),
    encounterIndex: getNumber([
      'encounterIndex',
      'encounter_index',
      'EncounterIndex'
    ]),
    rarity: getString(['rarity']) ?? 'Legendary',
    startedOn:
      getString(['startedOn', 'started_on', 'started']) ??
      new Date().toISOString(),
    completedOn:
      getString(['completedOn', 'completed_on', 'completed']) ??
      new Date().toISOString()
  }
}

const isLastHit = (entry: BattleEntry) => {
  return entry.damageType === 'Battle' && entry.remainingHp === 0
}

// Rarity index as `loopFromTier` expresses it (4 = Legendary, 5 = Mythic); null off the ladder.
const rarityRank = (rarity: string): number | null =>
  rarity === 'Legendary' ? 4 : rarity === 'Mythic' ? 5 : null

// Sweeps finish weakened bosses: excluded from averages, counted separately.
const isSweep = (entry: BattleEntry) => {
  return (
    entry.damageType === 'Battle' &&
    entry.remainingHp === 0 &&
    entry.maxHp > 0 &&
    entry.damageDealt < entry.maxHp
  )
}

// One-shots kill from full HP, so they DO count toward averages.
const isOneShot = (entry: BattleEntry) =>
  entry.damageType === 'Battle' &&
  entry.remainingHp === 0 &&
  typeof entry.maxHp === 'number' &&
  entry.maxHp > 0 &&
  (entry.damageDealt ?? 0) >= entry.maxHp

const isCrash = (entry: BattleEntry) => {
  return entry.damageType === 'Battle' && (entry.damageDealt ?? 0) <= 0
}

function nearMissStage(entry: BattleEntry) {
  const stage = Number(entry.set)
  const prefix = getRarityPrefix(entry.rarity)
  if (
    !prefix ||
    !String(entry.set).trim() ||
    !Number.isInteger(stage) ||
    stage < 0
  )
    return ''
  return prefix + (stage + 1)
}

const tokenTime = (row: BattleEntry) => row.startedOn || row.completedOn || ''

// Strict comparisons keep the first tied row, except for the last token.
function tokenTimes(rows: BattleEntry[]) {
  const earliest = new Map<string, { row: BattleEntry; time: number }>()
  let first: BattleEntry | undefined
  let last: BattleEntry | undefined
  let min = Infinity,
    max = -Infinity
  for (const row of rows) {
    const time = Date.parse(tokenTime(row))
    if (!Number.isFinite(time)) {
      // Keep the legacy stable-sort behavior for missing or malformed dates.
      const compare = (a: BattleEntry, b: BattleEntry) =>
        Date.parse(tokenTime(a)) - Date.parse(tokenTime(b))
      const dated = rows.filter(tokenTime).sort(compare)
      earliest.clear()
      for (const entry of [...rows].sort(compare)) {
        if (!earliest.has(entry.displayName) && tokenTime(entry))
          earliest.set(entry.displayName, {
            row: entry,
            time: Date.parse(tokenTime(entry))
          })
      }
      return { first: dated[0], last: dated.at(-1), earliest }
    }
    if (time < min) {
      first = row
      min = time
    }
    if (time >= max) {
      last = row
      max = time
    }
    const prev = earliest.get(row.displayName)
    if (!prev || time < prev.time) earliest.set(row.displayName, { row, time })
  }
  return { first, last, earliest }
}

const calculateSeasonAwards = (
  times: ReturnType<typeof tokenTimes>,
  bombData: BattleEntry[],
  allBattleData: BattleEntry[],
  offenders: Set<string>,
  mostImprovedOverride?: SeasonResults['mostImproved']
): SeasonResults => {
  // Eligible players always outrank excluded ones. If everyone is
  // excluded, keep the original overall winner.
  function wins(player: string, current: string | undefined, better: boolean) {
    if (current === undefined) return true
    const eligible = includePlayer(player, offenders)
    return eligible === includePlayer(current, offenders) ? better : eligible
  }
  let bestBomb: BattleEntry | undefined
  let worstBombResult: BattleEntry | undefined
  for (const bomb of bombData) {
    if (!(bomb.damageDealt > 0)) continue
    if (
      wins(
        bomb.displayName,
        bestBomb?.displayName,
        bomb.damageDealt > (bestBomb?.damageDealt ?? 0)
      )
    )
      bestBomb = bomb
    if (
      wins(
        bomb.displayName,
        worstBombResult?.displayName,
        bomb.damageDealt < (worstBombResult?.damageDealt ?? Infinity)
      )
    )
      worstBombResult = bomb
  }
  let almostHadHimBattle: BattleEntry | undefined
  const killerCounts: Record<string, number> = {}
  const token = (row?: BattleEntry) =>
    row
      ? { player: row.displayName, time: tokenTime(row) }
      : { player: '', time: '' }
  const firstToken = token(times.first)
  const lastToken = token(times.last)
  const playerDamageStats: {
    [key: string]: { damage: number; tokens: number }
  } = {}
  allBattleData.forEach((b) => {
    if (isLastHit(b))
      killerCounts[b.displayName] = (killerCounts[b.displayName] || 0) + 1
    if (
      b.remainingHp > 0 &&
      wins(
        b.displayName,
        almostHadHimBattle?.displayName,
        b.remainingHp < (almostHadHimBattle?.remainingHp ?? Infinity)
      )
    )
      almostHadHimBattle = b
    const stats =
      playerDamageStats[b.displayName] ??
      (playerDamageStats[b.displayName] = { damage: 0, tokens: 0 })
    stats.damage += b.damageDealt
    stats.tokens += 1
  })

  // One battle is no average, so this honor needs two, like the medals.
  let tokenEfficiency: SeasonResults['tokenEfficiency'] | undefined
  for (const [player, stats] of Object.entries(playerDamageStats)) {
    if (stats.tokens < 2) continue
    const ratio = Math.round(stats.damage / stats.tokens)
    if (
      wins(
        player,
        tokenEfficiency?.player,
        ratio > (tokenEfficiency?.ratio ?? 0)
      )
    )
      tokenEfficiency = { player, ratio }
  }
  let topKillerEntry: [string, number] | undefined
  for (const entry of Object.entries(killerCounts)) {
    if (
      wins(entry[0], topKillerEntry?.[0], entry[1] > (topKillerEntry?.[1] ?? 0))
    )
      topKillerEntry = entry
  }

  return {
    topKiller: topKillerEntry
      ? { player: topKillerEntry[0], value: topKillerEntry[1] }
      : undefined,
    bestBomber: bestBomb
      ? { player: bestBomb.displayName, value: bestBomb.damageDealt }
      : undefined,
    worstBomb: worstBombResult
      ? {
          player: worstBombResult.displayName,
          value: worstBombResult.damageDealt
        }
      : undefined,
    almostHadHim: almostHadHimBattle
      ? {
          player: almostHadHimBattle.displayName,
          boss: nearMissStage(almostHadHimBattle),
          enemy: almostHadHimBattle.Name,
          hpLeft: almostHadHimBattle.remainingHp ?? 0
        }
      : undefined,
    firstToken,
    lastToken,
    tokenEfficiency: tokenEfficiency ?? { player: '', ratio: 0 },
    mostImproved: mostImprovedOverride ?? { player: '', improvementPct: 0 },
    mostDamage: { player: '', damage: 0 },
    bombMaster: { player: '', bombs: 0 },
    legendarySlayer: { player: '', kills: 0 },
    sideBossSlayer: { player: '', kills: 0 }
  }
}

// Set winners per boss level, mirroring the SQL RPC `get_votlw_set_winners`: looped bosses
// only, no crashes, sweep-free averages plus qualifying sweeps, 2+ meaningful battles to
// qualify. Baselines use every player; the offender filter applies only to winner selection.
export const calculateSetWinners = (
  battleData: BattleEntry[],
  offenders: Set<string>
): SetWinner[] => {
  // Crashes never count (SQL: `damageDealt > 0`).
  const nonCrashData = battleData.filter((d) => (d.damageDealt ?? 0) > 0)

  // Mirrors the RPC's `loop_start` CTE: the lowest (rarity, set) seen at
  // loopIndex >= 1 is the restart point; bosses below it are excluded.
  const loopStart = nonCrashData.reduce<{ rank: number; set: number } | null>(
    (lowest, entry) => {
      if (entry.damageType !== 'Battle') return lowest
      const rank = rarityRank(entry.rarity)
      if (rank === null || (entry.loopIndex ?? 0) < 1) return lowest
      const parsed =
        typeof entry.set === 'number' ? entry.set : parseInt(entry.set, 10)
      const point = { rank, set: Number.isFinite(parsed) ? parsed : 0 }
      if (!lowest) return point
      if (point.rank !== lowest.rank)
        return point.rank < lowest.rank ? point : lowest
      return point.set < lowest.set ? point : lowest
    },
    null
  )

  const setAwards = (
    rarity: 'Legendary' | 'Mythic',
    setNum: number
  ): boolean => {
    if (!loopStart) return true
    const rank = rarityRank(rarity)
    if (rank === null) return true
    return (
      rank > loopStart.rank ||
      (rank === loopStart.rank && setNum >= loopStart.set)
    )
  }

  // Main and side membership are independent in the RPC payload.
  const buckets = new Map<string, BattleEntry[]>()
  function add(key: string, row: BattleEntry) {
    const group = buckets.get(key)
    if (group) group.push(row)
    else buckets.set(key, [row])
  }
  for (const row of nonCrashData) {
    const set = typeof row.set === 'number' ? row.set : parseInt(row.set)
    const key = row.rarity + set
    if (row.encounterId === 0) add(key, row)
    const side =
      typeof row.encounterIndex === 'number'
        ? row.encounterIndex
        : row.encounterId
    if (side === 1 || side === 2) add(key + '/' + side, row)
  }

  const results: SetWinner[] = []

  const toTime = (entry: BattleEntry): number =>
    new Date(entry.startedOn || entry.completedOn || '').getTime()

  interface AdjustedPlayer {
    player: string
    adjAvg: number | null
    adjCount: number
    totalDamage: number
    tokenCount: number
    firstTokenTime?: string
  }

  // Two-pass like the SQL RPC: sweep-free baseline over ALL players, then add each
  // player's sweeps with damage >= GREATEST(own non-sweep avg, baseline).
  const adjustPlayers = (rows: BattleEntry[]): AdjustedPlayer[] => {
    interface EncounterPlayerStats {
      nonSweepTotal: number
      nonSweepCount: number
      sweepDamages: number[]
      totalDamage: number
      tokenCount: number
      firstTokenTime?: string
    }

    const perPlayer: { [key: string]: EncounterPlayerStats } = {}
    let baselineTotal = 0
    let baselineCount = 0

    rows.forEach((d) => {
      const stats =
        perPlayer[d.displayName] ??
        (perPlayer[d.displayName] = {
          nonSweepTotal: 0,
          nonSweepCount: 0,
          sweepDamages: [],
          totalDamage: 0,
          tokenCount: 0,
          firstTokenTime: d.startedOn || d.completedOn || undefined
        })
      stats.totalDamage += d.damageDealt || 0
      stats.tokenCount += 1
      if (!isSweep(d) || isOneShot(d)) {
        stats.nonSweepTotal += d.damageDealt || 0
        stats.nonSweepCount += 1
        baselineTotal += d.damageDealt || 0
        baselineCount += 1
      } else {
        stats.sweepDamages.push(d.damageDealt || 0)
      }
    })

    const referenceAvg = baselineCount > 0 ? baselineTotal / baselineCount : 0

    return Object.entries(perPlayer).map(([player, stats]) => {
      const playerNonSweepAvg =
        stats.nonSweepCount > 0 ? stats.nonSweepTotal / stats.nonSweepCount : 0
      const { adjustedDamage, adjustedCount } = applyQualifyingSweepException(
        stats.nonSweepTotal,
        stats.nonSweepCount,
        stats.sweepDamages,
        referenceAvg,
        playerNonSweepAvg
      )
      return {
        player,
        adjAvg: adjustedCount > 0 ? adjustedDamage / adjustedCount : null,
        adjCount: adjustedCount,
        totalDamage: stats.totalDamage,
        tokenCount: stats.tokenCount,
        firstTokenTime: stats.firstTokenTime
      }
    })
  }

  const byAdjustedAvg = (a: AdjustedPlayer, b: AdjustedPlayer): number => {
    if ((b.adjAvg ?? 0) !== (a.adjAvg ?? 0)) {
      return (b.adjAvg ?? 0) - (a.adjAvg ?? 0)
    }
    // Tie-breakers: more meaningful battles, then earlier first token.
    if (b.adjCount !== a.adjCount) {
      return b.adjCount - a.adjCount
    }
    const timeA = a.firstTokenTime
      ? new Date(a.firstTokenTime).getTime()
      : Infinity
    const timeB = b.firstTokenTime
      ? new Date(b.firstTokenTime).getTime()
      : Infinity
    return timeA - timeB
  }

  const processRarity = (rarity: 'Legendary' | 'Mythic', prefix: string) => {
    const sets = [0, 1, 2, 3, 4]
    sets.forEach((setNum) => {
      // Single-pass bosses emit no row, matching the RPC.
      if (!setAwards(rarity, setNum)) {
        return
      }

      const key = rarity + setNum
      const setData = buckets.get(key) ?? []

      if (setData.length === 0) {
        results.push({
          set: setNum,
          rarity,
          levelString: `${prefix}${setNum + 1}`,
          bossName: 'Unknown Boss',
          gold: '',
          goldValue: 0,
          silver: '',
          silverValue: 0,
          bronze: '',
          bronzeValue: 0,
          mostDamage: '',
          mostDamageValue: 0,
          sideBoss1: '',
          sideBoss1Value: 0,
          sideBoss2: '',
          sideBoss2Value: 0,
          biggestHit: '',
          biggestHitValue: 0
        })
        return
      }

      const bossName = setData[0]?.Name || 'Unknown Boss'

      // Sort only the private bucket, after choosing the original boss name.
      setData.sort((a, b) => toTime(a) - toTime(b))
      const adjustedMainPlayers = adjustPlayers(setData)

      // Medals need 2+ meaningful battles (non-sweeps plus qualifying sweeps).
      const qualifiedPlayers = adjustedMainPlayers
        .filter(
          (entry) =>
            entry.adjCount > 1 &&
            entry.adjAvg !== null &&
            includePlayer(entry.player, offenders)
        )
        .sort(byAdjustedAvg)

      // SQL parity: no medal qualifiers means no awards for the set at all.
      if (qualifiedPlayers.length === 0) {
        results.push({
          set: setNum,
          rarity,
          levelString: `${prefix}${setNum + 1}`,
          bossName,
          gold: '',
          goldValue: 0,
          silver: '',
          silverValue: 0,
          bronze: '',
          bronzeValue: 0,
          mostDamage: '',
          mostDamageValue: 0,
          sideBoss1: '',
          sideBoss1Value: 0,
          sideBoss2: '',
          sideBoss2Value: 0,
          biggestHit: '',
          biggestHitValue: 0
        })
        return
      }

      // Total damage winners: all players, sweeps included (SQL `total_damage_ranked`).
      const totalDamageWinners = adjustedMainPlayers
        .filter((entry) => includePlayer(entry.player, offenders))
        .sort((a, b) => {
          if (b.totalDamage !== a.totalDamage) {
            return b.totalDamage - a.totalDamage
          }
          // Tie-breakers: more tokens, then earlier first token.
          if (b.tokenCount !== a.tokenCount) {
            return b.tokenCount - a.tokenCount
          }
          const timeA = a.firstTokenTime
            ? new Date(a.firstTokenTime).getTime()
            : Infinity
          const timeB = b.firstTokenTime
            ? new Date(b.firstTokenTime).getTime()
            : Infinity
          return timeA - timeB
        })

      const sideBoss1Data = buckets.get(key + '/1') ?? []
      const sideBoss2Data = buckets.get(key + '/2') ?? []

      const getSideBossWinner = (sideBossData: BattleEntry[]) =>
        adjustPlayers(sideBossData.sort((a, b) => toTime(a) - toTime(b)))
          .filter(
            (entry) =>
              entry.adjCount > 1 &&
              entry.adjAvg !== null &&
              includePlayer(entry.player, offenders)
          )
          .sort(byAdjustedAvg)[0]

      const sideBoss1Winner = getSideBossWinner(sideBoss1Data)
      const sideBoss2Winner = getSideBossWinner(sideBoss2Data)

      // SQL parity: Most Damage joins through qualified_avg, so it is blank unless the
      // top-total player is medal-qualified (no fall-through to the next player).
      const topTotalPlayer = totalDamageWinners[0]
      const mostDamageWinner =
        topTotalPlayer &&
        qualifiedPlayers.some((q) => q.player === topTotalPlayer.player)
          ? topTotalPlayer
          : undefined

      // Earliest hit wins ties (SQL `ORDER BY damage_dealt DESC, started_on ASC`).
      const biggestHit = setData.reduce(
        (max, d) =>
          includePlayer(d.displayName, offenders) && d.damageDealt > max.damage
            ? { player: d.displayName, damage: d.damageDealt }
            : max,
        { player: '', damage: 0 }
      )

      results.push({
        set: setNum,
        rarity,
        levelString: `${prefix}${setNum + 1}`,
        bossName,
        gold: qualifiedPlayers[0]?.player || '',
        goldValue: Math.round(qualifiedPlayers[0]?.adjAvg ?? 0),
        silver: qualifiedPlayers[1]?.player || '',
        silverValue: Math.round(qualifiedPlayers[1]?.adjAvg ?? 0),
        bronze: qualifiedPlayers[2]?.player || '',
        bronzeValue: Math.round(qualifiedPlayers[2]?.adjAvg ?? 0),
        mostDamage: mostDamageWinner?.player || '',
        mostDamageValue: mostDamageWinner?.totalDamage || 0,
        sideBoss1: sideBoss1Winner?.player || '',
        sideBoss1Value: Math.round(sideBoss1Winner?.adjAvg ?? 0),
        sideBoss2: sideBoss2Winner?.player || '',
        sideBoss2Value: Math.round(sideBoss2Winner?.adjAvg ?? 0),
        biggestHit: biggestHit.player,
        biggestHitValue: biggestHit.damage
      })
    })
  }

  processRarity('Legendary', 'L')

  processRarity('Mythic', 'M')

  return results
}

export const calculatePlayerPointsFromAwards = (
  setResults: SetWinner[],
  seasonResults: SeasonResults | null,
  playerStats: PlayerStats
): PlayerPoints[] => {
  const playerPoints: {
    [key: string]: PlayerPoints & { firstTokenTime?: string }
  } = {}

  const allPlayers = new Set<string>()
  setResults.forEach((set) => {
    ;[
      set.gold,
      set.silver,
      set.bronze,
      set.mostDamage,
      set.sideBoss1,
      set.sideBoss2,
      set.biggestHit
    ]
      .filter(Boolean)
      .forEach((player) => allPlayers.add(player))
  })
  if (seasonResults?.topKiller?.player)
    allPlayers.add(seasonResults.topKiller.player)
  if (seasonResults?.bestBomber?.player)
    allPlayers.add(seasonResults.bestBomber.player)

  allPlayers.forEach((player) => {
    playerPoints[player] = {
      displayName: player,
      totalPoints: 0,
      avgDamagePerHit: 0,
      tokenCount: 0,
      sweeps: 0,
      oneShots: 0,
      bombsUsed: 0,
      crashes: 0,
      awards: {
        goldMedals: 0,
        silverMedals: 0,
        bronzeMedals: 0,
        mostDamageAwards: 0,
        sideBossWins: 0,
        biggestHitAwards: 0,
        topKiller: false,
        bestBomber: false,
        sideBoss1Wins: 0,
        sideBoss2Wins: 0
      },
      breakdown: []
    }
  })

  const applyAward = (
    playerName: string | undefined,
    updater: (points: PlayerPoints & { firstTokenTime?: string }) => void
  ) => {
    if (!playerName) {
      return
    }
    const points = playerPoints[playerName]
    if (!points) {
      return
    }
    updater(points)
  }

  setResults.forEach((set) => {
    const setName = set.levelString

    applyAward(set.gold, (points) => {
      points.totalPoints += 3
      points.awards.goldMedals += 1
      points.breakdown.push(`${setName} Gold (3pts)`)
    })

    applyAward(set.silver, (points) => {
      points.totalPoints += 2
      points.awards.silverMedals += 1
      points.breakdown.push(`${setName} Silver (2pts)`)
    })

    applyAward(set.bronze, (points) => {
      points.totalPoints += 1
      points.awards.bronzeMedals += 1
      points.breakdown.push(`${setName} Bronze (1pt)`)
    })

    applyAward(set.mostDamage, (points) => {
      points.totalPoints += 1
      points.awards.mostDamageAwards += 1
      points.breakdown.push(`${setName} Most Damage (1pt)`)
    })

    applyAward(set.sideBoss1, (points) => {
      points.totalPoints += 2
      points.awards.sideBoss1Wins! += 1
      points.breakdown.push(`${setName} Side Boss 1 (2pts)`)
    })

    applyAward(set.sideBoss2, (points) => {
      points.totalPoints += 2
      points.awards.sideBoss2Wins! += 1
      points.breakdown.push(`${setName} Side Boss 2 (2pts)`)
    })

    applyAward(set.biggestHit, (points) => {
      points.totalPoints += 1
      points.awards.biggestHitAwards += 1
      points.breakdown.push(`${setName} Biggest Hit (1pt)`)
    })
  })

  applyAward(seasonResults?.topKiller?.player, (points) => {
    points.totalPoints += 3
    points.awards.topKiller = true
    points.breakdown.push('Top Killer (3pts)')
  })

  applyAward(seasonResults?.bestBomber?.player, (points) => {
    points.totalPoints += 0.5
    points.awards.bestBomber = true
    points.breakdown.push('Best Bomber (0.5pts)')
  })

  Object.keys(playerPoints).forEach((player) => {
    const stats = playerStats[player]
    const points = playerPoints[player]
    if (stats && points) {
      points.avgDamagePerHit =
        stats.effectiveTokenCount > 0
          ? Math.round(stats.totalDamage / stats.effectiveTokenCount)
          : 0
      points.tokenCount = stats.battleTokenCount
      points.sweeps = stats.sweepCount
      points.oneShots = stats.oneShotCount
      points.bombsUsed = stats.bombCount
      points.crashes = stats.crashCount
      points.firstTokenTime = stats.firstTokenTime
    }
  })

  // Tie-breakers: token count, then earlier first token.
  const sortedPlayers = Object.values(playerPoints).sort((a, b) => {
    if (b.totalPoints !== a.totalPoints) {
      return b.totalPoints - a.totalPoints
    }
    if (b.tokenCount !== a.tokenCount) {
      return b.tokenCount - a.tokenCount
    }
    const timeA = a.firstTokenTime
      ? new Date(a.firstTokenTime).getTime()
      : Infinity
    const timeB = b.firstTokenTime
      ? new Date(b.firstTokenTime).getTime()
      : Infinity
    return timeA - timeB
  })

  return sortedPlayers
}

export async function calculateVOTLWPoints(
  allBattleData: BattleEntry[],
  bombData: BattleEntry[],
  offenders: Set<string>,
  tokenUsageData: TokenUsagePlayer[],
  guild: string,
  season: string,
  clusterCode?: string | null,
  options?: {
    setWinnersOverride?: SetWinner[]
    seasonAwardsOverride?: SeasonResults | null
    mostImprovedOverride?: SeasonResults['mostImproved']
  }
): Promise<{
  playerPoints: PlayerPoints[]
  setWinners: SetWinner[]
  seasonAwards: SeasonResults
}> {
  void tokenUsageData
  void guild
  void season
  void clusterCode
  return scoreSeason(
    allBattleData.map((entry) => normalizeBattleEntry(entry as RawBattleEntry)),
    bombData.map((entry) => normalizeBattleEntry(entry as RawBattleEntry)),
    offenders,
    options
  )
}

export type AwardBatch = (
  rows: BattleEntry[],
  offenders?: ReadonlySet<string>
) => Promise<{ playerStats: PlayerStats; setWinners?: SetWinner[] } | undefined>

export async function scoreSeason(
  normalizedBattleData: BattleEntry[],
  normalizedBombData: BattleEntry[],
  offenders: Set<string>,
  options?: Parameters<typeof calculateVOTLWPoints>[7],
  batch?: AwardBatch
): Promise<{
  playerPoints: PlayerPoints[]
  setWinners: SetWinner[]
  seasonAwards: SeasonResults
}> {
  const times = tokenTimes(normalizedBattleData)
  const seasonAwards =
    options?.seasonAwardsOverride ??
    calculateSeasonAwards(
      times,
      normalizedBombData,
      normalizedBattleData,
      offenders,
      options?.mostImprovedOverride
    )

  const summary = batch
    ? await batch(
        normalizedBattleData,
        options?.setWinnersOverride ? undefined : offenders
      )
    : undefined
  const setWinners =
    options?.setWinnersOverride ??
    summary?.setWinners ??
    calculateSetWinners(normalizedBattleData, offenders)

  const totals = summary?.playerStats
  const playerStats: PlayerStats = totals ?? {}

  const ensurePlayerStats = (player: string): PlayerBattleStats => {
    if (!playerStats[player]) {
      playerStats[player] = {
        totalDamage: 0,
        effectiveTokenCount: 0,
        battleTokenCount: 0,
        sweepCount: 0,
        oneShotCount: 0,
        bombCount: 0,
        crashCount: 0
      }
    }
    return playerStats[player]
  }

  for (const [player, { row }] of times.earliest) {
    if (player) ensurePlayerStats(player).firstTokenTime = tokenTime(row)
  }
  if (!totals)
    normalizedBattleData.forEach((entry) => {
      if (!entry.displayName) return
      const stats = ensurePlayerStats(entry.displayName)
      stats.battleTokenCount += 1

      if (isCrash(entry)) {
        stats.crashCount += 1
        return
      }

      const treatAsSweep = isSweep(entry) && !isOneShot(entry)
      if (treatAsSweep) {
        stats.sweepCount += 1
      } else {
        stats.totalDamage += entry.damageDealt || 0
        stats.effectiveTokenCount += 1
      }

      if (isOneShot(entry)) {
        stats.oneShotCount += 1
      }
    })

  normalizedBombData?.forEach((entry) => {
    if (!entry.displayName) return
    const stats = ensurePlayerStats(entry.displayName)
    stats.bombCount += 1
  })

  const playerPoints = calculatePlayerPointsFromAwards(
    setWinners,
    seasonAwards,
    playerStats
  )

  return {
    playerPoints,
    setWinners,
    seasonAwards
  }
}
