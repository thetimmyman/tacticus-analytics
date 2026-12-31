import { afterEach, expect, it, vi } from 'vitest'
import { registerWasmSolver } from '@tacticus/solver-core/wasmLoader'
import { batchScenarios } from '@/app/lib/boss-assignments/season-planner/roster-strategy/batch'
import { planSeason } from '@/app/lib/boss-assignments/season-planner/planner-engine'
import { summarizePlannerResult } from '@/app/lib/boss-assignments/season-planner/roster-strategy-core'
import {
  buildInitialRaidState,
  buildStageTemplates,
  FIXTURE_PROGRESSION,
  FIXTURE_STAMINA,
  MS0
} from '@/app/lib/boss-assignments/season-planner/planner-fixtures'

afterEach(() => registerWasmSolver(null))

function fixture() {
  const member = (playerId: string) => ({ playerId, displayName: 'Same' })
  const a = member('alpha'),
    b = member('beta'),
    c = member('gamma')
  const baseline = [b, a],
    swap = [b, c],
    trial = [a, c]
  const initialRaidState = buildInitialRaidState(false)
  initialRaidState.encounters[0].remainingHp = 30
  const damage = new Map([
    ['alpha', 12],
    ['beta', 16]
  ])
  const season = {
    initialRaidState,
    stageTemplates: buildStageTemplates(false),
    progressionConfig: FIXTURE_PROGRESSION,
    options: {
      snapshotAt: MS0,
      seasonEndAt: MS0 + 1000,
      stamina: FIXTURE_STAMINA,
      seasonMaxTokens: 28,
      optionalSpendMinHpMultiplier: 1.25
    },
    estimateDamage: vi.fn(
      ({ playerId }: { playerId: string }) => damage.get(playerId) ?? 0
    )
  }
  // Exactly 256 in-window sessions. Gamma is present but never spends.
  const times = new Map([
    ['alpha', [MS0 + 40, MS0 + 10.75, MS0 + 10]],
    ['beta', [MS0 + 10]],
    [
      'gamma',
      [MS0 - 1, MS0 + 1000, ...Array.from({ length: 252 }, () => MS0 + 5)]
    ]
  ])
  let next: number | null = null
  const preparedFor = (id: string) => ({
    tokenState: { available: id === 'gamma' ? 0 : 1, nextRegenAt: next },
    seasonSpent: 27,
    capacity: 1,
    sessionsAt: times.get(id)!
  })
  const run = () =>
    batchScenarios(
      [{ season, preparedFor }],
      'group',
      [baseline, swap],
      [trial]
    )
  const reference = (members: typeof baseline) =>
    summarizePlannerResult({
      guildCode: 'group',
      memberCount: members.length,
      tokensRemainingSpendable: members.length,
      result: planSeason({
        ...season,
        players: members.map((m) => ({ ...m, ...preparedFor(m.playerId) }))
      })
    })
  return {
    run,
    reference,
    baseline,
    swap,
    trial,
    season,
    times,
    damage,
    setClock: (value: number | null) => {
      next = value
    }
  }
}

function results() {
  return Float64Array.from([
    ...[1, 1, 0, 0, 0, 0, 12, 12, 0],
    ...[1, 0, 0, 0, 0, 0, 16, 16, 0],
    ...[1, 0, 0, 0, 0, 0, 12, 12, 0],
    ...[1, 12, 12, 0, 0, 0, 0, 0, 0],
    ...[0, 0, 0, 1, 16, 16, 0, 0, 0]
  ])
}

it('keeps stable first appearances, shared targets and separate banks for overlapping rosters', () => {
  const { run, reference, baseline, swap, trial, season, times, damage } =
    fixture()
  const solve = vi.fn((_input: string, _full: number) => results())
  registerWasmSolver({
    solve_raid_assignments_json: String,
    roster_scenarios: solve
  })
  const result = run()
  expect(solve).toHaveBeenCalledTimes(1)
  expect(season.estimateDamage).toHaveBeenCalledTimes(9)
  const [input, full] = solve.mock.calls[0]!
  expect(full).toBe(2)
  expect(input).not.toMatch(/alpha|beta|gamma|Same|L1_main/)
  const [packed] = JSON.parse(input)
  expect(packed.groups).toEqual([
    [1, 0],
    [1, 2],
    [0, 2]
  ])
  expect(packed.players[0].sessions).toEqual([MS0 + 40, MS0 + 10, MS0 + 10])
  expect(packed.players[2].sessions).toHaveLength(252)
  expect(result?.full.map((p) => p.summaries)).toEqual([
    [reference(baseline)],
    [reference(swap)]
  ])
  expect(result?.alternatives).toEqual([[reference(trial)]])
  expect(Object.keys(result!.full[0]!.summaries[0]!)).toEqual(
    Object.keys(reference(baseline))
  )
  expect(
    result?.full.map((p) =>
      p.contributions.map((c) => [c.playerId, c.tokensSpent, c.appliedDamage])
    )
  ).toEqual([
    [
      ['alpha', 1, 12],
      ['beta', 0, 0]
    ],
    [
      ['gamma', 0, 0],
      ['beta', 1, 16]
    ]
  ])

  season.initialRaidState.encounters[0].remainingHp = 18
  season.initialRaidState.encounters[0].bossName = 'snapshot'
  damage.set('alpha', 9)
  times.get('beta')![0] = MS0 + 4
  solve.mockReturnValueOnce(new Float64Array())
  expect(run()).toBeNull()
  const [changed] = JSON.parse(solve.mock.calls[1]![0])
  expect(changed.hp[0][0]).toBe(18)
  expect(changed.players[0].damage[0][0]).toBe(9)
  expect(changed.players[1].sessions).toEqual([MS0 + 4])
})

it('declines small or ambiguous work before dispatch and discards any corrupt scenario', () => {
  const { run, times, baseline, setClock } = fixture()
  expect(run()).toBeNull()
  const solve = vi.fn(results)
  registerWasmSolver({
    solve_raid_assignments_json: String,
    roster_scenarios: solve
  })
  times.get('gamma')!.pop()
  expect(run()).toBeNull()
  times.get('gamma')!.push(MS0)
  baseline.push(baseline[0]!)
  expect(run()).toBeNull()
  baseline.pop()
  times.set('é', [])
  times.set('e\u0301', [])
  baseline.push(
    { playerId: 'é', displayName: 'First' },
    { playerId: 'e\u0301', displayName: 'Second' }
  )
  expect(run()).toBeNull()
  baseline.splice(2)
  setClock(NaN)
  expect(run()).toBeNull()
  setClock(null)
  expect(solve).not.toHaveBeenCalled()
  solve.mockImplementationOnce(() => {
    throw new Error('unsupported')
  })
  expect(run()).toBeNull()
  for (const [slot, value] of [
    [18, 0.5],
    [23, 42],
    [27, NaN],
    [33, 1],
    [39, 0]
  ] as const) {
    const invalid = results()
    invalid[slot] = value
    solve.mockReturnValueOnce(invalid)
    expect(run()).toBeNull()
  }
  expect(run()).not.toBeNull()
})
