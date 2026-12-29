import { plannerBatch } from '@tacticus/solver-core/wasmLoader'
import { captureScoreCap } from '@/app/(dashboard)/wars/[warId]/board/board-utils'
import { attemptPlayerId } from './zone-chronology'
import type { RankingBattleRow } from './war-ranking'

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

// Called after the zone check. Exclude incomplete wars, but include every
// member attack in a complete war even when its multiplier is unknown.
export function batchedWarPoints(
  rows: RankingBattleRow[],
  incomplete: string[]
) {
  const batch = plannerBatch('war_points')
  if (!batch || !rows.length) return null
  const excluded = new Set(incomplete)
  const wars = new Map<string, number>()
  const players = new Map<string, number>()
  const war = new Uint32Array(rows.length)
  const player = new Uint32Array(rows.length)
  const scores = new Float64Array(rows.length)
  let n = 0
  for (const row of rows) {
    if (row.is_guild_member !== true || excluded.has(row.war_id)) continue
    war[n] = ordinal(wars, row.war_id)
    player[n] = ordinal(players, attemptPlayerId(row))
    scores[n++] = typeof row.score_earned === 'number' ? row.score_earned : 0
  }
  if (!n) return null
  try {
    const totals = batch(
      war.subarray(0, n),
      player.subarray(0, n),
      scores.subarray(0, n),
      wars.size,
      players.size
    )
    if (
      !(totals instanceof Float64Array) ||
      totals.length !== players.size ||
      !totals.every(Number.isFinite)
    )
      return null
    const points = new Map<string, number>()
    for (const [id, index] of players) points.set(id, totals[index]!)
    return points
  } catch {
    return null
  }
}
