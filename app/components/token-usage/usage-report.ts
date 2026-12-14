import { getBossDistributionPalette as getBossDistributionColors } from '@tacticus/charting/theme'
import type { Rarity } from '@/app/lib/config'
import { mergePlayerProjection } from '@/app/lib/season-forecast/pace-figures'
import type { SeasonForecastEnvelope } from '@/app/lib/season-forecast/forecast-service'
import type { PlayerTokenPaceRow } from '@/app/lib/season-forecast/season-token-economy'
import {
  type PlayerTokens,
  type BossTokenData,
  type RpcTokenUsageRow,
  type GuildTokenAvailabilityRow,
  type PlayerStats,
  type BattleDataRow,
  type TokenUsageResult,
  DEFAULT_RARITIES
} from './types'

import {
  parseRpcTokenRow,
  parseAvailabilityRow,
  processBattleData,
  processHistoricalData,
  createEmptyTokensByRarity,
  calculateTotalStats,
  calculateBurnedTokens,
  computeGuildMaxPossibleTokens
} from './utils'

function toNullableNumber(value: unknown): number | null {
  if (value === null || value === undefined) return null
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

// An ID always wins. A name-only row can fill in a balance only if the
// name identifies one member across all sources and one row in this source.
function playerIndex() {
  const players = new Map<string, string>()
  const ids = new Map<string, string | null>()
  const remember = (id: string, name: string) => {
    if (!players.has(id)) players.set(id, name)
    const key = name.trim().toUpperCase()
    if (!ids.has(key)) ids.set(key, id)
    else if (ids.get(key) !== id) ids.set(key, null)
  }
  function index<T extends { playerId?: string | null; displayName?: string }>(
    rows: ({ nameKey: string; data: T } | null)[]
  ) {
    const byId = new Map<string, T>()
    const byName = new Map<string, T | null>()
    for (const row of rows) {
      if (!row) continue
      const { nameKey, data } = row
      if (data.playerId) {
        remember(data.playerId, data.displayName ?? nameKey)
        byId.set(data.playerId, data)
      } else {
        byName.set(nameKey, byName.has(nameKey) ? null : data)
      }
    }
    return { byId, byName }
  }
  function resolve<T extends { displayName?: string }>({
    byId,
    byName
  }: {
    byId: Map<string, T>
    byName: Map<string, T | null>
  }) {
    for (const [key, value] of byName) {
      if (!value) continue
      if (!ids.has(key)) remember('name-' + key, value.displayName ?? key)
      const id = ids.get(key)
      if (id && !byId.has(id)) byId.set(id, value)
    }
    return byId
  }
  return { remember, players, index, resolve }
}

function battleMetrics(stats?: PlayerStats) {
  return {
    avgTokensPerLoop: stats?.loops.size ? stats.tokens / stats.loops.size : 0,
    efficiency: stats?.tokens ? stats.totalDamage / stats.tokens : 0,
    tokensByRarity: stats?.tokensByRarity ?? createEmptyTokensByRarity()
  }
}

function distribution(
  bossTokens: Record<string, number>,
  totalTokensUsed: number
) {
  const colors = getBossDistributionColors(Object.keys(bossTokens).length)
  const fallbackColor = colors[0] ?? '#888888'
  const bossDistribution: BossTokenData[] = Object.entries(bossTokens)
    .map(([boss, count], index) => ({
      bossName: boss,
      tokenCount: count,
      percentage: totalTokensUsed > 0 ? (count / totalTokensUsed) * 100 : 0,
      color: colors[index] ?? fallbackColor
    }))
    .sort((a, b) => b.tokenCount - a.tokenCount)

  return bossDistribution
}

export interface UsageSnapshot extends TokenUsageResult {
  battleRows: BattleDataRow[]
  historyUnavailable: boolean
  availabilityUnavailable: boolean
}

// Keep balances, pace and forecasts anchored to the whole season. A local
// rarity selection changes the battle breakdown and never the guild's bank.
export function scopedBattles(
  data: UsageSnapshot,
  season: string,
  rarities: Rarity[]
) {
  if (rarities.length === 0 || rarities.length === DEFAULT_RARITIES.length)
    return {
      matchingPlayers: data.players,
      bossDistribution: data.bossDistribution
    }
  if (data.historyUnavailable)
    return { matchingPlayers: [], bossDistribution: [] }
  const selected = new Set<string>(rarities)
  const rows = data.battleRows.filter((row) => selected.has(row.rarity))
  const { playerStats, bossTokens, totalTokensUsed } = processBattleData(
    rows.filter((row) => row.Season === season)
  )
  const averages = processHistoricalData(
    rows.filter((row) => row.Season !== season)
  )
  return {
    matchingPlayers: data.players.map((player) => {
      const stats = playerStats[player.userId]
      return {
        ...player,
        totalTokens: stats?.tokens ?? 0,
        bossTokens: stats?.bossTokens ?? 0,
        primeTokens: stats?.primeTokens ?? 0,
        historicalAvg: averages[player.userId],
        ...battleMetrics(stats)
      }
    }),
    bossDistribution: distribution(bossTokens, totalTokensUsed)
  }
}

export function seasonUsage({
  season,
  allBattleData,
  availabilityRaw,
  rpcRawData,
  forecastEnvelope,
  outlookPaceRows
}: {
  season: string
  allBattleData: BattleDataRow[] | null
  availabilityRaw: GuildTokenAvailabilityRow[] | null
  rpcRawData: unknown
  forecastEnvelope: SeasonForecastEnvelope | null
  outlookPaceRows: PlayerTokenPaceRow[] | null
}) {
  const rpcRows = Array.isArray(rpcRawData)
    ? (rpcRawData as RpcTokenUsageRow[]).map(parseRpcTokenRow)
    : []
  if (allBattleData === null && !rpcRows.some(Boolean))
    throw new Error('Token usage unavailable')
  const battleRows = allBattleData ?? []
  const { playerStats, bossTokens, totalTokensUsed } = processBattleData(
    battleRows.filter((row) => row.Season === season)
  )
  const averages = processHistoricalData(
    battleRows.filter((row) => row.Season !== season)
  )
  const members = playerIndex()
  for (const [id, stats] of Object.entries(playerStats))
    members.remember(id, stats.displayName)
  const usageRows = members.index(rpcRows)
  const balanceRows = members.index(
    (availabilityRaw ?? []).map(parseAvailabilityRow)
  )
  const totals = members.resolve(usageRows)
  const balances = members.resolve(balanceRows)
  const playersArray: PlayerTokens[] = Array.from(
    members.players,
    ([userId, displayName]) => {
      const stats = playerStats[userId]
      const rpc = totals.get(userId)
      const avail = balances.get(userId)
      return {
        userId,
        displayName,
        totalTokens: rpc?.tokens ?? stats?.tokens ?? 0,
        bossTokens: rpc?.bossTokens ?? stats?.bossTokens ?? 0,
        primeTokens: rpc?.primeTokens ?? stats?.primeTokens ?? 0,
        tokensAvailable: avail?.tokensAvailable ?? rpc?.tokensAvailable,
        tokenNextSeconds:
          avail?.tokenNextSeconds ?? rpc?.tokenNextSeconds ?? null,
        bombsAvailable: avail?.bombsAvailable ?? rpc?.bombsAvailable,
        bombNextSeconds: avail?.bombNextSeconds ?? rpc?.bombNextSeconds ?? null,
        burnedDelta: null,
        timeOverCapSeconds: toNullableNumber(
          avail?.timeOverCapSeconds ?? rpc?.timeOverCapSeconds
        ),
        ...battleMetrics(stats),
        historicalAvg: averages[userId],
        dataSource: avail?.dataSource ?? (rpc ? 'calculated' : 'default')
      }
    }
  )
  // Burn calc shared with the Discord bot: maxPossible = min(28, max(used + available)),
  // burned = floor(max(0, maxPossible - (used + available + regenProgress))). The RPC's
  // history-driven burn is not a fallback: it over-reports active players.
  const guildMaxPossible = computeGuildMaxPossibleTokens(playersArray)
  for (const p of playersArray) {
    p.burnedTokensUsage = calculateBurnedTokens(
      guildMaxPossible,
      p.tokensAvailable,
      p.totalTokens,
      p.tokenNextSeconds
    )
    p.burnedTokens = p.burnedTokensUsage
    // One wasted token per full 12h regen cycle at cap; distinct from burnedTokens.
    p.overcappedTokens =
      p.timeOverCapSeconds == null
        ? undefined
        : Math.max(0, Math.floor(p.timeOverCapSeconds / 43200))
  }

  // Joined on userId === player_id; a mismatch silently yields null projections.
  // Pace rows overlay projections; the envelope stays authoritative for live facts.
  if (forecastEnvelope) {
    const projectionByPlayerId = new Map(
      forecastEnvelope.per_player.map((row) => [row.player_id, row])
    )
    const paceByPlayerId = new Map(
      (outlookPaceRows ?? []).map((row) => [row.playerId, row])
    )
    for (const p of playersArray) {
      p.projection = mergePlayerProjection(
        projectionByPlayerId.get(p.userId) ?? null,
        paceByPlayerId.get(p.userId) ?? null
      )
    }
  }

  const totalStats = calculateTotalStats(playersArray)

  return {
    players: playersArray,
    battleRows,
    bossDistribution: distribution(bossTokens, totalTokensUsed),
    totalStats,
    historyUnavailable: allBattleData == null,
    availabilityUnavailable: availabilityRaw == null,
    availabilityRows: availabilityRaw ?? []
  }
}
