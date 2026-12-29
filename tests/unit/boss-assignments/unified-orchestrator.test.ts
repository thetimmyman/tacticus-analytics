import { describe, expect, it, vi } from 'vitest'
import { registerWasmSolver, type SolverInputs } from '@tacticus/solver-core'

import { orchestrateMultiStage } from '@/app/lib/boss-assignments/unified-orchestrator'
import * as damage from '@/app/lib/boss-assignments/season-planner/damage-model'
import {
  buildDamageModel,
  type DamageRecord
} from '@/app/lib/boss-assignments/season-planner/damage-model'
import type { ClassifiedPlayer } from '@/app/lib/boss-assignments/player-classifier'
import type { BossStageEntry } from '@/app/lib/boss-assignments/season-sequence'

const REFERENCE_AT = '2026-04-24T00:00:00.000Z'
const RECENT_BATTLE = '2026-04-22T12:00:00.000Z'

const damageRecords: DamageRecord[] = [
  {
    playerId: 'p1',
    bossName: 'Magnus',
    encounterId: 0,
    rarity: 'Legendary',
    set: 3,
    startedOn: RECENT_BATTLE,
    damageDealt: 2_000_000
  },
  {
    playerId: 'p1',
    bossName: 'Thaumacus',
    encounterId: 1,
    rarity: 'Legendary',
    set: 3,
    startedOn: RECENT_BATTLE,
    damageDealt: 1_500_000
  },
  {
    playerId: 'p1',
    bossName: 'Abraxas',
    encounterId: 2,
    rarity: 'Legendary',
    set: 3,
    startedOn: RECENT_BATTLE,
    damageDealt: 1_500_000
  },
  {
    playerId: 'p2',
    bossName: 'Magnus',
    encounterId: 0,
    rarity: 'Legendary',
    set: 3,
    startedOn: RECENT_BATTLE,
    damageDealt: 1_500_000
  },
  {
    playerId: 'p2',
    bossName: 'Thaumacus',
    encounterId: 1,
    rarity: 'Legendary',
    set: 3,
    startedOn: RECENT_BATTLE,
    damageDealt: 1_200_000
  },
  {
    playerId: 'p3',
    bossName: 'Magnus',
    encounterId: 0,
    rarity: 'Legendary',
    set: 3,
    startedOn: RECENT_BATTLE,
    damageDealt: 1_000_000
  },
  {
    playerId: 'p3',
    bossName: 'Thaumacus',
    encounterId: 1,
    rarity: 'Legendary',
    set: 3,
    startedOn: RECENT_BATTLE,
    damageDealt: 800_000
  },
  {
    playerId: 'p4',
    bossName: 'Magnus',
    encounterId: 0,
    rarity: 'Legendary',
    set: 3,
    startedOn: RECENT_BATTLE,
    damageDealt: 800_000
  },
  {
    playerId: 'p4',
    bossName: 'Thaumacus',
    encounterId: 1,
    rarity: 'Legendary',
    set: 3,
    startedOn: RECENT_BATTLE,
    damageDealt: 600_000
  }
]

const damageModel = buildDamageModel(damageRecords, {
  referenceAt: REFERENCE_AT
})

const classifiedPlayers: ClassifiedPlayer[] = [
  {
    playerId: 'p1',
    displayName: 'P1',
    tier: 'strong',
    overallAvgDamage: 1_800_000,
    avgDamageByStage: { L4: 2_000_000 }
  },
  {
    playerId: 'p2',
    displayName: 'P2',
    tier: 'mid',
    overallAvgDamage: 1_400_000,
    avgDamageByStage: { L4: 1_500_000 }
  },
  {
    playerId: 'p3',
    displayName: 'P3',
    tier: 'mid',
    overallAvgDamage: 900_000,
    avgDamageByStage: { L4: 1_000_000 }
  },
  {
    playerId: 'p4',
    displayName: 'P4',
    tier: 'developing',
    overallAvgDamage: 700_000,
    avgDamageByStage: { L4: 800_000 }
  },
  {
    playerId: 'p_silent',
    displayName: 'PSilent',
    tier: 'developing',
    overallAvgDamage: 0,
    avgDamageByStage: {}
  }
]

// L4 has damage records; M2 has none (null propagation). Main HP exceeds 3 tokens.
const bossSequence: BossStageEntry[] = [
  {
    stageCode: 'L4',
    loopIndex: 0,
    difficulty: 'medium',
    estimatedTokensNeeded: 15,
    isCurrentStage: true,
    encounters: {
      main: {
        bossName: 'Magnus',
        bossType: 'Magnus',
        maxHp: 20_000_000,
        remainingHp: 20_000_000
      },
      prime1: {
        bossName: 'Thaumacus',
        bossType: 'Thaumacus',
        maxHp: 4_000_000,
        remainingHp: 4_000_000
      },
      prime2: {
        bossName: 'Abraxas',
        bossType: 'Abraxas',
        maxHp: 4_000_000,
        remainingHp: 4_000_000
      }
    }
  }
]

const ghostSequence: BossStageEntry[] = [
  {
    stageCode: 'M2',
    loopIndex: 0,
    difficulty: 'hard',
    estimatedTokensNeeded: 12,
    isCurrentStage: true,
    encounters: {
      main: {
        bossName: 'GhostBoss',
        bossType: 'GhostBoss',
        maxHp: 10_000_000,
        remainingHp: 10_000_000
      },
      prime1: {
        bossName: 'GhostPrime1',
        bossType: 'GhostPrime1',
        maxHp: 3_000_000,
        remainingHp: 3_000_000
      },
      prime2: {
        bossName: 'GhostPrime2',
        bossType: 'GhostPrime2',
        maxHp: 3_000_000,
        remainingHp: 3_000_000
      }
    }
  }
]

const playerTokens: Record<string, number> = {
  p1: 20,
  p2: 20,
  p3: 20,
  p4: 20,
  p_silent: 20
}

describe('orchestrateMultiStage — invariants locked by the multi-stage review', () => {
  it('projects all assignments in order but debits only known players', () => {
    const assignments = [
      { playerId: 'p1', bossId: 'L4_main', tokens: 1, score: 10 },
      { playerId: 'missing', bossId: 'L4_main', tokens: 2, score: 15 }
    ]
    try {
      registerWasmSolver({
        solve_raid_assignments_json: () =>
          JSON.stringify({
            assignments,
            totalTokensAssigned: 3,
            totalScore: 40,
            coverage: {}
          })
      })
      const plan = orchestrateMultiStage({
        players: classifiedPlayers,
        playerTokens,
        bossSequence,
        damageModel
      })
      const stage = plan.stageAssignments[0]!
      expect(stage.assignments).toEqual(assignments)
      expect(stage.projections.main).toMatchObject({
        tokensPlanned: 3,
        projectedDamage: 40
      })
      expect(stage.projections.prime1).toMatchObject({
        tokensPlanned: 0,
        projectedDamage: 0
      })
      expect(plan.metrics.totalTokensPlanned).toBe(1)
    } finally {
      registerWasmSolver(null)
    }
  })

  it('solves primes (priorityRank=0) before main (priorityRank=1) within a stage', () => {
    const result = orchestrateMultiStage({
      players: classifiedPlayers,
      playerTokens,
      bossSequence,
      damageModel
    })

    expect(result.stageAssignments).toHaveLength(1)
    const stage = result.stageAssignments[0]!

    const prime1Coverage = stage.solverResult.coverage['L4_prime1']
    const prime2Coverage = stage.solverResult.coverage['L4_prime2']
    const mainCoverage = stage.solverResult.coverage['L4_main']

    expect(prime1Coverage).toBeDefined()
    expect(prime2Coverage).toBeDefined()
    expect(mainCoverage).toBeDefined()

    expect(prime1Coverage!.percentage).toBeGreaterThanOrEqual(
      mainCoverage!.percentage - 0.0001
    )
    expect(prime2Coverage!.percentage).toBeGreaterThanOrEqual(
      mainCoverage!.percentage - 0.0001
    )
  })

  it('enforces MAX_TOKENS_PER_PLAYER_PER_BOSS=3 on every (player, boss) pair', () => {
    const result = orchestrateMultiStage({
      players: classifiedPlayers,
      playerTokens,
      bossSequence,
      damageModel
    })

    const perEdge = new Map<string, number>()
    for (const sa of result.stageAssignments) {
      for (const a of sa.assignments) {
        const key = `${a.playerId}::${a.bossId}`
        perEdge.set(key, (perEdge.get(key) ?? 0) + a.tokens)
      }
    }

    for (const [, tokens] of perEdge) {
      expect(tokens).toBeLessThanOrEqual(3)
    }
  })

  it('omits null-expected-damage players from score edges (p_silent on ghost boss)', () => {
    // p_silent misses every fallback tier, so its edge is omitted, not fabricated.
    const result = orchestrateMultiStage({
      players: classifiedPlayers,
      playerTokens,
      bossSequence: ghostSequence,
      damageModel
    })

    expect(result.stageAssignments).toHaveLength(1)
    const stage = result.stageAssignments[0]!

    const silentAssignments = stage.assignments.filter(
      (a) => a.playerId === 'p_silent'
    )
    expect(silentAssignments).toHaveLength(0)
    expect(result.playerBudgets['p_silent']?.allocated).toBe(0)

    // Null exclusion is per player, not a stage shutdown.
    const realAttackerIds = new Set(
      stage.assignments.filter((a) => a.tokens > 0).map((a) => a.playerId)
    )
    expect(realAttackerIds.size).toBeGreaterThan(0)
    expect(realAttackerIds.has('p_silent')).toBe(false)
  })

  it('distributes main-boss tokens across multiple attackers when requiredTokens > 3', () => {
    const result = orchestrateMultiStage({
      players: classifiedPlayers,
      playerTokens,
      bossSequence,
      damageModel
    })

    const stage = result.stageAssignments[0]!
    const mainAttackers = new Set(
      stage.assignments
        .filter((a) => a.bossId === 'L4_main' && a.tokens > 0)
        .map((a) => a.playerId)
    )

    expect(mainAttackers.size).toBeGreaterThanOrEqual(3)
  })

  it('projects per-encounter HP from assignments (Issue 3)', () => {
    const result = orchestrateMultiStage({
      players: classifiedPlayers,
      playerTokens,
      bossSequence,
      damageModel
    })

    const stage = result.stageAssignments[0]!

    expect(stage.projections.main.startingHp).toBe(20_000_000)
    expect(stage.projections.prime1!.startingHp).toBe(4_000_000)

    expect(stage.projections.main.projectedDamage).toBeGreaterThan(0)
    expect(stage.projections.main.projectedRemainingHp).toBeGreaterThanOrEqual(
      0
    )
    expect(stage.projections.main.tokensPlanned).toBeGreaterThan(0)
  })
})

describe('orchestrateMultiStage — time-phased token cap', () => {
  // A generous season budget so only the physical cap binds.
  const twoStageSequence: BossStageEntry[] = [
    {
      stageCode: 'L4',
      loopIndex: 0,
      difficulty: 'medium',
      estimatedTokensNeeded: 6,
      isCurrentStage: true,
      encounters: {
        main: {
          bossName: 'Magnus',
          bossType: 'Magnus',
          maxHp: 5_000_000,
          remainingHp: 5_000_000
        },
        prime1: null,
        prime2: null
      }
    },
    {
      stageCode: 'L5',
      loopIndex: 0,
      difficulty: 'medium',
      estimatedTokensNeeded: 6,
      isCurrentStage: false,
      encounters: {
        main: {
          bossName: 'Magnus',
          bossType: 'Magnus',
          maxHp: 5_000_000,
          remainingHp: 5_000_000
        },
        prime1: null,
        prime2: null
      }
    }
  ]

  const generousBudget: Record<string, number> = {
    p1: 30,
    p2: 30,
    p3: 30,
    p4: 30,
    p_silent: 30
  }

  const first = twoStageSequence[0]!
  const capped = {
    players: classifiedPlayers,
    playerTokens: { p1: 2, p2: 3 },
    damageModel,
    bossSequence: [
      first,
      {
        ...first,
        encounters: {
          ...first.encounters,
          main: { ...first.encounters.main, remainingHp: 0 }
        }
      },
      { ...twoStageSequence[1]!, difficulty: 'hard' as const }
    ],
    currentTokensByPlayer: { p1: 2 },
    stageStartSecondsByIndex: [0, 43200],
    options: { strongReservationFraction: 0.5 }
  }

  it('replaces ten scalar caps with two live stage batches and preserves the plan', () => {
    const baseline = orchestrateMultiStage(capped)
    const tokens_at = vi.fn(() => NaN)
    const legacy = { solve_raid_assignments_json: () => '{}', tokens_at }
    const stage_player_tokens = vi
      .fn()
      .mockReturnValueOnce(new Float64Array([1, 0, 0, 0, 0]))
      .mockReturnValueOnce(new Float64Array([1, 0, 0, 0, 0]))
    try {
      registerWasmSolver(legacy)
      expect(orchestrateMultiStage(capped)).toEqual(baseline)
      expect(tokens_at).toHaveBeenCalledTimes(10)
      tokens_at.mockClear()
      registerWasmSolver({ ...legacy, stage_player_tokens })
      expect(orchestrateMultiStage(capped)).toEqual(baseline)
      expect(stage_player_tokens).toHaveBeenCalledTimes(2)
      expect(tokens_at).not.toHaveBeenCalled()
      expect(stage_player_tokens.mock.calls[1]![0].slice(0, 8)).toEqual(
        new Float64Array([0, 1, 2, 1, 3, 0, 0, 0])
      )
      orchestrateMultiStage({ ...capped, stageStartSecondsByIndex: undefined })
      expect(stage_player_tokens).toHaveBeenCalledTimes(2)
      expect(tokens_at).not.toHaveBeenCalled()
    } finally {
      registerWasmSolver(null)
    }
  })

  it('discards the whole stage on a trap, wrong length or invalid last cap', () => {
    const baseline = orchestrateMultiStage(capped)
    for (const stage_player_tokens of [
      () => {
        throw new Error('trap')
      },
      () => new Float64Array(4),
      () => new Float64Array([0, 1, 0, 0, 0]),
      ...[NaN, -1, 1, 4].map(
        (last) => () => new Float64Array([0, 0, 0, 0, last])
      )
    ]) {
      const tokens_at = vi.fn(() => NaN)
      try {
        registerWasmSolver({
          solve_raid_assignments_json: () => '{}',
          stage_player_tokens,
          tokens_at
        })
        expect(orchestrateMultiStage(capped)).toEqual(baseline)
        expect(tokens_at).toHaveBeenCalledTimes(10)
      } finally {
        registerWasmSolver(null)
      }
    }
  })

  it('enforces physical cap = currentTokens at stage 0 (startSeconds=0)', () => {
    const result = orchestrateMultiStage({
      players: classifiedPlayers,
      playerTokens: generousBudget,
      bossSequence: [twoStageSequence[0]!],
      damageModel,
      currentTokensByPlayer: { p1: 1, p2: 1, p3: 1, p4: 1, p_silent: 1 },
      stageStartSecondsByIndex: [0]
    })

    const stage = result.stageAssignments[0]!
    const perPlayer: Record<string, number> = {}
    for (const a of stage.assignments) {
      perPlayer[a.playerId] = (perPlayer[a.playerId] ?? 0) + a.tokens
    }
    for (const [playerId, tokens] of Object.entries(perPlayer)) {
      expect(
        tokens,
        `player ${playerId} should not exceed physical cap`
      ).toBeLessThanOrEqual(1)
    }
  })

  it('regen accrues across stages — 24h gap gives +2 tokens, capped at MAX_TOKENS=3', () => {
    // Stage 0 cap is 0; stage 1 (t=24h) cap is min(3, 0 + 2) = 2.
    const result = orchestrateMultiStage({
      players: classifiedPlayers,
      playerTokens: generousBudget,
      bossSequence: twoStageSequence,
      damageModel,
      currentTokensByPlayer: { p1: 0, p2: 0, p3: 0, p4: 0, p_silent: 0 },
      stageStartSecondsByIndex: [0, 24 * 60 * 60]
    })

    const stage0 = result.stageAssignments.find((s) => s.stageCode === 'L4')
    const stage1 = result.stageAssignments.find((s) => s.stageCode === 'L5')

    expect(stage0?.assignments ?? []).toHaveLength(0)

    expect(stage1).toBeDefined()
    const perPlayer1: Record<string, number> = {}
    for (const a of stage1!.assignments) {
      perPlayer1[a.playerId] = (perPlayer1[a.playerId] ?? 0) + a.tokens
    }
    for (const [playerId, tokens] of Object.entries(perPlayer1)) {
      expect(tokens, `player ${playerId} stage1 cap`).toBeLessThanOrEqual(2)
    }
  })

  it('falls back to scalar season budget when physical-cap inputs are absent (back-compat)', () => {
    const result = orchestrateMultiStage({
      players: classifiedPlayers,
      playerTokens: generousBudget,
      bossSequence: [twoStageSequence[0]!],
      damageModel
    })

    expect(result.stageAssignments).toHaveLength(1)
    expect(result.stageAssignments[0]!.assignments.length).toBeGreaterThan(0)
  })
})

describe('orchestrateMultiStage — strong player reservations', () => {
  const players: ClassifiedPlayer[] = [
    {
      ...classifiedPlayers[0]!,
      overallAvgDamage: 90,
      avgDamageByStage: { L4: 0 }
    },
    classifiedPlayers[1]!,
    {
      ...classifiedPlayers[2]!,
      tier: 'strong',
      avgDamageByStage: { L4: 40, M2: 90 }
    },
    {
      ...classifiedPlayers[3]!,
      tier: 'strong',
      overallAvgDamage: 100,
      avgDamageByStage: {}
    }
  ]
  const args = {
    players,
    playerTokens: { p1: 5, p2: 3, p3: 4, p4: 0 },
    bossSequence: [
      bossSequence[0]!,
      ghostSequence[0]!,
      { ...bossSequence[0]!, difficulty: 'hard' as const, loopIndex: 1 },
      { ...ghostSequence[0]!, loopIndex: 1 }
    ],
    damageModel,
    options: { strongReservationFraction: 0.5 }
  }

  it('packs strong players once in hard stage order and applies reservations before the forward solve', () => {
    const baseline = orchestrateMultiStage(args)
    const reserve_strong_tokens = vi.fn(() => new Float64Array([5, 2, 0]))
    const solve = vi.fn((_input: string) => '{}')
    try {
      registerWasmSolver({
        solve_raid_assignments_json: solve,
        reserve_strong_tokens
      })
      expect(orchestrateMultiStage(args)).toEqual(baseline)
      expect(reserve_strong_tokens).toHaveBeenCalledExactlyOnceWith(
        new Float64Array([5, 4, 0]),
        new Float64Array([90, 90, 100, 0, 40, 100, 90, 90, 100]),
        0.5
      )

      // A different valid allocation makes a discarded native result observable.
      reserve_strong_tokens.mockReturnValueOnce(new Float64Array([3, 4, 0]))
      solve.mockClear()
      const result = orchestrateMultiStage(args)
      const first = JSON.parse(solve.mock.calls[0]![0]) as SolverInputs
      expect(first.players.map(({ id, maxTokens }) => [id, maxTokens])).toEqual(
        [
          ['p1', 2],
          ['p2', 3]
        ]
      )
      for (const budget of Object.values(result.playerBudgets)) {
        expect(budget.reserved).toBe(0)
        expect(budget.available + budget.allocated).toBe(budget.totalTokens)
      }
    } finally {
      registerWasmSolver(null)
    }
  })

  it('falls back with untouched budgets for legacy, trapped or malformed results', () => {
    const baseline = orchestrateMultiStage(args)
    const legacy = { solve_raid_assignments_json: () => '{}' }
    const reserve_strong_tokens = vi.fn()
    try {
      registerWasmSolver(legacy)
      expect(orchestrateMultiStage(args)).toEqual(baseline)
      registerWasmSolver({ ...legacy, reserve_strong_tokens })
      reserve_strong_tokens.mockImplementationOnce(() => {
        throw new Error('simulated trap')
      })
      expect(orchestrateMultiStage(args)).toEqual(baseline)
      for (const invalid of [
        [3, 4, 0],
        new Float64Array([3, 4]),
        new Float64Array([3, 4, 1]),
        new Float64Array([3, 4, -1]),
        new Float64Array([3, 1.5, 0]),
        new Float64Array([3, 4, NaN]),
        new Float64Array([3, 4, Infinity]),
        new Float64Array([3, 1, 0]),
        new Float64Array([3, 0, 0]),
        new Float64Array([5, 4, 0]),
        new Float64Array([0, 0, 0])
      ]) {
        reserve_strong_tokens.mockReturnValueOnce(invalid)
        expect(orchestrateMultiStage(args)).toEqual(baseline)
      }
    } finally {
      registerWasmSolver(null)
    }
  })

  it('keeps duplicate IDs and unsupported inputs out of the reservation export', () => {
    const reserve_strong_tokens = vi.fn(() => new Float64Array())
    const stage = structuredClone(ghostSequence[0]!)
    stage.encounters.main.remainingHp = 0
    const plan = { ...args, bossSequence: [stage] }
    try {
      registerWasmSolver({
        solve_raid_assignments_json: () => '{}',
        reserve_strong_tokens
      })
      for (const p1 of [-1, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
        orchestrateMultiStage({
          ...plan,
          playerTokens: { ...args.playerTokens, p1 }
        })
      }
      for (const strongReservationFraction of [-0.1, 1.1, NaN, Infinity]) {
        orchestrateMultiStage({
          ...plan,
          options: { strongReservationFraction }
        })
      }
      for (const extra of [
        players[0]!,
        { ...players[0]!, tier: 'mid' as const },
        { ...players[0]!, playerId: 'p5', overallAvgDamage: Infinity },
        { ...players[0]!, playerId: 'p5', avgDamageByStage: { M2: NaN } }
      ]) {
        orchestrateMultiStage({ ...plan, players: [...players, extra] })
      }
      orchestrateMultiStage({ ...args, bossSequence })
      orchestrateMultiStage({ ...args, players: [players[1]!] })
      expect(reserve_strong_tokens).not.toHaveBeenCalled()
    } finally {
      registerWasmSolver(null)
    }
  })
})

describe('orchestrateMultiStage — projected stage batch', () => {
  const players = Array.from({ length: 30 }, (_, i) => ({
    ...classifiedPlayers[1]!,
    playerId: 'member-' + i,
    displayName: 'Shared name'
  }))
  const sequence = Array.from({ length: 10 }, (_, loopIndex) => ({
    ...bossSequence[0]!,
    loopIndex,
    encounters: {
      main: { ...bossSequence[0]!.encounters.main, remainingHp: 140 },
      prime1: null,
      prime2: null
    }
  }))
  const plan = {
    players,
    playerTokens: Object.fromEntries(players.map((p) => [p.playerId, 5])),
    currentTokensByPlayer: Object.fromEntries(
      players.map((p) => [p.playerId, 1])
    ),
    stageStartSecondsByIndex: sequence.map(() => 0),
    damageModel: buildDamageModel(
      players.map(({ playerId }) => ({
        ...damageRecords[0]!,
        playerId,
        damageDealt: 100
      })),
      { referenceAt: RECENT_BATTLE }
    ),
    bossSequence: sequence
  }
  const unified_encounters = () =>
    Float64Array.from([
      ...sequence.flatMap(() => [2, 2, 4, 2, 0]),
      ...players.map(() => 100)
    ])
  // Two one-token players per stage, tied in roster order. No tick between stages.
  const trace = () =>
    Uint32Array.from(
      sequence.flatMap((_, i) => [3, 2 * i, 0, 1, 2 * i + 1, 0, 1])
    )

  it('spends the initial banks once across simultaneous loops without per-stage calls', () => {
    const expected = orchestrateMultiStage(plan)
    expect(expected.metrics.totalTokensPlanned).toBe(20)
    expect(
      expected.stageAssignments.at(-1)?.assignments.map((a) => a.playerId)
    ).toEqual(['member-18', 'member-19'])
    const solve_stages = vi.fn(trace)
    const solve_raid_assignments_json = vi.fn(() => '')
    const stage_player_tokens = vi.fn(() => new Float64Array())
    try {
      registerWasmSolver({
        solve_raid_assignments_json,
        stage_player_tokens,
        unified_encounters,
        solve_stages
      })
      expect(orchestrateMultiStage(plan)).toEqual(expected)
      expect(solve_stages).toHaveBeenCalledOnce()
      expect(solve_raid_assignments_json).not.toHaveBeenCalled()
      expect(stage_player_tokens).not.toHaveBeenCalled()
    } finally {
      registerWasmSolver(null)
    }
  })

  it('keeps prime priority, officer rounding and hard-stage reserves across skipped loops', () => {
    const mixed: BossStageEntry[] = sequence.slice(0, 6).map((stage, i) => ({
      ...stage,
      difficulty: i === 4 ? 'hard' : 'easy',
      encounters: {
        main: { ...stage.encounters.main, remainingHp: i === 1 ? 0 : 141 },
        prime1: null,
        prime2: {
          ...bossSequence[0]!.encounters.prime2!,
          remainingHp: 141,
          budgetSource: 'officer_target',
          budgetTokens: 1.9
        }
      }
    }))
    const args = {
      ...plan,
      players: [
        { ...players[0]!, tier: 'strong' as const },
        ...players.slice(1)
      ],
      bossSequence: mixed,
      playerTokens: { 'member-0': 3 },
      stageStartSecondsByIndex: [0, 0, 43199.999, 43200, 86400, 86400]
    }
    const baseline = orchestrateMultiStage(args)
    expect(baseline.stageAssignments.map((s) => s.loopIndex)).toEqual([0, 4])
    expect(
      baseline.stageAssignments[1]!.assignments.map((a) => a.bossId)
    ).toEqual(['L4_prime2', 'L4_main'])
    const projections = () =>
      Float64Array.from([
        ...Array.from({ length: 5 }, () => [
          2, 3, 6, 3, 0, 1, 1, 1, 3, 1
        ]).flat(),
        ...new Array<number>(60).fill(100)
      ])
    let initial: Float64Array | undefined
    const solve_stages = vi.fn(
      (banks: Float64Array, _stages: Float64Array, _targets: Float64Array) => {
        initial = banks.slice(0, 6)
        return Uint32Array.of(2, 0, 1, 1, 0, 0, 0, 3, 0, 1, 1, 0, 0, 1, 0)
      }
    )
    const solve_raid_assignments_json = vi.fn(() => '')
    try {
      registerWasmSolver({
        solve_raid_assignments_json,
        unified_encounters: projections,
        solve_stages
      })
      expect(orchestrateMultiStage(args)).toEqual(baseline)
      expect(solve_stages).toHaveBeenCalledOnce()
      expect(solve_raid_assignments_json).not.toHaveBeenCalled()
      const [, stages, targets] = solve_stages.mock.calls[0]!
      expect(initial).toEqual(Float64Array.of(1, 2, 1, 0, 0, 1))
      expect(stages.slice(3, 9)).toEqual(
        Float64Array.of(0, 0, 0, 2, 0, 43199.999)
      )
      expect(stages.slice(12, 15)).toEqual(Float64Array.of(2, 1, 86400))
      const width = players.length + 2
      expect(targets).toHaveLength(10 * width)
      expect(targets.slice(0, 3)).toEqual(Float64Array.of(3, 6, 100))
      expect(targets.slice(width, width + 3)).toEqual(
        Float64Array.of(1, 1, 100)
      )
    } finally {
      registerWasmSolver(null)
    }
  })

  it('discards a failed or corrupt trace without applying a partial allocation', () => {
    const baseline = orchestrateMultiStage(plan)
    const bad = (position: number, value: number) => () => {
      const data = trace()
      data[position] = value
      return data
    }
    const solve_raid_assignments_json = vi.fn(() => '')
    try {
      for (const solve_stages of [
        () => {
          throw new Error('trap')
        },
        () => trace().subarray(0, -1),
        () => Uint32Array.of(...trace(), 0),
        () => new Uint32Array(sequence.length),
        () => new Uint32Array(sequence.length).fill(1),
        bad(68, 1), // absent prime
        bad(67, 30), // outside roster
        bad(67, 18), // duplicate edge
        bad(64, 20), // reversed roster order
        bad(64, 0), // bank used in a previous loop
        bad(69, 2) // exceeds demand
      ]) {
        solve_raid_assignments_json.mockClear()
        registerWasmSolver({
          solve_raid_assignments_json,
          unified_encounters,
          solve_stages
        })
        expect(orchestrateMultiStage(plan)).toEqual(baseline)
        expect(solve_raid_assignments_json).toHaveBeenCalledTimes(
          sequence.length
        )
      }
    } finally {
      registerWasmSolver(null)
    }
  })

  it('keeps small, ambiguous and unphased plans on the existing path', () => {
    const solve_stages = vi.fn(trace)
    try {
      registerWasmSolver({
        solve_raid_assignments_json: () => '',
        unified_encounters,
        solve_stages
      })
      orchestrateMultiStage({ ...plan, bossSequence: sequence.slice(0, 8) })
      orchestrateMultiStage({ ...plan, stageStartSecondsByIndex: undefined })
      orchestrateMultiStage({
        ...plan,
        players: [...players.slice(1), players[1]!]
      })
      orchestrateMultiStage({
        ...plan,
        currentTokensByPlayer: { 'member-1': 1.5 }
      })
      expect(solve_stages).not.toHaveBeenCalled()
    } finally {
      registerWasmSolver(null)
    }
  })
})

describe('orchestrateMultiStage — stage encounter budgets', () => {
  const stage = structuredClone(bossSequence[0]!)
  Object.assign(stage.encounters.main, {
    remainingHp: 281,
    budgetSource: 'officer_target',
    budgetTokens: 1.9
  })
  Object.assign(stage.encounters.prime1!, {
    remainingHp: 70,
    budgetSource: 'model_estimate',
    budgetTokens: 1
  })
  Object.assign(stage.encounters.prime2!, {
    remainingHp: 63,
    budgetSource: 'officer_target',
    budgetTokens: 3
  })
  const args = {
    players: classifiedPlayers.slice(0, 3),
    playerTokens: { p1: 3, p2: 0, p3: 3 },
    bossSequence: [stage],
    damageModel: buildDamageModel(
      [
        { ...damageRecords[0]!, damageDealt: 80 },
        { ...damageRecords[3]!, damageDealt: 120 },
        { ...damageRecords[2]!, encounterId: 1, damageDealt: 90 },
        {
          ...damageRecords[2]!,
          playerId: 'p2',
          encounterId: 1,
          damageDealt: 90
        }
      ],
      { referenceAt: RECENT_BATTLE }
    )
  }

  it('estimates each active pair once, retaining zero scores and the full roster', () => {
    const estimate = vi
      .spyOn(damage, 'estimateDamage')
      .mockImplementation((_, { playerId, bossName }) => ({
        expectedDamage:
          playerId === 'p1' ? (bossName === 'Magnus' ? 80 : 0) : null,
        sampleCount: 1,
        confidence: 'low',
        source: 'player_target'
      }))
    const solve = vi.fn((_input: string) => '{}')
    const skipped = structuredClone(stage)
    skipped.encounters.main.remainingHp = 0
    const partial = structuredClone(stage)
    partial.encounters.prime1!.remainingHp = -1
    try {
      registerWasmSolver({ solve_raid_assignments_json: solve })
      orchestrateMultiStage({ ...args, bossSequence: [skipped, partial] })
      expect(estimate).toHaveBeenCalledTimes(6)
      for (const { playerId } of args.players) {
        expect(estimate).toHaveBeenCalledWith(args.damageModel, {
          playerId,
          stageCode: 'L4',
          bossName: 'Magnus',
          encounterId: 0
        })
        expect(estimate).toHaveBeenCalledWith(args.damageModel, {
          playerId,
          stageCode: 'L4',
          bossName: 'Abraxas',
          encounterId: 1
        })
      }
      const input = JSON.parse(solve.mock.calls[0]![0]) as SolverInputs
      expect(input.scores).toEqual({
        p1: { L4_main: 80, L4_prime2: 0 },
        p2: {},
        p3: {}
      })
    } finally {
      estimate.mockRestore()
      registerWasmSolver(null)
    }
  })

  const budgets = new Float64Array([
    1, 1, 1, 5, 1, 2, 2, 4, 2, 0, 2, 2, 3, 2, 3
  ])

  it('shares damage across loops but keeps separate caps and missing edges', () => {
    const sequence = Array.from({ length: 30 }, (_, loopIndex) => ({
      ...structuredClone(stage),
      loopIndex
    }))
    sequence[1]!.encounters.main.remainingHp = 70
    const plan = { ...args, bossSequence: sequence }
    const solve = vi.fn((_input: string) => '{}')
    const packed = new Float64Array(450 + 9)
    for (let i = 0; i < 30; i++) packed.set(budgets, i * 15)
    packed[18] = 2
    packed.set([80, 120, 100, 85, 105, 0, 90, 90, 90], 450)
    const unified_encounters = vi.fn(() => packed)
    try {
      registerWasmSolver({ solve_raid_assignments_json: solve })
      const baseline = orchestrateMultiStage(plan)
      const inputs = solve.mock.calls.slice()
      solve.mockClear()
      registerWasmSolver({
        solve_raid_assignments_json: solve,
        unified_encounters
      })
      const estimate = vi.spyOn(damage, 'estimateDamage')
      expect(orchestrateMultiStage(plan)).toEqual(baseline)
      expect(unified_encounters).toHaveBeenCalledTimes(1)
      expect(estimate).not.toHaveBeenCalled()
      expect(solve.mock.calls).toEqual(inputs)
      packed[458] = NaN
      expect(orchestrateMultiStage(plan)).toEqual(baseline)
      expect(estimate).toHaveBeenCalledTimes(270)
      orchestrateMultiStage(args)
      expect(unified_encounters).toHaveBeenCalledTimes(2)
    } finally {
      vi.restoreAllMocks()
      registerWasmSolver(null)
    }
  })

  it('uses one batch for all active encounters in roster order', () => {
    const baseline = orchestrateMultiStage(args)
    const stage_encounter_token_budgets = vi.fn(() => budgets)
    const encounter_token_budget = vi.fn()
    const solve = vi.fn((_input: string) => '{}')
    try {
      registerWasmSolver({
        solve_raid_assignments_json: solve,
        stage_encounter_token_budgets,
        encounter_token_budget
      })
      expect(orchestrateMultiStage(args)).toEqual(baseline)
      expect(stage_encounter_token_budgets).toHaveBeenCalledExactlyOnceWith(
        new Float64Array([80, 120, 100, 85, 105, 0, 90, 90, 90]),
        new Float64Array([281, 70, 63]),
        new Float64Array([1.9, 0, 3]),
        2,
        0.7,
        2
      )
      // Distinguish a consumed batch from a silently recomputed scalar plan.
      const alternate = budgets.slice()
      alternate[3] = 9
      alternate.set([2, 3, 6, 3, 0], 5)
      stage_encounter_token_budgets.mockReturnValueOnce(alternate)
      const result = orchestrateMultiStage(args)
      const input = JSON.parse(solve.mock.calls[1]![0]) as SolverInputs
      expect(input.bosses).toMatchObject([
        { id: 'L4_main', minTokens: 1, requiredTokens: 1, maxTokens: 1 },
        { id: 'L4_prime1', minTokens: 2, requiredTokens: 3, maxTokens: 6 },
        { id: 'L4_prime2', minTokens: 2, requiredTokens: 2, maxTokens: 3 }
      ])
      expect(result.stageAssignments[0]!.targetCaps).toEqual([
        {
          bossId: 'L4_main',
          encounter: 'main',
          capTokens: 1,
          modelTokensNeeded: 9,
          shortfallTokens: 8
        }
      ])
      expect(encounter_token_budget).not.toHaveBeenCalled()
    } finally {
      registerWasmSolver(null)
    }
  })

  it('falls back for the entire stage on older modules, traps or a bad final budget', () => {
    const baseline = orchestrateMultiStage(args)
    const encounter_token_budget = vi.fn()
    const legacy = {
      solve_raid_assignments_json: () => '{}',
      encounter_token_budget
    }
    const stage_encounter_token_budgets = vi.fn()
    try {
      registerWasmSolver(legacy)
      expect(orchestrateMultiStage(args)).toEqual(baseline)
      expect(encounter_token_budget.mock.calls).toEqual([
        [100, 281, 2, 0.7, 2, 1.9],
        [95, 70, 2, 0.7, 2, 0],
        [90, 63, 2, 0.7, 2, 3]
      ])

      registerWasmSolver({ ...legacy, stage_encounter_token_budgets })
      stage_encounter_token_budgets.mockImplementationOnce(() => {
        throw new Error('simulated trap')
      })
      expect(orchestrateMultiStage(args)).toEqual(baseline)
      const partial = budgets.slice()
      partial[3] = 9 // This valid first row must be discarded too.
      const withLastRow = (...row: number[]) =>
        new Float64Array([...partial.slice(0, 10), ...row])
      for (const invalid of [
        Array.from(partial),
        partial.slice(0, -1),
        withLastRow(2, 2, 1, 2, 3),
        withLastRow(2, 2, 3, NaN, 3),
        withLastRow(2, 2, 3, 2.5, 3),
        withLastRow(2, 2, 3, 2, 4)
      ]) {
        encounter_token_budget.mockClear()
        stage_encounter_token_budgets.mockReturnValueOnce(invalid)
        expect(orchestrateMultiStage(args)).toEqual(baseline)
        expect(encounter_token_budget).toHaveBeenCalledTimes(3)
      }

      stage_encounter_token_budgets.mockClear()
      orchestrateMultiStage({ ...args, options: { minTokensPerBoss: 2.5 } })
      expect(stage_encounter_token_budgets).not.toHaveBeenCalled()
    } finally {
      registerWasmSolver(null)
    }
  })
})

describe('orchestrateMultiStage — officer-target allocation caps', () => {
  // The solver's ceiling is max(requiredTokens, minTokens), so both are clamped.
  const withBudget = (
    budgets: Partial<
      Record<
        'main' | 'prime1' | 'prime2',
        {
          budgetTokens: number
          budgetSource: 'officer_target' | 'model_estimate'
        }
      >
    >
  ): BossStageEntry[] => {
    const cloned = structuredClone(bossSequence)
    const encounters = cloned[0]!.encounters
    if (budgets.main) Object.assign(encounters.main, budgets.main)
    if (budgets.prime1 && encounters.prime1)
      Object.assign(encounters.prime1, budgets.prime1)
    if (budgets.prime2 && encounters.prime2)
      Object.assign(encounters.prime2, budgets.prime2)
    return cloned
  }

  it('uses the loaded budget for the solver and the uncapped model for warnings', () => {
    const encounter_token_budget = vi.fn(
      () => new Float64Array([1, 1, 1, 9, 1])
    )
    const solve = vi.fn((_input: string) => '{}')
    try {
      registerWasmSolver({
        solve_raid_assignments_json: solve,
        encounter_token_budget
      })
      const sequence = withBudget({
        main: { budgetTokens: 1.5, budgetSource: 'officer_target' }
      })
      const stage = sequence[0]!
      stage.encounters = {
        main: stage.encounters.main,
        prime1: null,
        prime2: null
      }
      const result = orchestrateMultiStage({
        players: classifiedPlayers.slice(0, 1),
        playerTokens,
        bossSequence: sequence,
        damageModel
      })
      expect(encounter_token_budget).toHaveBeenCalledWith(
        2_000_000,
        20_000_000,
        2,
        0.7,
        2,
        1.5
      )
      const inputs = JSON.parse(solve.mock.calls[0]![0]) as SolverInputs
      expect(inputs.bosses[0]).toMatchObject({
        minTokens: 1,
        requiredTokens: 1,
        maxTokens: 1
      })
      expect(result.stageAssignments[0]!.targetCaps).toEqual([
        {
          bossId: 'L4_main',
          encounter: 'main',
          capTokens: 1,
          modelTokensNeeded: 9,
          shortfallTokens: 8
        }
      ])
    } finally {
      registerWasmSolver(null)
    }
  })

  it('keeps the no-damage budget with legacy, failed or invalid exports', () => {
    const args = {
      players: classifiedPlayers,
      playerTokens,
      bossSequence: withBudget({
        main: { budgetTokens: 1, budgetSource: 'model_estimate' }
      }),
      damageModel: buildDamageModel([], { referenceAt: REFERENCE_AT }),
      options: { minTokensPerBoss: 3 }
    }
    const baseline = orchestrateMultiStage(args)
    const solve = vi.fn((_input: string) => '{}')
    const legacy = { solve_raid_assignments_json: solve }
    try {
      registerWasmSolver(legacy)
      expect(orchestrateMultiStage(args)).toEqual(baseline)
      const encounter_token_budget = vi
        .fn()
        .mockImplementationOnce(() => {
          throw new Error('simulated trap')
        })
        .mockReturnValueOnce(new Float64Array([3, 3, 6]))
        .mockReturnValueOnce(new Float64Array([3, 3, NaN, 3, 0]))
      registerWasmSolver({ ...legacy, encounter_token_budget })
      expect(orchestrateMultiStage(args)).toEqual(baseline)
      expect(encounter_token_budget).toHaveBeenCalledWith(
        0,
        20_000_000,
        3,
        0.7,
        2,
        0
      )
      const inputs = JSON.parse(solve.mock.calls[1]![0]) as SolverInputs
      for (const boss of inputs.bosses) {
        expect(boss).toMatchObject({
          minTokens: 3,
          requiredTokens: 3,
          maxTokens: 6
        })
      }

      encounter_token_budget.mockClear()
      orchestrateMultiStage({ ...args, options: { minTokensPerBoss: 2.5 } })
      expect(encounter_token_budget).not.toHaveBeenCalled()
    } finally {
      registerWasmSolver(null)
    }
  })

  it('caps allocation at a binding officer target and surfaces the shortfall', () => {
    const result = orchestrateMultiStage({
      players: classifiedPlayers,
      playerTokens,
      bossSequence: withBudget({
        main: { budgetTokens: 5, budgetSource: 'officer_target' }
      }),
      damageModel
    })

    const stage = result.stageAssignments[0]!
    expect(stage.solverResult.coverage['L4_main']!.required).toBe(5)
    const mainTokens = stage.assignments
      .filter((a) => a.bossId === 'L4_main')
      .reduce((s, a) => s + a.tokens, 0)
    expect(mainTokens).toBeLessThanOrEqual(5)

    expect(stage.targetCaps).toBeDefined()
    expect(stage.targetCaps).toHaveLength(1)
    const cap = stage.targetCaps![0]!
    expect(cap).toMatchObject({
      bossId: 'L4_main',
      encounter: 'main',
      capTokens: 5
    })
    expect(cap.modelTokensNeeded).toBeGreaterThan(5)
    expect(cap.shortfallTokens).toBe(cap.modelTokensNeeded - 5)
  })

  it('does NOT bind (and reports nothing) when the target exceeds the model demand', () => {
    const baseline = orchestrateMultiStage({
      players: classifiedPlayers,
      playerTokens,
      bossSequence,
      damageModel
    })
    const generous = orchestrateMultiStage({
      players: classifiedPlayers,
      playerTokens,
      bossSequence: withBudget({
        main: { budgetTokens: 500, budgetSource: 'officer_target' }
      }),
      damageModel
    })

    expect(generous.stageAssignments[0]!.targetCaps).toBeUndefined()
    expect(generous.stageAssignments).toStrictEqual(baseline.stageAssignments)
  })

  it('ignores model_estimate-sourced budgets entirely (target-less identity)', () => {
    const baseline = orchestrateMultiStage({
      players: classifiedPlayers,
      playerTokens,
      bossSequence,
      damageModel
    })
    const modelBudget = orchestrateMultiStage({
      players: classifiedPlayers,
      playerTokens,
      bossSequence: withBudget({
        main: { budgetTokens: 5, budgetSource: 'model_estimate' }
      }),
      damageModel
    })

    expect(modelBudget.stageAssignments[0]!.targetCaps).toBeUndefined()
    expect(modelBudget.stageAssignments).toStrictEqual(
      baseline.stageAssignments
    )
  })

  it('a target below minTokensPerBoss wins over the floor (officer intent)', () => {
    const result = orchestrateMultiStage({
      players: classifiedPlayers,
      playerTokens,
      bossSequence: withBudget({
        prime1: { budgetTokens: 1, budgetSource: 'officer_target' }
      }),
      damageModel
    })

    const stage = result.stageAssignments[0]!
    expect(stage.solverResult.coverage['L4_prime1']!.required).toBe(1)
    const prime1Tokens = stage.assignments
      .filter((a) => a.bossId === 'L4_prime1')
      .reduce((s, a) => s + a.tokens, 0)
    expect(prime1Tokens).toBeLessThanOrEqual(1)
    expect(
      stage.targetCaps!.some(
        (c) => c.bossId === 'L4_prime1' && c.capTokens === 1
      )
    ).toBe(true)
  })
})
