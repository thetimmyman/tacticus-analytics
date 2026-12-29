import { plannerBatch } from '@tacticus/solver-core/wasmLoader'
import type { DamageModel } from '@/app/lib/boss-assignments/season-planner/damage-model'
import { estimateDamage } from '@/app/lib/boss-assignments/season-planner/damage-model'
import type { BossStageEntry } from '@/app/lib/boss-assignments/season-sequence'

export type PlayerTier = 'strong' | 'mid' | 'developing'

export interface ClassifiedPlayer {
  playerId: string
  displayName: string
  tier: PlayerTier
  overallAvgDamage: number
  avgDamageByStage: Record<string, number>
}

export interface PlayerInfo {
  playerId: string
  displayName: string
}

const tiers = ['developing', 'mid', 'strong'] as const

function tierIndex(rank: number, mean: number, total: number) {
  const strong = Math.max(1, Math.floor(total / 4))
  const developing = Math.max(strong + 1, Math.ceil(total * 0.75))
  return mean === 0 || rank >= developing ? 0 : rank < strong ? 2 : 1
}

function rankedBatch(rows: Float64Array, total: number) {
  try {
    const result = plannerBatch('classify_players')?.(rows, total)
    if (!(result instanceof Float64Array) || result.length !== total * 3)
      return null
    const seen = new Uint8Array(total)
    const width = rows.length / total
    for (let rank = 0; rank < total; rank++) {
      const i = rank * 3
      const index = result[i]!
      const mean = result[i + 1]!
      if (
        !Number.isInteger(index) ||
        index < 0 ||
        index >= total ||
        seen[index] ||
        !Number.isFinite(mean) ||
        mean < 0 ||
        result[i + 2] !== tierIndex(rank, mean, total)
      )
        return null
      seen[index] = 1
      if (
        rank &&
        (mean > result[i - 2]! ||
          (mean === result[i - 2] && index < result[i - 3]!))
      )
        return null
      const hasSignal = rows
        .subarray(index * width, (index + 1) * width)
        .some((value) => value > 0)
      if (hasSignal !== mean > 0) return null
    }
    return result
  } catch {
    return null
  }
}

/** Strong = top 25% expected damage, Mid = middle 50%, Developing = the rest or no data. */
export function classifyPlayers(args: {
  players: PlayerInfo[]
  damageModel: DamageModel
  bossSequence: BossStageEntry[]
}): ClassifiedPlayer[] {
  const { players, damageModel, bossSequence } = args

  const cells = players.length * bossSequence.length
  const rows =
    cells && cells <= 1_000_000 && plannerBatch('classify_players')
      ? new Float64Array(cells)
      : null
  let offset = 0
  const classified = players.map((player) => {
    const avgDamageByStage: Record<string, number> = {}
    let totalDamage = 0
    let stageCount = 0

    for (const stage of bossSequence) {
      const estimate = estimateDamage(damageModel, {
        playerId: player.playerId,
        bossName: stage.encounters.main.bossName,
        stageCode: stage.stageCode,
        encounterId: 0
      })

      if (estimate.expectedDamage != null && estimate.expectedDamage > 0) {
        avgDamageByStage[stage.stageCode] = estimate.expectedDamage
        if (rows) rows[offset] = estimate.expectedDamage
        else {
          totalDamage += estimate.expectedDamage
          stageCount += 1
        }
      }
      offset++
    }

    const overallAvgDamage = stageCount > 0 ? totalDamage / stageCount : 0

    return {
      playerId: player.playerId,
      displayName: player.displayName,
      tier: 'mid' as PlayerTier,
      overallAvgDamage,
      avgDamageByStage
    }
  })

  // Repeated codes overwrite the display entry but every occurrence counts.
  // The last ranked occurrence of an ID supplies its tier for all duplicates.
  const tierMap = new Map<string, PlayerTier>()
  const ranked = rows && rankedBatch(rows, players.length)
  if (ranked) {
    for (let i = 0; i < ranked.length; i += 3) {
      const player = classified[ranked[i]!]!
      player.overallAvgDamage = ranked[i + 1]!
      tierMap.set(player.playerId, tiers[ranked[i + 2]!]!)
    }
  } else {
    if (rows) {
      let i = 0
      for (const player of classified) {
        let sum = 0
        let count = 0
        for (let stage = 0; stage < bossSequence.length; stage++) {
          const damage = rows[i++]!
          if (damage > 0) {
            sum += damage
            count++
          }
        }
        player.overallAvgDamage = count ? sum / count : 0
      }
    }
    const sorted = [...classified].sort(
      (a, b) => b.overallAvgDamage - a.overallAvgDamage
    )
    for (const [i, player] of sorted.entries()) {
      tierMap.set(
        player.playerId,
        tiers[tierIndex(i, player.overallAvgDamage, sorted.length)]
      )
    }
  }
  for (const player of classified) {
    player.tier = tierMap.get(player.playerId) ?? 'mid'
  }

  return classified
}
