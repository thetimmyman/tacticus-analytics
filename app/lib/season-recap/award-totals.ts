import 'server-only'
import { plannerBatch } from '@tacticus/solver-core/wasmLoader'
import type { BattleEntry, SetWinner } from '@tacticus/app-core/votlw.types'
import type {
  AwardBatch,
  PlayerStats
} from '@/app/components/votlw/utils/votlwCalculations'
import { initNodeSolver } from '../boss-assignments/init-node-solver'

function packStages(rows: BattleEntry[], names: Map<string, number>) {
  // Integer property names have a special enumeration order in the original
  // tie breaker. Leave those and malformed dates to the original stable sort.
  if (names.size > 1024) return null
  for (const name of names.keys()) {
    if (/^\d+$/.test(name) || Object.hasOwn(Object.prototype, name)) return null
  }
  const stages = new Float64Array(rows.length * 5)
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i]!
    const offset = i * 5
    if (
      row.damageDealt <= 0 ||
      (row.rarity !== 'Legendary' && row.rarity !== 'Mythic')
    ) {
      stages[offset] = -1
      continue
    }
    const set = Number(row.set)
    if (
      !Number.isInteger(set) ||
      set < 0 ||
      set > 4 ||
      (typeof row.set === 'string' && Number.parseInt(row.set, 10) !== set) ||
      !Number.isFinite(row.loopIndex)
    )
      return null
    const ms = Date.parse(row.startedOn || row.completedOn || '')
    if (!Number.isFinite(ms)) return null
    const side =
      typeof row.encounterIndex === 'number'
        ? row.encounterIndex
        : row.encounterId
    stages[offset] = (row.rarity === 'Legendary' ? 0 : 5) + set
    stages[offset + 1] = Number(row.loopIndex >= 1)
    stages[offset + 2] = Number(row.encounterId === 0)
    stages[offset + 3] = side === 1 || side === 2 ? side : 0
    stages[offset + 4] = ms
  }
  return stages
}

function unpackWinners(
  rows: BattleEntry[],
  stages: Float64Array,
  names: string[],
  eligible: Uint8Array,
  values: Float64Array,
  damageBound: number
): SetWinner[] | null {
  const results: SetWinner[] = []
  for (let level = 0; level < 10; level++) {
    const base = level * 15
    const source = values[base]!
    if (source === -1 && !results.length) {
      if (values.subarray(base + 1, base + 15).some((n) => n !== 0)) return null
      continue
    }
    if (
      !Number.isInteger(source) ||
      source < 0 ||
      source > rows.length ||
      (source > 0 &&
        (stages[(source - 1) * 5] !== level ||
          stages[(source - 1) * 5 + 2] !== 1))
    )
      return null
    const winners: string[] = []
    const scores: number[] = []
    for (let j = 0; j < 7; j++) {
      const id = values[base + 1 + j * 2]!
      const value = values[base + 2 + j * 2]!
      if (
        !Number.isInteger(id) ||
        (id !== 0 && eligible[id - 1] !== 1) ||
        !Number.isFinite(value) ||
        value < 0 ||
        value > damageBound ||
        (id === 0) !== (value === 0) ||
        ((j === 3 || j === 6) && !Number.isInteger(value))
      )
        return null
      winners.push(names[id - 1] ?? '')
      scores.push(Math.round(value))
    }
    const [gold, silver, bronze, mostDamage, sideBoss1, sideBoss2, biggestHit] =
      winners
    if (
      (!gold && winners.some(Boolean)) ||
      (gold && (!source || !biggestHit)) ||
      (silver && silver === gold) ||
      (bronze && (!silver || bronze === silver || bronze === gold))
    )
      return null
    const set = level % 5
    results.push({
      set,
      rarity: level < 5 ? 'Legendary' : 'Mythic',
      levelString: (level < 5 ? 'L' : 'M') + (set + 1),
      bossName: rows[source - 1]?.Name || 'Unknown Boss',
      gold: gold!,
      goldValue: scores[0],
      silver: silver!,
      silverValue: scores[1],
      bronze: bronze!,
      bronzeValue: scores[2],
      mostDamage: mostDamage!,
      mostDamageValue: scores[3],
      sideBoss1: sideBoss1!,
      sideBoss1Value: scores[4],
      sideBoss2: sideBoss2!,
      sideBoss2Value: scores[5],
      biggestHit: biggestHit!,
      biggestHitValue: scores[6]
    })
  }
  return results.length ? results : null
}

// Only server recaps pay for loading the optional solver. Small seasons
// and inputs outside the integer battle contract stay on the scalar path.
export const awardTotals: AwardBatch = async (rows, offenders) => {
  if (rows.length < 128 || rows.length > 1_000_000) return
  try {
    if (!(await initNodeSolver())) return
    const standings =
      offenders && rows.length <= 10000 ? plannerBatch('award_standings') : null
    const batch = plannerBatch('award_totals')
    if (!batch && !standings) return
    const ids = new Map<string, number>()
    const counts: number[] = []
    const input = new Float64Array(rows.length * 3)
    let damageBound = 0
    for (const [i, row] of rows.entries()) {
      const { displayName, damageDealt, damageType, remainingHp, maxHp } = row
      if (
        !displayName ||
        damageType !== 'Battle' ||
        !Number.isSafeInteger(damageDealt) ||
        !Number.isSafeInteger(maxHp)
      )
        return
      damageBound += Math.max(0, damageDealt)
      if (!Number.isSafeInteger(damageBound)) return
      let id = ids.get(displayName)
      if (id === undefined) {
        id = ids.size
        ids.set(displayName, id)
        counts.push(0)
      }
      counts[id] = counts[id]! + 1
      input[3 * i] = id
      input[3 * i + 1] = damageDealt
      input[3 * i + 2] = remainingHp === 0 ? Math.max(0, maxHp) : 0
    }
    const stages = standings ? packStages(rows, ids) : null
    const names = stages ? [...ids.keys()] : []
    const eligible = Uint8Array.from(names, (name) =>
      Number(!offenders?.has(name))
    )
    const result =
      stages && standings
        ? standings(input, stages, eligible)
        : batch?.(input, ids.size)
    const length = ids.size * 5
    if (
      !(result instanceof Float64Array) ||
      result.length !== length + (stages ? 150 : 0)
    )
      return
    const setWinners = stages
      ? unpackWinners(
          rows,
          stages,
          names,
          eligible,
          result.subarray(length),
          damageBound
        )
      : undefined
    if (setWinners === null) return
    const out = result.subarray(0, length)
    if (out.some((n) => !Number.isSafeInteger(n) || n < 0)) return
    const totals: PlayerStats = {}
    for (const [name, id] of ids) {
      const i = id * 5
      const totalDamage = out[i]!
      const effectiveTokenCount = out[i + 1]!
      const sweepCount = out[i + 2]!
      const oneShotCount = out[i + 3]!
      const crashCount = out[i + 4]!
      const battleTokenCount = counts[id]!
      if (
        effectiveTokenCount + sweepCount + crashCount !== battleTokenCount ||
        oneShotCount > effectiveTokenCount ||
        totalDamage < effectiveTokenCount ||
        (!effectiveTokenCount && totalDamage) ||
        totalDamage > damageBound
      )
        return
      totals[name] = {
        totalDamage,
        effectiveTokenCount,
        sweepCount,
        oneShotCount,
        crashCount,
        battleTokenCount,
        bombCount: 0
      }
    }
    return { playerStats: totals, setWinners }
  } catch {
    // A stale or trapped solver must never partially populate the standings.
    return
  }
}
