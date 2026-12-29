import { plannerBatch } from '@tacticus/solver-core/wasmLoader'

// One population and per-player cap, so used + remaining never exceeds members × seasonMaxTokens.

export interface PlayerTokenEconomyInput {
  bank: number
  /** Battle attacks this season (not the lookback window). */
  usedThisSeason: number
  recentBattleCount: number
  playerId?: string
  displayName?: string
}

/** PRIVACY: rows identify members; scope to the caller's row (outlook-player-scope.ts) for members. */
export interface PlayerTokenPaceRow {
  playerId: string
  displayName: string
  tokensUsed: number
  /** min(seasonMax - used, bank + regenToEnd) */
  tokensRemaining: number
  projectedWaste: number
  atCapRisk: boolean
}

export interface SeasonTokenAggregates {
  memberCount: number
  tokensUsed: number
  tokensRemaining: number
  projectedWaste: number
  playersAtCapRisk: number
}

export interface SeasonTokenEconomyResult extends SeasonTokenAggregates {
  players: PlayerTokenPaceRow[]
}

const nonNeg = (n: number): number => (Number.isFinite(n) && n > 0 ? n : 0)

/** Raw capacity. Round only after summing the roster in input order. */
export function spendableCapacity(
  bank: number,
  used: number,
  regen: number,
  seasonMax: number
) {
  return Math.min(
    nonNeg(bank) + regen,
    Math.max(0, seasonMax - Math.max(0, Math.floor(used)))
  )
}

/** rateWindowDays must be min(lookback, season age); a fixed 30 days would fabricate waste. */
export function computeSeasonTokenAggregates(args: {
  players: PlayerTokenEconomyInput[]
  regenToEnd: number
  daysRemaining: number
  rateWindowDays: number
  seasonMaxTokens: number
  regenPerDay: number
}): SeasonTokenEconomyResult {
  const regenToEnd = Math.max(0, Math.floor(args.regenToEnd))
  const daysRemaining = nonNeg(args.daysRemaining)
  const rateWindowDays = args.rateWindowDays > 0 ? args.rateWindowDays : 1
  const seasonMax = Math.max(0, args.seasonMaxTokens)
  const regenPerDay = nonNeg(args.regenPerDay)

  const batch = plannerBatch('season_economy')
  if (
    batch &&
    args.players.length &&
    args.players.length <= 10000 &&
    [regenToEnd, daysRemaining, rateWindowDays, seasonMax, regenPerDay].every(
      Number.isFinite
    )
  ) {
    const input = new Float64Array(args.players.length * 3)
    for (const [i, p] of args.players.entries()) {
      input[i * 3] = p.bank
      input[i * 3 + 1] = p.usedThisSeason
      input[i * 3 + 2] = p.recentBattleCount
    }
    if (input.every(Number.isFinite)) {
      try {
        const result = batch(
          input,
          regenToEnd,
          daysRemaining,
          rateWindowDays,
          seasonMax,
          regenPerDay
        )
        const economy = readEconomy(result, args.players, regenToEnd, seasonMax)
        if (economy) return economy
      } catch {
        // Optional module trapped. Recompute the entire roster below.
      }
    }
  }

  let tokensUsed = 0
  let tokensRemaining = 0
  let projectedWaste = 0
  let playersAtCapRisk = 0
  const rows: PlayerTokenPaceRow[] = []

  for (const p of args.players) {
    const used = Math.max(0, Math.floor(p.usedThisSeason))
    tokensUsed += used

    const capRoom = Math.max(0, seasonMax - used)
    const spendable = spendableCapacity(p.bank, used, regenToEnd, seasonMax)
    tokensRemaining += spendable

    const realizableRegen = Math.min(regenToEnd, capRoom)
    const ratePerDay = nonNeg(p.recentBattleCount) / rateWindowDays
    const wasteRatePerDay = Math.max(0, regenPerDay - ratePerDay)
    const waste = Math.min(realizableRegen, wasteRatePerDay * daysRemaining)
    projectedWaste += waste
    if (waste >= 1) playersAtCapRisk += 1

    rows.push({
      playerId: p.playerId ?? '',
      displayName: p.displayName ?? '',
      tokensUsed: used,
      tokensRemaining: spendable,
      projectedWaste: waste,
      atCapRisk: waste >= 1
    })
  }

  return {
    memberCount: args.players.length,
    tokensUsed,
    tokensRemaining: Math.round(tokensRemaining),
    projectedWaste: Math.round(projectedWaste),
    playersAtCapRisk,
    players: rows
  }
}

function readEconomy(
  result: Float64Array,
  players: PlayerTokenEconomyInput[],
  regen: number,
  cap: number
): SeasonTokenEconomyResult | null {
  if (
    !(result instanceof Float64Array) ||
    result.length !== 4 + players.length * 3 ||
    !result.every((n) => Number.isFinite(n) && n >= 0)
  )
    return null
  let used = 0
  let remaining = 0
  let waste = 0
  let risk = 0
  const rows: PlayerTokenPaceRow[] = []
  for (const [i, p] of players.entries()) {
    const offset = 4 + i * 3
    const tokensUsed = result[offset]
    const tokensRemaining = result[offset + 1]
    const projectedWaste = result[offset + 2]
    if (projectedWaste === undefined) return null
    if (
      tokensUsed !== Math.max(0, Math.floor(p.usedThisSeason)) ||
      tokensRemaining !== spendableCapacity(p.bank, tokensUsed, regen, cap) ||
      projectedWaste > Math.min(regen, tokensRemaining)
    )
      return null
    const atCapRisk = projectedWaste >= 1
    used += tokensUsed
    remaining += tokensRemaining
    waste += projectedWaste
    if (atCapRisk) risk++
    rows.push({
      playerId: p.playerId ?? '',
      displayName: p.displayName ?? '',
      tokensUsed,
      tokensRemaining,
      projectedWaste,
      atCapRisk
    })
  }
  if (
    used !== result[0] ||
    remaining !== result[1] ||
    waste !== result[2] ||
    risk !== result[3]
  )
    return null
  return {
    memberCount: players.length,
    tokensUsed: result[0],
    tokensRemaining: Math.round(result[1]),
    projectedWaste: Math.round(result[2]),
    playersAtCapRisk: result[3],
    players: rows
  }
}
