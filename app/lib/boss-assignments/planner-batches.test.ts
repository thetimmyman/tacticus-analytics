import { classifyPlayers } from './player-classifier'
import type { BossStageEntry } from './season-sequence'
import { afterEach, expect, it, vi } from 'vitest'
import { registerWasmSolver } from '@tacticus/solver-core/wasmLoader'
import {
  buildDamageModel,
  makeDamageTargetKey
} from './season-planner/damage-model'

const base = {
  playerId: 'p',
  bossName: 'Dummy',
  encounterId: 0,
  rarity: null,
  set: null,
  startedOn: '2025-01-02',
  damageDealt: 90
}
const hits = [{ ...base, startedOn: '2025-01-01', damageDealt: 30 }, base]
const options = { referenceAt: base.startedOn, halfLifeDays: 1 }
const legacy = { solve_raid_assignments_json: () => '' }
afterEach(() => {
  registerWasmSolver(null)
  vi.restoreAllMocks()
})

it('weights two hits once each and sends all three groups together', () => {
  const aggregate_damage = vi.fn(() => Float64Array.of(70, 2, 70, 2, 70, 2))
  const binding = { ...legacy, aggregate_damage }
  registerWasmSolver(binding)
  const pow = vi.spyOn(Math, 'pow')
  const model = buildDamageModel(hits, options)
  expect(model.byPlayerOverall.get('p')).toEqual({
    expectedDamage: 70,
    sampleCount: 2
  })
  expect(aggregate_damage).toHaveBeenCalledExactlyOnceWith(
    Float64Array.of(30, 0.5, 0, 1, 2, 90, 1, 0, 1, 2),
    3
  )
  expect(pow).toHaveBeenCalledTimes(2)
})

it('retains first-seen order, zero weights, future hits and legacy date filtering', () => {
  const model = buildDamageModel(
    [
      { ...base, playerId: 'z', startedOn: '2000-01-01' },
      { ...base, startedOn: '1970-01-01' },
      { ...base, startedOn: 'invalid' },
      { ...base, damageDealt: Infinity },
      { ...base, bossName: 'Other', startedOn: '2026-01-01' },
      { ...base, damageDealt: 0 },
      ...hits
    ],
    options
  )
  expect([...model.byPlayerOverall]).toEqual([
    ['z', { expectedDamage: 0, sampleCount: 1 }],
    ['p', { expectedDamage: 78, sampleCount: 3 }]
  ])
  expect([...model.byGuildTarget.values()]).toEqual([
    { expectedDamage: 70, sampleCount: 3 },
    { expectedDamage: 90, sampleCount: 1 }
  ])
  expect([...model.byPlayerTarget.get('p')!.values()]).toEqual([
    { expectedDamage: 90, sampleCount: 1 },
    { expectedDamage: 70, sampleCount: 2 }
  ])
})

const stage = (bossName: string): BossStageEntry => ({
  stageCode: 'L1',
  loopIndex: 0,
  difficulty: 'easy',
  estimatedTokensNeeded: 1,
  isCurrentStage: false,
  encounters: {
    main: { bossName, bossType: bossName, maxHp: 1, remainingHp: 1 },
    prime1: null,
    prime2: null
  }
})

function classify() {
  const damageModel = buildDamageModel([], options)
  for (const id of ['a', 'b']) {
    const values = new Map<
      string,
      { expectedDamage: number; sampleCount: number }
    >()
    for (const [bossName, expectedDamage] of [
      ['Dummy', 10],
      ['Other', 30]
    ] as const) {
      values.set(
        makeDamageTargetKey({ bossName, stageCode: 'L1', encounterId: 0 }),
        { expectedDamage, sampleCount: 1 }
      )
    }
    damageModel.byPlayerTarget.set(id, values)
  }
  return classifyPlayers({
    players: ['a', 'b', 'a', 'c'].map((playerId, i) => ({
      playerId,
      displayName: String(i)
    })),
    damageModel,
    bossSequence: [stage('Dummy'), stage('Missing'), stage('Other')]
  })
}

const expected = ['a', 'b', 'a', 'c'].map((playerId, i) => ({
  playerId,
  displayName: String(i),
  tier: i === 3 ? 'developing' : 'mid',
  overallAvgDamage: i === 3 ? 0 : 20,
  avgDamageByStage: i === 3 ? {} : { L1: 30 }
}))

it('ranks occurrences stably before resolving duplicate IDs in original order', () => {
  expect(classify()).toEqual(expected)
  registerWasmSolver(legacy)
  expect(classify()).toEqual(expected)
  const classify_players = vi.fn(() =>
    Float64Array.of(0, 20, 2, 1, 20, 1, 2, 20, 1, 3, 0, 0)
  )
  registerWasmSolver({ ...legacy, classify_players })
  expect(classify()).toEqual(expected)
  expect(classify_players).toHaveBeenCalledExactlyOnceWith(
    Float64Array.of(10, 0, 30, 10, 0, 30, 10, 0, 30, 0, 0, 0),
    4
  )
})

it.each([
  [
    'trap',
    () => {
      throw Error('trap')
    }
  ],
  ['short', () => Float64Array.of(1)],
  ['invalid count', () => Float64Array.of(80, 2, 70, 2, 70, 1)],
  ['nonfinite', () => Float64Array.of(80, 2, 70, 2, NaN, 2)],
  [
    'duplicate index',
    () => Float64Array.of(0, 25, 2, 1, 20, 1, 2, 20, 1, 2, 0, 0)
  ],
  [
    'unstable ties',
    () => Float64Array.of(1, 20, 2, 0, 20, 1, 2, 20, 1, 3, 0, 0)
  ],
  ['bad tier', () => Float64Array.of(0, 25, 2, 1, 20, 1, 2, 20, 1, 3, 0, 1)]
] as const)('rejects the whole batch on %s', (_, batch) => {
  registerWasmSolver({
    ...legacy,
    aggregate_damage: batch,
    classify_players: batch
  })
  expect(
    buildDamageModel(hits, options).byPlayerTarget.get('p')!.values().next()
      .value
  ).toEqual({ expectedDamage: 70, sampleCount: 2 })
  expect(classify()).toEqual(expected)
})

it('skips empty batches and uses unit weights when decay is disabled', () => {
  const batch = vi.fn(() => new Float64Array())
  registerWasmSolver({
    ...legacy,
    aggregate_damage: batch,
    classify_players: batch
  })
  const damageModel = buildDamageModel([], options)
  expect(
    classifyPlayers({ players: [], damageModel, bossSequence: [] })
  ).toEqual([])
  expect(batch).not.toHaveBeenCalled()
  expect(
    buildDamageModel(hits, { ...options, halfLifeDays: 0 }).byPlayerOverall.get(
      'p'
    )?.expectedDamage
  ).toBe(60)
})
