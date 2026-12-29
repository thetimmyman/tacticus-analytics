import { registerWasmSolver } from '@tacticus/solver-core/wasmLoader'
import { prepareSignalHistory } from '@/app/lib/boss-assignments/season-planner/roster-strategy/signals'
import { expect, it, vi } from 'vitest'
import {
  buildInitialRaidState,
  buildStageTemplates,
  FIXTURE_PROGRESSION,
  MS0
} from '@/app/lib/boss-assignments/season-planner/planner-fixtures'
import {
  buildDamageModel,
  makeDamageTargetKey
} from '@/app/lib/boss-assignments/season-planner/damage-model'
import * as sessions from '@/app/lib/boss-assignments/season-planner/sessions'
import {
  createGuildProjector,
  candidateFits,
  replaceMember
} from '@/app/lib/boss-assignments/season-planner/roster-strategy/project'
import * as strategy from '@/app/lib/boss-assignments/season-planner/roster-strategy-core'

vi.mock('server-only', () => ({}))

it('prepares each distinct player once per season across repeated swaps', () => {
  const contributions = vi.spyOn(strategy, 'summarizeMemberContributions')
  const schedule = vi.spyOn(sessions, 'generateSessions')
  const tokenStateFor = vi.fn(() => ({
    available: 0.25,
    nextRegenAt: MS0 + 43200000
  }))
  const snapshotAt = new Date(MS0).toISOString()
  const seasonEndMs = MS0 + 86400000
  const contexts = ['UTC', 'America/New_York'].map((timeZone, i) => ({
    timeZone,
    season: String(i),
    seasonId: null,
    snapshotAt,
    seasonEndMs,
    seasonEndAt: new Date(seasonEndMs).toISOString(),
    tokenStateFor,
    spent: new Map([['p3', 27.9]]),
    events: new Map(),
    stageTemplates: buildStageTemplates(false),
    raidState: buildInitialRaidState(false),
    progressionConfig: FIXTURE_PROGRESSION,
    damageModel: buildDamageModel(
      [1, 2, 3].map((id) => ({
        playerId: `p${id}`,
        bossName: 'L1_main',
        encounterId: 0,
        rarity: null,
        set: null,
        startedOn: snapshotAt,
        damageDealt: 50 * id
      })),
      { referenceAt: snapshotAt }
    )
  }))
  const options = {
    guildCode: 'A',
    contexts,
    lookbackDays: 30,
    sessionsPerDay: 2
  }
  const member = (id: number) => ({
    playerId: 'p' + id,
    displayName: 'Member ' + id,
    mappingId: id,
    guildCode: id === 3 ? 'B' : 'A',
    role: null
  })
  const roster = [member(1), member(2)]
  const swaps = roster.map((p) => replaceMember(roster, p.playerId, member(3)))
  const projector = createGuildProjector(options)
  const baseline = projector.full(roster)
  const results = projector.batch([...swaps, ...swaps])
  expect(contributions).toHaveBeenCalledTimes(1)
  contributions.mockRestore()
  expect(baseline.aggregate.appliedDamage).toBeGreaterThan(0)
  expect(schedule).toHaveBeenCalledTimes(6)
  expect(tokenStateFor).toHaveBeenCalledTimes(6)
  expect(
    baseline.seasons.map((s) => s.summary.tokensRemainingSpendable)
  ).toEqual([5, 5])
  expect(projector.full(roster)).toEqual(baseline)
  schedule.mockRestore()
  for (const [i, members] of swaps.entries()) {
    const fresh = createGuildProjector(options).full(members)
    expect(results[i]).toEqual(fresh.aggregate)
    expect(results[i + 2]).toEqual(fresh.aggregate)
    expect(
      fresh.seasons.map((s) => s.summary.tokensRemainingSpendable)
    ).toEqual([3, 3])
    expect(projector.full(members)).toEqual(fresh)
    expect(fresh.contributions.map((row) => row.playerId)).toContain('p3')
  }
  expect(tokenStateFor).toHaveBeenCalledTimes(14)
})

it('batches the original roster once per season and schedules late swaps separately', () => {
  const day = 86_400_000
  const start = Date.UTC(2025, 0, 1, 18)
  const at = new Date(start).toISOString()
  const context = {
    timeZone: 'UTC',
    season: '1',
    seasonId: null,
    snapshotAt: at,
    seasonEndMs: start + 10 * day,
    seasonEndAt: new Date(start + 10 * day).toISOString(),
    tokenStateFor: () => ({ available: 3, nextRegenAt: null }),
    spent: new Map(),
    events: new Map(),
    stageTemplates: buildStageTemplates(false),
    raidState: buildInitialRaidState(false),
    progressionConfig: FIXTURE_PROGRESSION,
    damageModel: buildDamageModel([], { referenceAt: at })
  }
  const members = Array.from({ length: 16 }, (_, i) => ({
    playerId: 'member-' + i,
    displayName: 'Member ' + i,
    mappingId: i,
    guildCode: 'A',
    role: null
  }))
  const options = {
    guildCode: 'A',
    contexts: [context],
    lookbackDays: 30,
    sessionsPerDay: 1
  }
  const expected = createGuildProjector(options).full(members)
  const run = vi.fn(() =>
    Float64Array.from([
      ...members.map((_, i) => (i + 1) * 10),
      ...members.flatMap(() =>
        Array.from({ length: 10 }, (_, d) => start + d * day)
      )
    ])
  )
  registerWasmSolver({
    solve_raid_assignments_json: () => '',
    guild_sessions: run
  })
  const scalar = vi.spyOn(sessions, 'generateSessions')
  try {
    const projector = createGuildProjector(options)
    expect(projector.full(members)).toEqual(expected)
    expect(run).toHaveBeenCalledTimes(1)
    expect(scalar).not.toHaveBeenCalled()
    const late = [{ ...members[0]!, playerId: 'late' }]
    projector.full(late)
    projector.full(late)
    expect(scalar).toHaveBeenCalledTimes(1)
    expect(run).toHaveBeenCalledTimes(1)
  } finally {
    scalar.mockRestore()
    registerWasmSolver(null)
  }
})

it('falls back as a whole for clipped, unsupported or trapped contribution batches', () => {
  const snapshotAt = new Date(MS0).toISOString()
  const seasonEndMs = MS0 + 12 * 86400000
  const context = {
    timeZone: 'UTC',
    season: '1',
    seasonId: null,
    snapshotAt,
    seasonEndMs,
    seasonEndAt: new Date(seasonEndMs).toISOString(),
    tokenStateFor: () => ({ available: 3, nextRegenAt: null }),
    spent: new Map(),
    events: new Map(),
    stageTemplates: buildStageTemplates(false),
    raidState: buildInitialRaidState(false),
    progressionConfig: FIXTURE_PROGRESSION,
    damageModel: buildDamageModel([], { referenceAt: snapshotAt })
  }
  const projector = createGuildProjector({
    guildCode: 'A',
    contexts: [context, context],
    lookbackDays: 30,
    sessionsPerDay: 2
  })
  const members = Array.from({ length: 30 }, (_, i) => ({
    playerId: 'synthetic-' + i,
    displayName: ' ',
    mappingId: i,
    guildCode: 'A',
    role: null
  }))
  const expected = projector.full(members)
  expect(expected.contributions).toHaveLength(30)
  const run = vi
    .fn((_input: string) => new Float64Array(1))
    .mockImplementationOnce(() => {
      throw new Error('unsupported')
    })
    .mockReturnValueOnce(new Float64Array(108).fill(NaN))
  registerWasmSolver({
    solve_raid_assignments_json: () => '',
    roster_projection: run
  })
  try {
    projector.full(members.slice(0, 1))
    projector.full([...members, members[0]!])
    expect(run).not.toHaveBeenCalled()
    for (let i = 0; i < 3; i++)
      expect(projector.full(members)).toEqual(expected)
    expect(run).toHaveBeenCalledTimes(3)
    expect(run.mock.calls[0]![0]).not.toContain('synthetic-')
    // Zero-spend members with sessions still appear, sorted by fallback name.
    const valid = new Float64Array(108)
    expected.seasons.forEach(({ summary }, i) => {
      valid.set([0, summary.tokensHeld, summary.wastedTokens], i * 9)
    })
    run.mockReturnValueOnce(valid)
    const fallback = vi.spyOn(strategy, 'summarizeMemberContributions')
    try {
      expect(projector.full(members)).toEqual(expected)
      expect(fallback).not.toHaveBeenCalled()
    } finally {
      fallback.mockRestore()
    }
  } finally {
    registerWasmSolver(null)
  }
})

it('shares signal models only within the same request and reference instant', () => {
  const at = Date.parse('2025-02-03T00:00:00Z')
  const row = {
    userId: 'member',
    Guild: null,
    displayName: null,
    Season: 1,
    Name: null,
    encounterId: null,
    rarity: null,
    set: null,
    startedOn: '2025-02-02T01:00:00+01:00',
    damageType: 'Battle',
    damageDealt: 40
  }
  const rows = [
    row,
    { ...row, startedOn: 'invalid' },
    { ...row, damageType: 'Bomb' },
    { ...row, startedOn: new Date(at + 1).toISOString(), damageDealt: 60 }
  ]
  const history = prepareSignalHistory(rows, 1, buildDamageModel)
  const before = history(at)
  expect(history(at)).toBe(before)
  expect(before.events.get('member')).toEqual([row.startedOn, row.startedOn])
  expect(before.recent.get('member')).toBe(1)
  expect(
    before.damageModel.byPlayerOverall.get('member')?.expectedDamage
  ).toBeCloseTo(40)
  expect(history(at + 1).guildAvgTokenDamage).toBe(50)
  expect(history(at + 1).recent.get('member')).toBe(1)
  expect(prepareSignalHistory([], 1, buildDamageModel)(at).events.size).toBe(0)
})

it('keeps repeated personal targets, excludes skipped primes and ignores overall estimates', () => {
  const members = Array.from({ length: 52 }, (_, i) => ({
    playerId: 'p' + i,
    mappingId: i,
    displayName: 'Member',
    guildCode: 'B',
    role: null
  }))
  const model = buildDamageModel([])
  const target = { bossName: 'Boss', stageCode: 'L1', encounterId: 0 }
  const stat = { expectedDamage: 1.25, sampleCount: 2 }
  model.byPlayerTarget.set(
    'p0',
    new Map([
      [makeDamageTargetKey(target), stat],
      [makeDamageTargetKey({ ...target, encounterId: 1 }), stat]
    ])
  )
  model.byPlayerOverall.set('p1', stat)
  const main = {
    bossName: 'Boss',
    bossType: 'Boss',
    maxHp: 100,
    remainingHp: 100
  }
  const stage = {
    stageCode: 'L1',
    loopIndex: 0,
    estimatedTokensNeeded: 1,
    difficulty: 'easy' as const,
    isCurrentStage: false,
    encounters: { main, prime1: { ...main, skipped: true }, prime2: null }
  }
  const contexts = [
    {
      damageModel: model,
      remainingBossSequence: Array.from({ length: 11 }, () => stage)
    }
  ]
  const expected = candidateFits(members, contexts)
  expect(expected[0]).toMatchObject({ fitDamage: 13, sampleCount: 20 })
  expect(expected[1]).toMatchObject({ fitDamage: 0, sampleCount: 0 })
  const batch = vi.fn(
    (_rows: Float64Array, _width: number) => new Float64Array()
  )
  registerWasmSolver({
    solve_raid_assignments_json: () => '',
    candidate_fits: batch
  })
  try {
    expect(candidateFits(members, contexts)).toEqual(expected)
    expect(batch).toHaveBeenCalledTimes(1)
    const [rows, width] = batch.mock.calls[0]!
    expect(width).toBe(10)
    expect(rows.slice(0, 22)).toEqual(
      Float64Array.from([
        ...Array.from({ length: 10 }, () => [1.25, 2]).flat(),
        0,
        0
      ])
    )
    const output = new Float64Array(104)
    output.set([13, 20])
    batch.mockReturnValue(output)
    expect(candidateFits(members, contexts)).toEqual(expected)
    candidateFits(members.slice(0, 1), contexts)
    expect(batch).toHaveBeenCalledTimes(2)
  } finally {
    registerWasmSolver(null)
  }
})
