import 'server-only'
import { plannerBatch } from '@tacticus/solver-core/wasmLoader'
import type {
  AwardBatch,
  PlayerStats
} from '@/app/components/votlw/utils/votlwCalculations'
import { initNodeSolver } from '../boss-assignments/init-node-solver'

// Only server recaps pay for loading the optional solver. Small seasons
// and inputs outside the integer battle contract stay on the scalar path.
export const awardTotals: AwardBatch = async (rows) => {
  if (rows.length < 128 || rows.length > 1_000_000) return
  try {
    if (!(await initNodeSolver())) return
    const batch = plannerBatch('award_totals')
    if (!batch) return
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
    const out = batch(input, ids.size)
    if (
      !(out instanceof Float64Array) ||
      out.length !== ids.size * 5 ||
      out.some((n) => !Number.isSafeInteger(n) || n < 0)
    )
      return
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
    return totals
  } catch {
    // A stale or trapped solver must never partially populate the standings.
    return
  }
}
