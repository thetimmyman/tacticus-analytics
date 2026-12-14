// Synthetic assignment reads for the presentation layer only.
import { reportNames } from './player-reports'
import type { CurrentBossAssignmentRow } from '@/app/(dashboard)/guild-management/upcoming-assignments/components/CurrentBossAssignmentsPanel'
import type {
  SolverResponse,
  QueueStageEntry,
  StageAssignmentEntry
} from '@/app/(dashboard)/guild-management/upcoming-assignments/types'
import { buildSeasonWindowOptions } from '@/app/(dashboard)/boss-assignments/_lib/season-window'

export const exampleWindow = buildSeasonWindowOptions(
  [110, 111, 112, 113, 114],
  112
)
const subjects = [
  'Mortarion',
  'Magnus',
  'Avatar of Khaine',
  'Ghazghkull',
  'Szarekh'
]
const codes = ['M1', 'M2', 'M3', 'L4', 'L5']
const id = (i: number) => 'example-player-' + i
const active = reportNames.map((displayName, i): CurrentBossAssignmentRow => {
  const prime = i === 1 || i === 4
  const planned = i === 6 ? 0 : i % 3 === 0 ? 3 : 2
  const used = i === 6 ? 1 : i % 3
  return {
    playerId: id(i),
    displayName,
    tokensAvailable: i === 4 ? null : i % 4 === 3 ? 0 : 1 + (i % 3),
    timeToNextToken: i === 4 ? null : '1h 12m',
    target: prime ? 'Sibyll' : 'Mortarion',
    targetId: prime ? 'M1_Sub1' : 'M1',
    targetRemainingHp: prime ? 0 : 2850000,
    planned,
    used,
    remaining: Math.max(0, planned - used),
    avgDamage: i === 10 ? null : 489000 - i * 8000,
    actualDamage: used * (433000 - i * 12000),
    estHpRemaining: prime ? 0 : Math.max(0, 2850000 - i * 420000),
    unplanned: i === 6,
    ...(i === 5 ? { cascadedFromTarget: 'Sibyll' } : {})
  }
})
export const exampleCurrent = {
  stageCode: 'M1',
  loopIndex: 2,
  bossName: 'Mortarion',
  maxHp: 6000000,
  remainingHp: 2850000,
  snapshotAt: '2026-01-10T13:07:18Z',
  guildCode: 'EXAMPLE',
  rows: active
}
const sequence: QueueStageEntry[] = Array.from({ length: 10 }, (_, i) => ({
  stageCode: codes[i % 5]!,
  mainBoss: subjects[i % 5]!,
  loopIndex: 2 + Math.floor((i + 2) / 5),
  isCurrentStage: i === 0,
  prime1Boss: i % 2 ? 'Sibyll' : null,
  prime2Boss: null,
  difficulty: i % 2 ? 'hard' : 'medium',
  estimatedTokensNeeded: 12 + i
}))
const queue: StageAssignmentEntry[] = sequence.map((stage, i) => {
  const assignments = Array.from({ length: 6 }, (_, j) => ({
    playerId: id((i + j) % active.length),
    bossId:
      stage.stageCode + (j === 3 && stage.prime1Boss ? '_prime1' : '_main'),
    tokens: (j % 3) + 1,
    score: 1 - j * 0.05
  }))
  const primeTurns = assignments.reduce(
    (sum, turn) => sum + (turn.bossId.endsWith('_prime1') ? turn.tokens : 0),
    0
  )
  const main = {
    bossName: stage.mainBoss,
    startingHp: 6000000,
    projectedRemainingHp: i % 2 ? 270000 : 0,
    projectedDamage: i % 2 ? 5730000 : 6000000,
    tokensPlanned: 12 - primeTurns,
    isPrime: false
  }
  return {
    stageCode: stage.stageCode,
    loopIndex: stage.loopIndex,
    assignments,
    coverage: { required: 12 + i, assigned: 12, percentage: 1200 / (12 + i) },
    projections: {
      main,
      prime1: stage.prime1Boss
        ? {
            ...main,
            bossName: stage.prime1Boss,
            isPrime: true,
            tokensPlanned: primeTurns,
            startingHp: 380000,
            projectedRemainingHp: 0,
            projectedDamage: 380000
          }
        : null,
      prime2: null
    },
    targetCaps:
      i === 1
        ? [
            {
              bossId: 'M2_main',
              encounter: 'main' as const,
              capTokens: 11,
              modelTokensNeeded: 12,
              shortfallTokens: 1
            }
          ]
        : []
  }
})
export const exampleQueue: SolverResponse = {
  success: true,
  warnings: [],
  current_stage: 'M1',
  current_loop: 2,
  sequence,
  stage_assignments: queue,
  player_budgets: Object.fromEntries(
    active.map(({ playerId, displayName }) => [
      playerId,
      {
        playerId,
        displayName,
        totalTokens: 15,
        allocated: 10,
        reserved: 1,
        available: 4
      }
    ])
  ),
  planFreshness: {
    battleDataAsOf: '2026-01-10T13:07:18Z',
    memberSyncMaxAt: '2026-01-10T13:08:18Z',
    liveTokensSource: 'live_api',
    liveTokensCalledAt: '2026-01-10T13:10:05Z'
  },
  metrics: {
    totalTokensPlanned: 120,
    projectedStages: sequence.length,
    strongPlayerReservationRate: 0.1
  }
}
