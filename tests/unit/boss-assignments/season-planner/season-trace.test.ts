import { afterEach, expect, it, vi } from 'vitest'
import { registerWasmSolver } from '@tacticus/solver-core/wasmLoader'
import { planSeason } from '@/app/lib/boss-assignments/season-planner/planner-engine'
import {
  buildInitialRaidState,
  buildPlayers,
  buildStageTemplates,
  constantDamage,
  FIXTURE_PROGRESSION,
  FIXTURE_STAMINA,
  MS0
} from '@/app/lib/boss-assignments/season-planner/planner-fixtures'

afterEach(() => registerWasmSolver(null))

it('limits tracing to large static plans and recovers from traps and corrupt rows', () => {
  const [member] = buildPlayers()
  const args = {
    players: Array.from({ length: 15 }, (_, i) => ({
      ...member!,
      playerId: 'synthetic-' + i
    })),
    initialRaidState: buildInitialRaidState(true),
    stageTemplates: buildStageTemplates(true),
    options: {
      snapshotAt: MS0,
      seasonEndAt: MS0 + 10 * 86400000,
      stamina: FIXTURE_STAMINA,
      optionalSpendMinHpMultiplier: 1.25,
      seasonMaxTokens: 28
    },
    estimateDamage: constantDamage,
    progressionConfig: FIXTURE_PROGRESSION
  }
  const expected = planSeason(args)
  const trace = vi
    .fn((_input: string) => new Float64Array(8 + 300 * 18))
    .mockImplementationOnce(() => {
      throw new Error('trap')
    })
    .mockReturnValueOnce(new Float64Array(1))
  registerWasmSolver({
    solve_raid_assignments_json: () => '',
    season_trace: trace
  })
  planSeason(args)
  planSeason({ ...args, players: buildPlayers(), staticDamage: true })
  expect(trace).not.toHaveBeenCalled()
  for (let i = 0; i < 3; i++)
    expect(planSeason({ ...args, staticDamage: true })).toEqual(expected)
  expect(trace).toHaveBeenCalledTimes(3)
  expect(trace.mock.calls[0]![0]).not.toContain('synthetic-')
})
