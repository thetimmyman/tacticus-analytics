import type { SolverResult } from '@tacticus/solver-core'
import { plannerBatch } from '@tacticus/solver-core/wasmLoader'
import {
  MAX_TOKENS,
  TWELVE_HOURS_IN_SECONDS
} from '@/app/lib/calculations/token-calculation'
import type { unifiedEncounters } from './season-planner/encounter-means'
import type { BossStageEntry } from './season-sequence'
import type { PlayerBudget } from './unified-orchestrator'

type Projected = NonNullable<ReturnType<typeof unifiedEncounters>>

/** Use only validated encounter projections. Player and boss identities stay local. */
export function solveProjectedStages(
  players: readonly { playerId: string }[],
  budgets: Record<string, PlayerBudget>,
  current: Record<string, number>,
  sequence: readonly BossStageEntry[],
  starts: readonly number[],
  active: readonly { id: string }[][],
  rows: Projected,
  perBoss: number
): (SolverResult | null)[] | null {
  const solve = plannerBatch('solve_stages')
  if (
    !solve ||
    players.length > 30 ||
    sequence.length > 50 ||
    Object.keys(budgets).length !== players.length
  )
    return null

  const banks = new Float64Array(players.length * 3)
  for (const [i, { playerId }] of players.entries()) {
    const { available, reserved } = budgets[playerId]!
    const bank = current[playerId] ?? 0
    if (
      !Number.isSafeInteger(available) ||
      available < 0 ||
      !Number.isSafeInteger(reserved) ||
      reserved < 0 ||
      !Number.isSafeInteger(bank) ||
      bank < 0 ||
      bank > MAX_TOKENS
    )
      return null
    banks[3 * i] = available
    banks[3 * i + 1] = reserved
    banks[3 * i + 2] = bank
  }
  const stages = new Float64Array(sequence.length * 3)
  for (const [i, stage] of sequence.entries()) {
    stages[3 * i] = active[i]!.length
    stages[3 * i + 1] = Number(stage.difficulty === 'hard')
    stages[3 * i + 2] = starts[i] ?? 0
    if (!Number.isFinite(stages[3 * i + 2])) return null
  }
  const width = players.length + 2
  const targets = new Float64Array(rows.length * width)
  for (const [i, { damage, budget }] of rows.entries()) {
    targets[width * i] = budget.requiredTokens
    targets[width * i + 1] = budget.maxTokens
    targets.set(damage, width * i + 2)
  }

  let trace: Uint32Array
  try {
    trace = solve(
      banks,
      stages,
      targets,
      MAX_TOKENS,
      TWELVE_HOURS_IN_SECONDS,
      perBoss
    )
  } catch {
    return null
  }
  if (!(trace instanceof Uint32Array) || trace.length < sequence.length)
    return null

  // Validate the entire trace before mutating a single caller budget.
  const results: (SolverResult | null)[] = []
  const spent = new Uint32Array(players.length)
  const used = new Uint32Array(players.length)
  let cursor = 0
  let first = 0
  for (const [i, encounters] of active.entries()) {
    const header = trace[cursor++]
    if (header === undefined || header > 1 + players.length * encounters.length)
      return null
    const hard = stages[3 * i + 1] === 1
    const accrued = Math.floor(
      Math.max(0, stages[3 * i + 2]!) / TWELVE_HOURS_IN_SECONDS
    )
    if (header <= 1) {
      // No bank skips a stage. No eligible damage still produces coverage.
      let eligible = false
      if (encounters.length) {
        for (let p = 0; p < players.length; p++) {
          if (
            banks[p * 3]! + (hard ? banks[p * 3 + 1]! : 0) <= 0 ||
            banks[p * 3 + 2]! + accrued <= spent[p]!
          )
            continue
          eligible = true
          for (let slot = 0; slot < encounters.length; slot++) {
            const row = rows[first + slot]!
            if (row.budget.requiredTokens > 0 && row.damage[p]! > 0) return null
          }
        }
      }
      if (eligible !== (header === 1)) return null
      if (!eligible) {
        results.push(null)
        first += encounters.length
        continue
      }
    }
    if (!encounters.length) return null
    const assignments: SolverResult['assignments'] = []
    const coverage: SolverResult['coverage'] = {}
    const assigned = [0, 0, 0]
    let totalTokensAssigned = 0
    let totalScore = 0
    let previous = -1
    used.fill(0)
    for (let j = 1; j < header; j++) {
      const player = trace[cursor++]!
      const slot = trace[cursor++]!
      const tokens = trace[cursor++]!
      const encounter = encounters[slot]
      if (!players[player] || !encounter || !tokens || tokens > perBoss)
        return null
      // Prime tier in roster / slot order, then main in roster order.
      const order = slot ? player * 2 + slot - 1 : players.length * 2 + player
      const row = rows[first + slot]!
      const score = row.damage[player]!
      assigned[slot]! += tokens
      used[player]! += tokens
      const base = 3 * player
      const reserved = hard ? Math.min(banks[base + 1]!, tokens) : 0
      banks[base + 1]! -= reserved
      banks[base]! -= tokens - reserved
      spent[player]! += tokens
      if (
        order <= previous ||
        !(score > 0) ||
        assigned[slot]! > row.budget.requiredTokens ||
        used[player]! > MAX_TOKENS ||
        banks[base]! < 0 ||
        spent[player]! > banks[base + 2]! + accrued
      )
        return null
      previous = order
      assignments.push({
        playerId: players[player]!.playerId,
        bossId: encounter.id,
        tokens,
        score
      })
      totalTokensAssigned += tokens
      totalScore += tokens * score
    }
    for (const [slot, { id }] of encounters.entries()) {
      const required = rows[first + slot]!.budget.requiredTokens
      const count = assigned[slot]!
      coverage[id] = {
        required,
        assigned: count,
        gap: required - count,
        percentage: required > 0 ? (count / required) * 100 : 0
      }
    }
    results.push({ assignments, totalTokensAssigned, totalScore, coverage })
    first += encounters.length
  }
  return cursor === trace.length ? results : null
}
