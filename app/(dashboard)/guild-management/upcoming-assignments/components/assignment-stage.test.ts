import { describe, expect, it } from 'vitest'
import { orderedStages } from './assignment-stage'
import type { LiveStage } from './CurrentBossAssignmentsPanel'
import type { QueueStageEntry, StageAssignmentEntry } from '../types'

function makeQueueStage(
  stageCode: string,
  loopIndex: number,
  isCurrentStage: boolean,
  mainBoss = `Boss_${stageCode}`
): QueueStageEntry {
  return {
    stageCode,
    loopIndex,
    difficulty: 'easy',
    estimatedTokensNeeded: 10,
    isCurrentStage,
    mainBoss,
    prime1Boss: null,
    prime2Boss: null
  }
}

function makePlan(stageCode: string, loopIndex: number): StageAssignmentEntry {
  return {
    stageCode,
    loopIndex,
    assignments: [
      {
        playerId: 'player-1',
        bossId: `${stageCode}_main`,
        tokens: 2,
        score: 500_000
      }
    ],
    coverage: {
      required: 10,
      assigned: 2,
      percentage: 20
    }
  }
}

function makeLiveStage(
  stageCode: string,
  loopIndex = 0,
  bossName = `Live_${stageCode}`
): LiveStage {
  return {
    stageCode,
    loopIndex,
    bossName,
    rows: [],
    remainingHp: 150_000,
    maxHp: 300_000,
    snapshotAt: '2026-01-01T12:00:00Z'
  }
}

describe('orderedStages', () => {
  it('preserves seeded L1 stage and its assignments when live boss is pre-ladder', () => {
    const live = makeLiveStage('E5', 0, 'PreLadderBoss')
    const sequence = [
      makeQueueStage('L1', 0, true, 'ScreamerKiller'),
      makeQueueStage('L2', 0, false, 'Mortarion')
    ]
    const plans = [makePlan('L1', 0), makePlan('L2', 0)]

    const stages = orderedStages(live, sequence, plans)

    expect(stages.map((s) => `${s.stageCode}-${s.loopIndex}`)).toEqual([
      'E5-0',
      'L1-0',
      'L2-0'
    ])
    expect(stages[0]?.current).toBe(live)
    expect(stages[0]?.estimate).toBeUndefined()
    expect(stages[1]?.estimate).toBe(sequence[0])
    expect(stages[1]?.assignments).toBe(plans[0])
    expect(stages[2]?.estimate).toBe(sequence[1])
    expect(stages[2]?.assignments).toBe(plans[1])
  })

  it('skips a stale isCurrentStage entry when live boss is already further on the ladder', () => {
    const live = makeLiveStage('L2', 0, 'Mortarion')
    const sequence = [
      makeQueueStage('L1', 0, true, 'ScreamerKiller'),
      makeQueueStage('L2', 0, false, 'Mortarion'),
      makeQueueStage('M1', 0, false, 'Szarekh')
    ]
    const plans = [makePlan('L1', 0), makePlan('L2', 0), makePlan('M1', 0)]

    const stages = orderedStages(live, sequence, plans)

    expect(stages.map((s) => `${s.stageCode}-${s.loopIndex}`)).toEqual([
      'L2-0',
      'M1-0'
    ])
    expect(stages[0]?.current).toBe(live)
    expect(stages[0]?.estimate).toBe(sequence[1])
    expect(stages[0]?.assignments).toBe(plans[1])
  })

  it('deduplicates without dropping when a custom sequence explicitly includes a pre-ladder live stage', () => {
    const live = makeLiveStage('E5', 0, 'EpicFinalBoss')
    const sequence = [
      makeQueueStage('E4', 0, true, 'PrevEpic'),
      makeQueueStage('E5', 0, false, 'EpicFinalBoss'),
      makeQueueStage('L1', 0, false, 'ScreamerKiller')
    ]
    const plans = [makePlan('E5', 0), makePlan('L1', 0)]

    const stages = orderedStages(live, sequence, plans)

    expect(stages.map((s) => `${s.stageCode}-${s.loopIndex}`)).toEqual([
      'E5-0',
      'L1-0'
    ])
    expect(stages[0]?.estimate).toBe(sequence[1])
    expect(stages[0]?.assignments).toBe(plans[0])
  })

  it('returns the full sequence including isCurrentStage when live is null', () => {
    const sequence = [
      makeQueueStage('L1', 0, true, 'ScreamerKiller'),
      makeQueueStage('L2', 0, false, 'Mortarion')
    ]
    const plans = [makePlan('L1', 0)]

    const stages = orderedStages(null, sequence, plans)

    expect(stages.map((s) => `${s.stageCode}-${s.loopIndex}`)).toEqual([
      'L1-0',
      'L2-0'
    ])
    expect(stages[0]?.assignments).toBe(plans[0])
  })
})
