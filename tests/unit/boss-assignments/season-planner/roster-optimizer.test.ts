import { afterEach, expect, it, vi } from 'vitest'
import { registerWasmSolver } from '@tacticus/solver-core/wasmLoader'
import { generateRosterStrategy } from '@/app/lib/boss-assignments/season-planner/roster-strategy/generate'
import {
  buildInitialRaidState,
  buildStageTemplates,
  FIXTURE_PROGRESSION,
  MS0
} from '@/app/lib/boss-assignments/season-planner/planner-fixtures'
import { buildDamageModel } from '@/app/lib/boss-assignments/season-planner/damage-model'
import * as planner from '@/app/lib/boss-assignments/season-planner/planner-engine'

vi.mock('server-only', () => ({}))
vi.mock('@/app/lib/db', () => ({ serviceDb: () => ({}) }))
vi.mock('@/app/lib/loki/rotation-cache', () => ({
  ensureRotationSnapshot: async () => ({})
}))
vi.mock('@/app/lib/utils/season', () => ({ getLatestSeason: async () => '42' }))
vi.mock('@/app/lib/boss-assignments/init-node-solver', () => ({
  initNodeSolver: async () => true
}))
let days = 1
vi.mock(
  '@/app/lib/boss-assignments/season-planner/roster-strategy/loaders',
  () => ({
    loadGuilds: async () => ({
      guilds: [{ guildCode: 'A' }, { guildCode: 'B' }],
      clusterCode: null
    }),
    loadBattleRows: async () => [],
    loadMembers: async () =>
      Array.from({ length: 8 }, (_, i) => ({
        playerId: 'p' + i,
        displayName: 'Member ' + i,
        guildCode: i < 5 ? 'A' : 'B',
        mappingId: i,
        role: null
      }))
  })
)
vi.mock(
  '@/app/lib/boss-assignments/season-planner/roster-strategy/projection-context',
  () => ({
    projectionWindow: vi.fn(),
    filterBattleRowsForProjection: vi.fn(),
    filterSignalRowsForProjection: vi.fn(),
    filterTokenRowsForProjection: vi.fn(),
    resolveSignalReferenceMs: vi.fn(),
    buildProjectionContext: async () => ({
      season: '42',
      seasonId: null,
      timeZone: 'UTC',
      snapshotAt: new Date(MS0).toISOString(),
      seasonEndMs: MS0 + days * 86400000,
      seasonEndAt: new Date(MS0 + days * 86400000).toISOString(),
      events: new Map(),
      spent: new Map(),
      tokenStateFor: () => ({ available: 3, nextRegenAt: null }),
      stageTemplates: buildStageTemplates(false),
      raidState: buildInitialRaidState(false),
      progressionConfig: FIXTURE_PROGRESSION,
      remainingBossSequence: [],
      damageModel: buildDamageModel([], {
        referenceAt: new Date(MS0).toISOString()
      })
    })
  })
)

const run = () =>
  generateRosterStrategy({
    targetGuildCode: 'A',
    seasonCount: 2,
    optimizerLimit: 1,
    includeInvestments: false
  })
const rows = () =>
  Float64Array.from(
    Array.from({ length: 12 }, () => [2, 0, 0, 0, 0, 0, 200.6, 200.6, 0]).flat()
  )
afterEach(() => {
  days = 1
  registerWasmSolver(null)
  vi.restoreAllMocks()
})

it('shares the baseline, swap and bounded alternatives only within each guild', async () => {
  days = 12
  const request = {
    targetGuildCode: 'A',
    seasonCount: 3,
    sessionsPerDay: 3,
    swap: { outgoingPlayerId: 'p0', incomingPlayerId: 'p5' },
    optimizerLimit: 1,
    includeInvestments: false
  }
  const expected = await generateRosterStrategy(request)
  const runBatch = vi.fn((_input: string, _full: number) => new Float64Array())
  registerWasmSolver({
    solve_raid_assignments_json: () => '',
    roster_scenarios: runBatch
  })
  expect(await generateRosterStrategy(request)).toEqual(expected)
  expect(runBatch).toHaveBeenCalledTimes(2)
  const sizes = runBatch.mock.calls.map(([input, full]) => {
    expect(input).not.toMatch(/p\d|Member|L1_main/)
    const seasons = JSON.parse(input)
    expect(seasons).toHaveLength(3)
    expect(full).toBe(2)
    return seasons[0].groups.length
  })
  expect(sizes.sort((a, b) => a - b)).toEqual([2, 14])
})

it('keeps detailed baselines, first equal swap, partial budget and season rounding', async () => {
  const full = vi.spyOn(planner, 'planSeason')
  const roster_summaries = vi.fn((_input: string) => rows())
  registerWasmSolver({
    solve_raid_assignments_json: () => '',
    roster_summaries
  })
  const result = await run()
  expect(full).toHaveBeenCalledTimes(2)
  expect(roster_summaries).toHaveBeenCalledTimes(2)
  const { groups } = JSON.parse(roster_summaries.mock.calls[0]![0])
  expect(groups).toHaveLength(12)
  expect(groups[0]).toEqual([5, 1, 2, 3, 4])
  expect(groups[11]).toEqual([0, 7, 2, 3, 4])
  expect(result.warnings.join()).toContain('12 of 15')
  expect(result.optimizer[0]).toMatchObject({
    candidatePlayerId: 'p5',
    replacedPlayerId: 'p0',
    baseline: result.baseline.aggregate,
    projected: { appliedDamage: 402 }
  })
})

it.each(['trap', 'short', 'invalid', 'fraction', 'unknown stage'])(
  'replays only the failed season after %s',
  async (fault) => {
    const full = vi.spyOn(planner, 'planSeason')
    const roster_summaries = vi.fn(rows).mockImplementationOnce(() => {
      if (fault === 'trap') throw new Error('trap')
      if (fault === 'short') return new Float64Array(9)
      const data = rows()
      data[99 + (fault === 'unknown stage' ? 5 : 0)] =
        fault === 'invalid' ? NaN : fault === 'fraction' ? 0.5 : 100
      return data
    })
    registerWasmSolver({
      solve_raid_assignments_json: () => '',
      roster_summaries
    })
    const result = await run()
    expect(full).toHaveBeenCalledTimes(14)
    expect(result.optimizer[0]?.projected.appliedDamage).toBe(201)
  }
)
