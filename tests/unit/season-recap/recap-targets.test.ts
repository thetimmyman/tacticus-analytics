import { afterEach, expect, it, vi } from 'vitest'
import { registerWasmSolver } from '@tacticus/solver-core/wasmLoader'
import { raidReport, type RaidHit } from '@/app/components/season-recap/raid'
import { recapScores } from '@/app/components/season-recap/recap-scores'

afterEach(() => registerWasmSolver(null))

const hits: RaidHit[] = Array.from({ length: 512 }, (_, i) => {
  const second = i >= 256
  return {
    userId: 'fixture-member',
    displayName: 'Example',
    Name: 'Fixture',
    damageType: 'Battle',
    damageDealt: second ? (i % 2 ? 0 : 300) : i % 2 ? null : 100,
    rarity: 'Mythic',
    set: 0,
    loopIndex: second ? 1 : 0,
    encounterId: 0,
    remainingHp: 1,
    maxHp: 500,
    startedOn: null,
    completedOn: null,
    heroDetails:
      i % 2 ? null : JSON.stringify([{ unitId: second ? 'unitA' : 'unitZ' }])
  }
})

const reply = Float64Array.from([
  // Scores for one member, followed by the target summary and tied rows.
  ...[100, 200, 512, 51200, 300, 256, 51200, 51200, 300, 128, 2, 0, 256],
  ...[100, 100, 256, 12800, 100, 128, 12800, 12800, 100, 128, 1, 0],
  ...[150, 300, 256, 38400, 300, 128, 38400, 38400, 300, 128, 1, 0]
])
const groups = [hits, hits.slice(0, 256), hits.slice(256)]

it('shares one target batch across the season and its laps, resolving tied squads by name', () => {
  const expected = raidReport(hits, ['M1'])
  expect(expected.bosses[0]?.season).toMatchObject({
    damage: 51200,
    best: 300,
    median: 100,
    squad: ['unitA'],
    usage: 25
  })
  expect(expected.bosses[0]?.loops.map((lap) => lap.stats.squad)).toEqual([
    ['unitZ'],
    ['unitA']
  ])
  const run = vi.fn(() => reply)
  registerWasmSolver({
    solve_raid_assignments_json: () => '',
    recap_targets: run
  })
  raidReport(hits.slice(1), ['M1'])
  expect(run).not.toHaveBeenCalled()
  expect(raidReport(hits, ['M1'])).toEqual(expected)
  const squads = Uint32Array.from(hits, (hit) =>
    hit.heroDetails ? (hit.loopIndex ? 2 : 1) : 0
  )
  expect(run).toHaveBeenCalledExactlyOnceWith(
    expect.any(Float64Array),
    Uint32Array.of(...squads, ...squads)
  )
  expect(recapScores(groups)?.get(hits)?.team).toEqual({
    squad: ['unitA'],
    usage: 25
  })
})

it('keeps missing damage and an unrecorded squad distinct from zero', () => {
  const rows = hits.map((hit) => ({
    ...hit,
    damageDealt: null,
    heroDetails: '[{"unitId":"!"}]'
  }))
  const run = vi.fn(() => Float64Array.of(-1, 0, 512, 0, -1, 0, 0, 0, -1, 0, 0))
  registerWasmSolver({
    solve_raid_assignments_json: () => '',
    recap_targets: run
  })
  expect(recapScores([rows])?.get(rows)).toMatchObject({
    best: null,
    damage: 0,
    performance: { median: null, avg: null },
    team: { squad: [], usage: null }
  })
  expect(run).toHaveBeenCalledExactlyOnceWith(
    expect.any(Float64Array),
    new Uint32Array(rows.length)
  )
})

it('avoids a squad column when the season has no lineup data', () => {
  const rows = hits.map((hit) => ({ ...hit, heroDetails: null }))
  const expected = raidReport(rows, ['M1'])
  const targets = vi.fn()
  const scores = vi.fn(() =>
    Float64Array.of(
      ...reply.slice(0, 7),
      ...reply.slice(13, 20),
      ...reply.slice(25, 32)
    )
  )
  registerWasmSolver({
    solve_raid_assignments_json: () => '',
    recap_scores: scores,
    recap_targets: targets
  })
  expect(raidReport(rows, ['M1'])).toEqual(expected)
  expect(targets).not.toHaveBeenCalled()
  expect(scores).toHaveBeenCalledTimes(1)
})

it('rejects a corrupt target or lap atomically and falls back to the full report', () => {
  const expected = raidReport(hits, ['M1'])
  const run = vi.fn(() => reply)
  registerWasmSolver({
    solve_raid_assignments_json: () => '',
    recap_targets: run
  })
  for (const [index, value] of [
    [7, 0], // damage
    [8, NaN], // best
    [9, 129], // not enough recorded squads for two such leaders
    [9, 1], // every recorded squad would have tied
    [10, 1.5],
    [12, 0], // duplicate tie
    [12, 1], // unrecorded squad
    [12, 2], // another row for the first squad
    [reply.length - 1, 256] // outside the final lap
  ] as const) {
    const corrupt = reply.slice()
    corrupt[index] = value
    run.mockReturnValue(corrupt)
    expect(recapScores(groups)).toBeNull()
    expect(raidReport(hits, ['M1'])).toEqual(expected)
  }
  run.mockReturnValueOnce(reply.subarray(0, -1))
  expect(recapScores(groups)).toBeNull()
  run.mockImplementationOnce(() => {
    throw Error('unavailable')
  })
  expect(raidReport(hits, ['M1'])).toEqual(expected)
})

it('scores mixed whole and decimal damage in TypeScript without truncating', () => {
  // Zero is followed by a fraction so integer encoding would change the totals.
  const rows = hits.map((hit, i) => ({
    ...hit,
    damageDealt: i === 1 ? 0.75 : i === 3 ? 400.5 : hit.damageDealt
  }))
  const expected = raidReport(rows, ['M1'])
  expect(expected.bosses[0]?.season).toMatchObject({
    damage: 51601.25,
    best: 400.5
  })
  const run = vi.fn(() => reply)
  registerWasmSolver({
    solve_raid_assignments_json: () => '',
    recap_targets: run
  })
  expect(recapScores([rows])).toBeNull()
  expect(raidReport(rows, ['M1'])).toEqual(expected)
  expect(run).not.toHaveBeenCalled()
})
