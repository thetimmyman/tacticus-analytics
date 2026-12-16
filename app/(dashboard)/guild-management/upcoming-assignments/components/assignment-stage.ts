import { getBossDisplayName } from '@/app/lib/utils/bossNames'
import { bossNamesMatch } from '@/app/lib/utils/normalize'
import { deriveRarityAndSetFromStageCode } from '@/app/lib/boss-assignments/season-planner/snapshot-logic'
import type {
  CurrentBossAssignmentRow,
  LiveStage
} from './CurrentBossAssignmentsPanel'
import type {
  StageAssignmentEntry,
  PlayerBudgetEntry,
  QueueStageEntry,
  TokenPerformanceData,
  PerformanceData
} from '../types'
import {
  lookupAvgDamageForStage,
  resolveSlotBossNameForStage
} from './queue-helpers'

export interface Stage {
  stageCode: string
  loopIndex: number
  name: string
  current?: LiveStage
  estimate?: QueueStageEntry
  assignments?: StageAssignmentEntry
}

export function stageKey(stage: { loopIndex: number; stageCode: string }) {
  return stage.stageCode + '-' + stage.loopIndex
}

// A selected stage is identified by both its slot and loop. Its index can move after sync.
export function orderedStages(
  live: LiveStage | null,
  sequence: QueueStageEntry[],
  plans: StageAssignmentEntry[]
) {
  const details = new Map(plans.map((p) => [stageKey(p), p]))
  const result: Stage[] = []
  const seen = new Set<string>()
  let liveMatchedSequence = false
  if (live) {
    const key = stageKey(live)
    const matching = sequence.find((s) => stageKey(s) === key)
    liveMatchedSequence = matching !== undefined
    result.push({
      stageCode: live.stageCode,
      loopIndex: live.loopIndex,
      name: live.bossName || matching?.mainBoss || '',
      current: live,
      estimate: matching,
      assignments: details.get(key)
    })
    seen.add(key)
  }
  // Pre-ladder live stages are outside the Legendary/Mythic progression ladder;
  // keep the planner's seeded first ladder stage (`isCurrentStage`) visible after them.
  const skipStaleCurrent =
    live !== null &&
    (deriveRarityAndSetFromStageCode(live.stageCode) !== null ||
      liveMatchedSequence)
  for (const stage of sequence) {
    const key = stageKey(stage)
    if (seen.has(key) || (stage.isCurrentStage && skipStaleCurrent)) continue
    seen.add(key)
    result.push({
      stageCode: stage.stageCode,
      loopIndex: stage.loopIndex,
      name: stage.mainBoss,
      estimate: stage,
      assignments: details.get(key)
    })
  }
  return result
}

function resolveTargetNameForStage(
  stage: QueueStageEntry,
  bossId: string
): string {
  const slot = resolveSlotBossNameForStage(stage, bossId)
  return getBossDisplayName(slot ?? bossId)
}
// Keys like `getGuildTokenPerformance` (`${bossName}_${stageCode}`), fuzzy `bossNamesMatch` fallback.
function lookupTokenEntryForStage(
  stage: QueueStageEntry,
  tokenPerformance: TokenPerformanceData,
  displayName: string,
  bossId: string
) {
  const slotBoss = resolveSlotBossNameForStage(stage, bossId)
  if (!slotBoss) return null
  const bucket = tokenPerformance[displayName]
  if (!bucket) return null
  const stageKey = `${slotBoss}_${stage.stageCode}`
  const exact = bucket[stageKey]
  if (exact) return exact
  const matchKey = Object.keys(bucket).find((k) => bossNamesMatch(k, stageKey))
  return matchKey ? (bucket[matchKey] ?? null) : null
}

export function projectedLineup(
  stage: QueueStageEntry,
  assignments: StageAssignmentEntry | undefined,
  playerBudgets: Record<string, PlayerBudgetEntry> = {},
  tokenPerformance: TokenPerformanceData = {},
  performanceData: PerformanceData = {}
): CurrentBossAssignmentRow[] {
  if (!assignments?.assignments) return []
  const solverScoreByKey = new Map<string, number>()
  assignments.assignments.forEach((a) => {
    solverScoreByKey.set(
      `${a.playerId}:${a.bossId}`,
      Number.isFinite(a.score) ? a.score : 0
    )
  })

  // Stage-level projected HP per encounter, shown on every row (not a running decrement).
  const projectedHpByBossId = new Map<string, number>()
  if (assignments.projections) {
    const mainId = `${stage.stageCode}_main`
    projectedHpByBossId.set(
      mainId,
      assignments.projections.main.projectedRemainingHp
    )
    if (assignments.projections.prime1) {
      projectedHpByBossId.set(
        `${stage.stageCode}_prime1`,
        assignments.projections.prime1.projectedRemainingHp
      )
    }
    if (assignments.projections.prime2) {
      projectedHpByBossId.set(
        `${stage.stageCode}_prime2`,
        assignments.projections.prime2.projectedRemainingHp
      )
    }
  }

  return (
    assignments.assignments
      .filter((a) => a.tokens > 0)
      .map<CurrentBossAssignmentRow>((a) => {
        const budget = playerBudgets[a.playerId]
        const displayName = budget?.displayName?.trim() || 'Unknown member'

        // No expectedDamagePerAttack/tokenEquivalent: they are guild-pooled, not per-player.
        const entry = lookupTokenEntryForStage(
          stage,
          tokenPerformance,
          displayName,
          a.bossId
        )
        let avgDamage: number | null = null
        if (entry && entry.tokensSpent > 0 && entry.actualDamage > 0) {
          const avg = entry.actualDamage / entry.tokensSpent
          if (Number.isFinite(avg) && avg > 0) avgDamage = avg
        }
        // tokenPerformance is sparse; performanceData has better coverage.
        if (avgDamage === null) {
          avgDamage = lookupAvgDamageForStage(
            stage,
            performanceData,
            displayName,
            a.playerId,
            a.bossId
          )
        }

        return {
          playerId: a.playerId,
          unknownMember: !budget?.displayName?.trim(),
          displayName,
          tokensAvailable: null,
          timeToNextToken: null,
          target: resolveTargetNameForStage(stage, a.bossId),
          targetId: a.bossId,
          targetRemainingHp: null,
          planned: a.tokens,
          used: 0,
          remaining: a.tokens,
          avgDamage,
          actualDamage: 0,
          estHpRemaining: projectedHpByBossId.get(a.bossId) ?? null,
          unplanned: false
        }
      })
      // Tokens planned desc, then solver score.
      .sort((a, b) => {
        const byPlanned = b.planned - a.planned
        if (byPlanned !== 0) return byPlanned
        const scoreA = solverScoreByKey.get(`${a.playerId}:${a.targetId}`) ?? 0
        const scoreB = solverScoreByKey.get(`${b.playerId}:${b.targetId}`) ?? 0
        return scoreB - scoreA
      })
  )
}

export type AssignmentStatus =
  | 'defeated'
  | 'complete'
  | 'pending'
  | 'ready'
  | 'waiting'
  | 'planned'
  | 'unknown'
export function assignmentStatus(
  row: CurrentBossAssignmentRow,
  live: boolean,
  attacksMissing: boolean
): AssignmentStatus {
  if (!live) return 'planned'
  if (typeof row.targetRemainingHp === 'number' && row.targetRemainingHp <= 0)
    return 'defeated'
  if (attacksMissing) return 'unknown'
  if (row.remaining <= 0) return 'complete'
  if (row.tokensAvailable === null) return 'pending'
  if (row.tokensAvailable === 0) return 'waiting'
  return 'ready'
}
