import type { SolverWasmModule } from '@tacticus/solver-core/wasmLoader'
import {
  aggregateByPlayer,
  hasPerformanceScore,
  type PlayerAggregateRow
} from './performance-leaderboard-aggregate'
import type {
  TokenPerformanceData,
  TokenPerformanceEntry
} from './token-performance-types'

type Batch = NonNullable<SolverWasmModule['saved_leaderboard']>
type Player = { id: string; name: string; entries: TokenPerformanceEntry[] }

const tiers = [
  'per_boss',
  'officer_target',
  'rarity_set_guild',
  'insufficient'
] as const

export function savedTier(tier: TokenPerformanceEntry['tier']) {
  switch (tier) {
    case tiers[0]:
      return 1
    case tiers[1]:
      return 2
    case tiers[2]:
      return 3
    case tiers[3]:
      return 4
    default:
      return 0
  }
}

function reducePlayers(players: Player[], size: number, run: Batch) {
  const lengths = new Uint32Array(players.length)
  const input = new Float64Array(size * 4)
  let cursor = 0
  for (let i = 0; i < players.length; i++) {
    const entries = players[i]!.entries
    lengths[i] = entries.length
    for (const entry of entries) {
      input[cursor++] = entry.tokensSpent
      input[cursor++] = savedTier(entry.tier)
      input[cursor++] = hasPerformanceScore(entry) ? entry.score : NaN
      input[cursor++] = entry.expectedTokens ?? 0
    }
  }
  const values = run(lengths, input)
  if (
    !(values instanceof Float64Array) ||
    values.length !== players.length * 13
  )
    return null
  const rows: PlayerAggregateRow[] = []
  for (let i = 0; i < players.length; i++) {
    const { id, name, entries } = players[i]!
    const start = i * 13
    const bossCount = values[start]!
    const scoredBossCount = values[start + 1]!
    const tokensSpent = values[start + 2]!
    const expectedTokens = values[start + 3]!
    const score = values[start + 4]!
    if (
      !Number.isInteger(bossCount) ||
      bossCount < 0 ||
      bossCount > entries.length ||
      !Number.isInteger(scoredBossCount) ||
      scoredBossCount < 0 ||
      scoredBossCount > bossCount ||
      !Number.isInteger(tokensSpent) ||
      tokensSpent < bossCount ||
      tokensSpent > 10000 ||
      (!bossCount && (tokensSpent || entries.some((e) => e.tokensSpent > 0))) ||
      !Number.isFinite(expectedTokens) ||
      expectedTokens < 0 ||
      expectedTokens > Number.MAX_SAFE_INTEGER ||
      !Number.isFinite(score) ||
      score < 0 ||
      score > Number.MAX_SAFE_INTEGER ||
      (!scoredBossCount &&
        (expectedTokens || score || entries.some(hasPerformanceScore)))
    )
      return null
    const tierCounts: Record<string, number> = {}
    let count = 0
    for (let j = start + 5; j < start + 13; j += 2) {
      const slot = values[j]!
      const n = values[j + 1]!
      if (slot === 0 && n === 0) continue
      const tier = tiers[slot - 1]
      if (!tier || tierCounts[tier] || !Number.isInteger(n) || n <= 0)
        return null
      tierCounts[tier] = n
      count += n
    }
    if (count !== bossCount) return null
    rows.push({
      playerKey: id,
      playerId: id,
      playerName: name,
      bossCount,
      scoredBossCount,
      tokensSpent,
      expectedTokens,
      weightedScore: scoredBossCount ? score : null,
      tierCounts
    })
  }
  return rows
}

/** Check membership and bucket identity before packing. Only numeric rows cross the boundary. */
export function savedLeaderboard(
  data: TokenPerformanceData,
  current: ReadonlyMap<string, string>,
  run: Batch | null
) {
  const players: Player[] = []
  let size = 0
  for (const [id, bosses] of Object.entries(data)) {
    const name = current.get(id)
    if (name === undefined) continue
    const entries = Object.values(bosses)
    if (!entries.every((e) => e.playerId === id)) continue
    players.push({ id, name, entries })
    size += entries.length
  }
  if (
    run &&
    size >= 512 &&
    size <= 900 &&
    players.length <= 30 &&
    players.every((p) => p.entries.length > 0 && p.entries.length <= 30)
  ) {
    try {
      const result = reducePlayers(players, size, run)
      if (result) return result
    } catch {
      // Recompute the entire roster on a trap.
    }
  }
  const rows = aggregateByPlayer(
    Object.fromEntries(players.map(({ id }) => [id, data[id]!]))
  )
  for (const row of rows) row.playerName = current.get(row.playerKey!)!
  return rows
}
