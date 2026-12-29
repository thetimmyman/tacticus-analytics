import { plannerBatch } from '@tacticus/solver-core/wasmLoader'
import { captureScoreCap } from '@/app/(dashboard)/wars/[warId]/board/board-utils'
import { attemptPlayerId } from './zone-chronology'
import { packBattle } from './battle-signals'
import {
  buildPlayerRanking,
  finishRanking,
  scoreBattle,
  type RankingBattleRow,
  type RankingTotals,
  type WarExclusion
} from './war-ranking'

export function rankingCaps(rows: RankingBattleRow[]) {
  const groups = new Map<string, number[]>()
  for (const row of rows) {
    const score = row.score_earned
    if (
      row.is_guild_member !== true ||
      typeof score !== 'number' ||
      !(score > 0)
    )
      continue
    const scores = groups.get(row.war_id)
    if (scores) scores.push(score)
    else groups.set(row.war_id, [score])
  }
  const caps = new Map<string, number>()
  for (const [id, scores] of groups) caps.set(id, captureScoreCap(scores))
  return caps
}

function ordinal(ids: Map<string, number>, key: string) {
  const existing = ids.get(key)
  if (existing !== undefined) return existing
  const id = ids.size
  ids.set(key, id)
  return id
}

// Slots following points and total multiplier in each Rust result.
const outcome = {
  oneshot: 0,
  cleanup: 1,
  loss: 2,
  npc: 3,
  'no-result': 4,
  'no-before-hp': 5,
  'no-defenders-alive': 6
} as const
const width = 9

export function rankBattles(
  rows: RankingBattleRow[],
  excluded: WarExclusion[],
  failed: readonly boolean[]
) {
  return (
    nativeRanking(rows, excluded, failed) ??
    buildPlayerRanking(rows, excluded, rankingCaps(rows), failed)
  )
}

function nativeRanking(
  rows: RankingBattleRow[],
  excluded: WarExclusion[],
  failed: readonly boolean[]
) {
  const batch = plannerBatch('war_ranking')
  const scoring = rows.length >= 256 ? plannerBatch('war_battle_ranking') : null
  if ((!batch && !scoring) || !rows.length || rows.length > 100_000) return null
  const skip = new Set(excluded.map((w) => w.warId))
  const wars = new Map<string, number>()
  const players = new Map<string, number>()
  const labels: (string | null)[] = []
  const stride = scoring ? 6 : 3
  const signals = scoring ? new Uint8Array(rows.length * 16) : null
  let cursor = 0
  const indices = new Uint32Array(rows.length * stride)
  const values = new Float64Array(rows.length * 2)
  let n = 0
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i]!
    if (row.is_guild_member !== true || skip.has(row.war_id)) continue
    const player = ordinal(players, attemptPlayerId(row))
    if (player === labels.length) labels.push(row.player_name?.trim() || null)
    const offset = n * stride
    indices[offset] = ordinal(wars, row.war_id)
    indices[offset + 1] = player
    values[n * 2] = typeof row.score_earned === 'number' ? row.score_earned : 0
    if (signals) {
      cursor = packBattle(row, failed[i], indices, offset, signals, cursor)
      if (cursor > signals.length) return null
      values[n * 2 + 1] = row.attacker_units_lost ?? 0
    } else {
      const score = scoreBattle(row, failed[i])
      indices[offset + 2] =
        outcome[score.kind === 'excluded' ? score.reason : score.kind]
      values[n * 2 + 1] = score.kind === 'excluded' ? 0 : score.multiplier
    }
    n++
  }
  const reasons = { 'no-result': 0, 'no-before-hp': 0, 'no-defenders-alive': 0 }

  if (!n) return finishRanking([], excluded, reasons)
  let totals: Float64Array
  try {
    const ids = indices.subarray(0, n * stride)
    const data = values.subarray(0, n * 2)
    totals =
      scoring && signals
        ? scoring(
            ids,
            data,
            signals.subarray(0, cursor),
            wars.size,
            players.size
          )
        : batch!(ids, data, wars.size, players.size)
  } catch {
    return null
  }
  if (
    !(totals instanceof Float64Array) ||
    totals.length !== players.size * width
  )
    return null
  const byPlayer: [string, RankingTotals][] = []
  let seen = 0
  for (const [id, index] of players) {
    const offset = index * width
    const normalizedPoints = totals[offset]!
    const totalMultiplier = totals[offset + 1]!
    if (!Number.isFinite(normalizedPoints) || !Number.isFinite(totalMultiplier))
      return null
    for (let j = 2; j < width; j++) {
      const count = totals[offset + j]!
      if (!Number.isInteger(count) || count < 0 || count > n) return null
    }
    const oneshots = totals[offset + 2]!,
      cleanups = totals[offset + 3]!,
      losses = totals[offset + 4]!,
      npcHits = totals[offset + 5]!
    const missing = totals[offset + 6]!,
      unknown = totals[offset + 7]!,
      dead = totals[offset + 8]!
    reasons['no-result'] += missing
    reasons['no-before-hp'] += unknown
    reasons['no-defenders-alive'] += dead
    const scored = oneshots + cleanups + losses + npcHits
    const excludedCount = missing + unknown + dead
    const battles = scored + excludedCount
    if (!battles || (!scored && totalMultiplier !== 0)) return null
    seen += battles
    byPlayer.push([
      id,
      {
        playerName: labels[index]!,
        normalizedPoints,
        totalMultiplier,
        oneshots,
        cleanups,
        losses,
        npcHits,
        battles,
        scored,
        excluded: excludedCount
      }
    ])
  }
  return seen === n ? finishRanking(byPlayer, excluded, reasons) : null
}
