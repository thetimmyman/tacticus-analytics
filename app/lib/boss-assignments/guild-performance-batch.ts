import { plannerBatch } from '@tacticus/solver-core/wasmLoader'
import { initNodeSolver } from './init-node-solver'
import type { CohortStats } from './performance-score'
import { cohortIndex } from './target-token-history'
import { validPerformanceTotals } from './token-performance-batch'

export interface PerformanceBaseline {
  encounterId: number
  bossHp: number
  perBossTokens: number | null
  perBossSampleCount: number
  guildCohort: CohortStats | null
}

interface Slot {
  index: number
  key: string
  encounterId: number
  ordinary: number
  hasHp: boolean
  hasDamage: boolean
}

async function loadBatch() {
  try {
    return (await initNodeSolver())
      ? plannerBatch('guild_token_performance')
      : null
  } catch {
    return null
  }
}

// Keep the comparison history separate from the guild's player rows.
// Only selected baseline rows can establish a boss, its HP or its cohort.
export async function guildPerformanceBatch(
  size: number,
  playerRows: number,
  mainHp: (name: string, key: string) => number,
  primeHp: (name: string, level: string, encounter: 1 | 2) => number
) {
  if (size < 512 || size > 10000 || playerRows > 10000) return null
  const run = await loadBatch()
  if (!run) return null

  const hits = new Float64Array(size * 4)
  const slots: number[] = []
  const byName = new Map<string, Slot[]>()
  const byKey = new Map<string, Slot>()
  let offset = 0
  let supported = true

  function add(
    name: string,
    rarity: 'Mythic' | 'Legendary',
    set: number,
    encounterId: number,
    hp: number,
    damage: number,
    sweep: boolean
  ) {
    const cohort = cohortIndex(rarity, set, encounterId)
    if (!supported || cohort < 0 || damage < 0) {
      supported = false
      return null
    }
    let indices = byName.get(name)
    if (!indices) {
      indices = []
      byName.set(name, indices)
    }
    let slot = indices[cohort]
    if (!slot) {
      const level = (rarity === 'Mythic' ? 'M' : 'L') + set
      const key = name + '_' + level
      // The legacy key omits encounter. Replay ambiguous names unchanged.
      if (byKey.has(key)) {
        supported = false
        return null
      }
      slot = {
        index: byKey.size,
        key,
        encounterId,
        ordinary: 0,
        hasHp: false,
        hasDamage: false
      }
      indices[cohort] = slot
      byKey.set(key, slot)
      if (encounterId === 0) {
        const configured = mainHp(name, key)
        slot.hasHp = configured > 0
        slots.push(
          cohort,
          configured,
          primeHp(name, level, 1),
          primeHp(name, level, 2)
        )
      } else slots.push(cohort, 0, 0, 0)
    }
    if (encounterId && hp > 0) slot.hasHp = true
    if (!sweep) {
      slot.ordinary++
      if (damage > 0) slot.hasDamage = true
    }
    hits[offset++] = slot.index
    hits[offset++] = hp
    hits[offset++] = damage
    hits[offset++] = Number(sweep)
    return slot.key
  }

  const reduce = (
    players: Float64Array,
    keys: string[],
    limits: [number, number][]
  ) => {
    if (!supported || !offset) return null
    const bosses = Uint32Array.from(
      keys,
      (key) => byKey.get(key)?.index ?? 0xffffffff
    )
    let output: Float64Array
    try {
      output = run(
        hits.subarray(0, offset),
        Float64Array.from(slots),
        players,
        bosses,
        limits.length - keys.length
      )
    } catch {
      return null
    }
    const start = byKey.size * 5
    if (
      !(output instanceof Float64Array) ||
      output.length !== start + limits.length * 2
    )
      return null
    const totals = output.subarray(start)
    if (!validPerformanceTotals(totals, limits)) return null
    const baselines = new Map<string, PerformanceBaseline>()
    for (const {
      index,
      key,
      encounterId,
      ordinary,
      hasHp,
      hasDamage
    } of byKey.values()) {
      const i = index * 5
      const bossHp = output[i]!
      const attacks = output[i + 1]!
      const tokens = output[i + 2]!
      const mean = output[i + 3]!
      const samples = output[i + 4]!
      if (
        !Number.isFinite(bossHp) ||
        bossHp < 0 ||
        !Number.isFinite(tokens) ||
        tokens < 0 ||
        !Number.isFinite(mean) ||
        mean < 0 ||
        !Number.isInteger(samples) ||
        samples < 0 ||
        samples > offset / 4 ||
        Boolean(mean) !== Boolean(samples) ||
        (tokens > 0 && samples < attacks)
      )
        return null
      if (!bossHp) {
        if (attacks !== 0 || tokens || mean || (ordinary && hasHp)) return null
        continue
      }
      if (
        !ordinary ||
        attacks !== ordinary ||
        hasDamage !== Boolean(tokens) ||
        (!encounterId && bossHp !== slots[index * 4 + 1])
      )
        return null
      baselines.set(key, {
        encounterId,
        bossHp,
        perBossTokens: tokens || null,
        perBossSampleCount: tokens ? attacks : 0,
        guildCohort: mean
          ? { meanTokensToKill: mean, sampleCount: samples }
          : null
      })
    }
    return { totals, baselines }
  }
  return { add, reduce }
}
