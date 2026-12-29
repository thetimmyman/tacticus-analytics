import {
  solveAssignments,
  type SolverBoss,
  type SolverPlayer,
  type SolverResult,
  type Assignment
} from '@tacticus/solver-core'
import {
  encounterTokenBudgetWithWasm,
  isWasmSolverLoaded,
  reserveStrongTokensWithWasm,
  stageEncounterTokenBudgetsWithWasm,
  stagePlayerTokensWithWasm
} from '@tacticus/solver-core/wasmLoader'
import type { BossStageEntry } from '@/app/lib/boss-assignments/season-sequence'
import type { ClassifiedPlayer } from '@/app/lib/boss-assignments/player-classifier'
import type { DamageModel } from '@/app/lib/boss-assignments/season-planner/damage-model'
import {
  estimateDamage,
  makeDamageTargetKey
} from '@/app/lib/boss-assignments/season-planner/damage-model'
import { unifiedEncounters } from './season-planner/encounter-means'
import { solveProjectedStages } from './stage-solves'
import { tokensAt } from '@/app/lib/boss-assignments/stage-timing'
import {
  MAX_TOKENS,
  TWELVE_HOURS_IN_SECONDS
} from '@/app/lib/calculations/token-calculation'

export interface PlayerBudget {
  playerId: string
  displayName: string
  totalTokens: number
  allocated: number
  reserved: number
  available: number
}

export interface StageEncounterProjection {
  bossName: string
  startingHp: number
  projectedRemainingHp: number
  projectedDamage: number
  tokensPlanned: number
  isPrime: boolean
}

export interface StageTargetCapNote {
  bossId: string
  encounter: 'main' | 'prime1' | 'prime2'
  capTokens: number
  modelTokensNeeded: number
  shortfallTokens: number
}

export interface StageAssignment {
  stageCode: string
  loopIndex: number
  solverResult: SolverResult
  assignments: Assignment[]
  projections: {
    main: StageEncounterProjection
    prime1: StageEncounterProjection | null
    prime2: StageEncounterProjection | null
  }
  targetCaps?: StageTargetCapNote[]
}

export interface OrchestratorResult {
  stageAssignments: StageAssignment[]
  playerBudgets: Record<string, PlayerBudget>
  sequence: BossStageEntry[]
  warnings: string[]
  metrics: {
    totalTokensPlanned: number
    projectedStages: number
    strongPlayerReservationRate: number
  }
}

export interface OrchestratorOptions {
  minTokensPerBoss: number
  /** Fraction of strong players' tokens reserved for hard bosses. */
  strongReservationFraction: number
}

const DEFAULT_OPTIONS: OrchestratorOptions = {
  minTokensPerBoss: 2,
  strongReservationFraction: 0.4
}

// avgDamage is a mean; scale down so the plan still kills when attackers under-perform.
const KILL_ESTIMATE_PESSIMISM = 0.7
const MAX_TOKEN_MULTIPLIER = 2

function encounterTokenBudget(
  damage: readonly number[],
  remainingHp: number,
  minimum: number,
  officerTarget: number | null
) {
  // Counting no-history players as zero inflates requiredTokens.
  let sum = 0
  let count = 0
  for (const value of damage) {
    if (value > 0) {
      sum += value
      count++
    }
  }
  const avgDamage = count > 0 ? sum / count : 0
  const budget = encounterTokenBudgetWithWasm(
    avgDamage,
    remainingHp,
    minimum,
    KILL_ESTIMATE_PESSIMISM,
    MAX_TOKEN_MULTIPLIER,
    officerTarget
  )
  if (budget) return budget

  const conservativeAvgDamage = avgDamage * KILL_ESTIMATE_PESSIMISM
  const tokensNeeded =
    conservativeAvgDamage > 0
      ? Math.ceil(remainingHp / conservativeAvgDamage)
      : minimum
  const modelRequiredTokens = Math.max(minimum, tokensNeeded)
  const officerCap =
    officerTarget === null ? null : Math.max(1, Math.trunc(officerTarget))
  const uncappedMaxTokens = Math.max(
    minimum,
    tokensNeeded * MAX_TOKEN_MULTIPLIER
  )
  return {
    minTokens: officerCap === null ? minimum : Math.min(minimum, officerCap),
    requiredTokens:
      officerCap === null
        ? modelRequiredTokens
        : Math.min(modelRequiredTokens, officerCap),
    maxTokens:
      officerCap === null
        ? uncappedMaxTokens
        : Math.min(uncappedMaxTokens, officerCap),
    modelRequiredTokens,
    officerCap
  }
}

function activeEncounters(stage: BossStageEntry) {
  if (stage.encounters.main.remainingHp <= 0) return []
  const targets = []
  for (const slot of ['main', 'prime1', 'prime2'] as const) {
    const enc = stage.encounters[slot]
    if (!enc || (slot !== 'main' && !(enc.remainingHp > 0))) continue
    const isPrime = slot !== 'main'
    targets.push({
      enc,
      slot,
      isPrime,
      id: `${stage.stageCode}_${slot}`,
      bossName: enc.bossName,
      stageCode: stage.stageCode,
      // Both prime slots use the same history category in unified assignments.
      encounterId: isPrime ? 1 : 0,
      remainingHp: enc.remainingHp,
      officerTarget:
        enc.budgetSource === 'officer_target' &&
        typeof enc.budgetTokens === 'number' &&
        enc.budgetTokens > 0
          ? enc.budgetTokens
          : null
    })
  }
  return targets
}

const PRIORITY_RANK_PRIME = 0
const PRIORITY_RANK_MAIN = 1

// Matches the in-game daily cap; stops one strong player absorbing a boss's whole requirement.
const MAX_TOKENS_PER_PLAYER_PER_BOSS = 3

/**
 * Backward pass reserves strong players' tokens for hard stages; forward pass
 * solves each stage with min-cost max-flow and deducts used tokens.
 */
export function orchestrateMultiStage(args: {
  players: ClassifiedPlayer[]
  playerTokens: Record<string, number>
  bossSequence: BossStageEntry[]
  damageModel: DamageModel
  options?: Partial<OrchestratorOptions>
  currentTokensByPlayer?: Record<string, number>
  stageStartSecondsByIndex?: ReadonlyArray<number>
}): OrchestratorResult {
  const { players, playerTokens, bossSequence, damageModel } = args
  const options = { ...DEFAULT_OPTIONS, ...args.options }
  const warnings: string[] = []
  const currentTokensByPlayer = args.currentTokensByPlayer
  const stageStartSecondsByIndex = args.stageStartSecondsByIndex
  const physicalCapEnabled = Boolean(
    currentTokensByPlayer && stageStartSecondsByIndex
  )

  if (bossSequence.length === 0 || players.length === 0) {
    return {
      stageAssignments: [],
      playerBudgets: {},
      sequence: bossSequence,
      warnings: ['No stages or players available for planning'],
      metrics: {
        totalTokensPlanned: 0,
        projectedStages: 0,
        strongPlayerReservationRate: 0
      }
    }
  }

  const budgets: Record<string, PlayerBudget> = {}
  for (const player of players) {
    const total = playerTokens[player.playerId] ?? 0
    budgets[player.playerId] = {
      playerId: player.playerId,
      displayName: player.displayName,
      totalTokens: total,
      allocated: 0,
      reserved: 0,
      available: total
    }
  }

  const strongPlayers = players.filter((p) => p.tier === 'strong')
  const hardStages = bossSequence.filter((s) => s.difficulty === 'hard')

  const shouldReserve = strongPlayers.length > 0 && hardStages.length > 0
  // Duplicate player IDs share a budget in the TypeScript pass.
  const reservations =
    shouldReserve &&
    isWasmSolverLoaded() &&
    Object.keys(budgets).length === players.length
      ? reserveStrongTokensWithWasm(
          strongPlayers.map((p) => budgets[p.playerId]!.totalTokens),
          hardStages.flatMap(({ stageCode }) =>
            strongPlayers.map(
              (p) => p.avgDamageByStage[stageCode] ?? p.overallAvgDamage
            )
          ),
          options.strongReservationFraction
        )
      : null

  if (reservations) {
    for (const [i, player] of strongPlayers.entries()) {
      const budget = budgets[player.playerId]!
      budget.reserved = reservations[i]!
      budget.available -= budget.reserved
    }
  } else if (shouldReserve) {
    const reservationPerStage = Math.ceil(
      (strongPlayers.length * options.strongReservationFraction) /
        hardStages.length
    )

    for (const stage of hardStages) {
      const rankedForStage = [...strongPlayers].sort((a, b) => {
        const aDmg = a.avgDamageByStage[stage.stageCode] ?? a.overallAvgDamage
        const bDmg = b.avgDamageByStage[stage.stageCode] ?? b.overallAvgDamage
        return bDmg - aDmg
      })

      let reserved = 0
      for (const player of rankedForStage) {
        if (reserved >= reservationPerStage) break
        const budget = budgets[player.playerId]
        if (!budget || budget.available <= 0) continue

        const toReserve = Math.min(
          Math.ceil(budget.totalTokens * options.strongReservationFraction),
          budget.available
        )
        if (toReserve <= 0) continue

        budget.reserved += toReserve
        budget.available -= toReserve
        reserved += 1
      }
    }
  }

  const stageAssignments: StageAssignment[] = []
  let totalTokensPlanned = 0
  const active = bossSequence.map(activeEncounters)
  const projectionsByEncounter = unifiedEncounters(
    damageModel,
    players.map((p) => p.playerId),
    active.flat(),
    makeDamageTargetKey,
    options.minTokensPerBoss,
    KILL_ESTIMATE_PESSIMISM,
    MAX_TOKEN_MULTIPLIER
  )
  const stageSolves =
    projectionsByEncounter && currentTokensByPlayer && stageStartSecondsByIndex
      ? solveProjectedStages(
          players,
          budgets,
          currentTokensByPlayer,
          bossSequence,
          stageStartSecondsByIndex,
          active,
          projectionsByEncounter,
          MAX_TOKENS_PER_PLAYER_PER_BOSS
        )
      : null
  const fallbackPlayers = stageSolves ? [] : players
  let nextEncounter = 0

  for (let stageIdx = 0; stageIdx < bossSequence.length; stageIdx++) {
    const stage = bossSequence[stageIdx]!
    const mainHp = stage.encounters.main.remainingHp
    if (mainHp <= 0) continue

    const stageStartSeconds = physicalCapEnabled
      ? (stageStartSecondsByIndex![stageIdx] ?? 0)
      : 0

    const isHardStage = stage.difficulty === 'hard'
    const stageTokens =
      !stageSolves && physicalCapEnabled
        ? stagePlayerTokensWithWasm(
            () => {
              const rows = new Float64Array(players.length * 4)
              players.forEach(({ playerId }, i) => {
                const budget = budgets[playerId]
                rows[4 * i] = budget?.available ?? 0
                rows[4 * i + 1] = budget?.reserved ?? 0
                rows[4 * i + 2] = currentTokensByPlayer![playerId] ?? 0
                rows[4 * i + 3] = budget?.allocated ?? 0
              })
              return rows
            },
            isHardStage,
            stageStartSeconds,
            MAX_TOKENS,
            TWELVE_HOURS_IN_SECONDS
          )
        : null

    const solverPlayers: SolverPlayer[] = fallbackPlayers
      .map((player, i) => {
        if (stageTokens)
          return {
            id: player.playerId,
            name: player.displayName,
            maxTokens: stageTokens[i]!
          }
        const budget = budgets[player.playerId]
        const available = budget?.available ?? 0
        const effectiveTokens = isHardStage
          ? available + (budget?.reserved ?? 0)
          : available

        let maxTokens = Math.max(0, effectiveTokens)
        if (physicalCapEnabled) {
          const currentTokens = currentTokensByPlayer![player.playerId] ?? 0
          const allocatedBefore = budget?.allocated ?? 0
          const physicalCap = tokensAt({
            currentTokens,
            allocatedBefore,
            elapsedSeconds: stageStartSeconds,
            maxTokens: MAX_TOKENS,
            regenSeconds: TWELVE_HOURS_IN_SECONDS
          })
          maxTokens = Math.min(maxTokens, physicalCap)
        }

        return {
          id: player.playerId,
          name: player.displayName,
          maxTokens
        }
      })
      .filter((p) => p.maxTokens > 0)

    const solverBosses: SolverBoss[] = []
    const targetCaps: StageTargetCapNote[] = []
    const encounters = active[stageIdx]!
    // Include players without tokens in the mean. Missing damage omits an edge.
    const scores: Record<string, Record<string, number>> = Object.fromEntries(
      fallbackPlayers.map(({ playerId }) => [playerId, {}])
    )
    const encounterBudgets = []
    if (projectionsByEncounter) {
      for (const { id } of encounters) {
        const row = projectionsByEncounter[nextEncounter++]!
        encounterBudgets.push(row.budget)
        if (stageSolves) continue
        for (const [column, { playerId }] of players.entries()) {
          const value = row.damage[column]!
          // estimateDamage selects strictly positive signals or returns null.
          if (value > 0) scores[playerId]![id] = value
        }
      }
    } else {
      const rows = encounters.map(
        ({
          id,
          bossName,
          stageCode,
          encounterId,
          remainingHp,
          officerTarget
        }) => {
          const damage = players.map(({ playerId }) => {
            const { expectedDamage } = estimateDamage(damageModel, {
              playerId,
              bossName,
              stageCode,
              encounterId
            })
            if (expectedDamage != null) scores[playerId]![id] = expectedDamage
            return expectedDamage ?? 0
          })
          return { damage, remainingHp, officerTarget }
        }
      )
      encounterBudgets.push(
        ...(stageEncounterTokenBudgetsWithWasm(
          rows,
          options.minTokensPerBoss,
          KILL_ESTIMATE_PESSIMISM,
          MAX_TOKEN_MULTIPLIER
        ) ??
          rows.map(({ damage, remainingHp, officerTarget }) =>
            encounterTokenBudget(
              damage,
              remainingHp,
              options.minTokensPerBoss,
              officerTarget
            )
          ))
      )
    }

    for (const [i, { enc, id, slot, isPrime }] of encounters.entries()) {
      const {
        minTokens,
        requiredTokens,
        maxTokens,
        modelRequiredTokens,
        officerCap
      } = encounterBudgets[i]!

      if (officerCap !== null && officerCap < modelRequiredTokens) {
        targetCaps.push({
          bossId: id,
          encounter: slot,
          capTokens: officerCap,
          modelTokensNeeded: modelRequiredTokens,
          shortfallTokens: modelRequiredTokens - officerCap
        })
      }

      if (stageSolves) continue
      solverBosses.push({
        id,
        name: enc.bossName,
        level: stage.stageCode,
        isPrime,
        requiredTokens,
        minTokens,
        maxTokens,
        priorityRank: isPrime ? PRIORITY_RANK_PRIME : PRIORITY_RANK_MAIN,
        maxTokensPerPlayer: MAX_TOKENS_PER_PLAYER_PER_BOSS
      })
    }

    if (
      stageSolves
        ? !stageSolves[stageIdx]
        : solverPlayers.length === 0 || solverBosses.length === 0
    ) {
      warnings.push(
        `No players or bosses for stage ${stage.stageCode} loop ${stage.loopIndex}`
      )
      continue
    }

    const solverResult =
      stageSolves?.[stageIdx] ??
      solveAssignments({
        players: solverPlayers,
        bosses: solverBosses,
        scores
      })

    const totals = new Map<
      string,
      { projectedDamage: number; tokensPlanned: number }
    >()
    for (const assignment of solverResult.assignments) {
      const sum = totals.get(assignment.bossId) ?? {
        projectedDamage: 0,
        tokensPlanned: 0
      }
      sum.projectedDamage += assignment.tokens * assignment.score
      sum.tokensPlanned += assignment.tokens
      totals.set(assignment.bossId, sum)

      const budget = budgets[assignment.playerId]
      if (!budget) continue

      if (isHardStage && budget.reserved > 0) {
        const fromReserved = Math.min(assignment.tokens, budget.reserved)
        budget.reserved -= fromReserved
        budget.allocated += fromReserved
        const fromAvailable = assignment.tokens - fromReserved
        budget.available -= fromAvailable
        budget.allocated += fromAvailable
      } else {
        budget.available -= assignment.tokens
        budget.allocated += assignment.tokens
      }

      totalTokensPlanned += assignment.tokens
    }

    const projectEncounter = (
      enc: { bossName: string; remainingHp: number } | null,
      solverBossId: string,
      isPrime: boolean
    ): StageEncounterProjection | null => {
      if (!enc || enc.remainingHp <= 0) return null
      const { projectedDamage, tokensPlanned } = totals.get(solverBossId) ?? {
        projectedDamage: 0,
        tokensPlanned: 0
      }
      return {
        bossName: enc.bossName,
        startingHp: enc.remainingHp,
        projectedRemainingHp: Math.max(0, enc.remainingHp - projectedDamage),
        projectedDamage,
        tokensPlanned,
        isPrime
      }
    }

    const projections = {
      main: projectEncounter(
        stage.encounters.main,
        `${stage.stageCode}_main`,
        false
      ) ?? {
        bossName: stage.encounters.main.bossName,
        startingHp: stage.encounters.main.remainingHp,
        projectedRemainingHp: stage.encounters.main.remainingHp,
        projectedDamage: 0,
        tokensPlanned: 0,
        isPrime: false
      },
      prime1: projectEncounter(
        stage.encounters.prime1,
        `${stage.stageCode}_prime1`,
        true
      ),
      prime2: projectEncounter(
        stage.encounters.prime2,
        `${stage.stageCode}_prime2`,
        true
      )
    }

    stageAssignments.push({
      stageCode: stage.stageCode,
      loopIndex: stage.loopIndex,
      solverResult,
      assignments: solverResult.assignments,
      projections,
      ...(targetCaps.length > 0 ? { targetCaps } : {})
    })
  }

  for (const budget of Object.values(budgets)) {
    if (budget.reserved > 0) {
      budget.available += budget.reserved
      budget.reserved = 0
    }
  }

  const strongTokensReserved = strongPlayers.reduce(
    (sum, p) => sum + (budgets[p.playerId]?.allocated ?? 0),
    0
  )
  const strongTokensTotal = strongPlayers.reduce(
    (sum, p) => sum + (budgets[p.playerId]?.totalTokens ?? 0),
    0
  )
  const strongPlayerReservationRate =
    strongTokensTotal > 0 ? strongTokensReserved / strongTokensTotal : 0

  return {
    stageAssignments,
    playerBudgets: budgets,
    sequence: bossSequence,
    warnings,
    metrics: {
      totalTokensPlanned,
      projectedStages: stageAssignments.length,
      strongPlayerReservationRate
    }
  }
}
