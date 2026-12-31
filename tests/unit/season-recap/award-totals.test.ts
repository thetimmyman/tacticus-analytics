import { beforeEach, expect, it, vi } from 'vitest'
import {
  scoreSeason,
  normalizeBattleEntry,
  type RawBattleEntry
} from '@/app/components/votlw/utils/votlwCalculations'
import { awardTotals } from '@/app/lib/season-recap/award-totals'

const { init, probe } = vi.hoisted(() => ({ init: vi.fn(), probe: vi.fn() }))
vi.mock('@/app/lib/boss-assignments/init-node-solver', () => ({
  initNodeSolver: init
}))
vi.mock('@tacticus/solver-core/wasmLoader', () => ({ plannerBatch: probe }))
beforeEach(() => {
  vi.clearAllMocks()
  init.mockResolvedValue(true)
})

const rows = Array.from({ length: 160 }, (_, i) =>
  normalizeBattleEntry({
    displayName: 'Example' + (i % 5),
    damageDealt: [0, 50, 100, 101, 20, 10, 1, 0][i % 8],
    maxHp: 100,
    remainingHp: i % 8 < 4 ? 0 : 3,
    startedOn: new Date(1000 * ((i * 37) % 73)).toISOString(),
    completedOn: '',
    rarity: 'Legendary',
    set: 0,
    encounterId: 0
  } as RawBattleEntry)
)
const score = (batch?: typeof awardTotals) =>
  scoreSeason(rows, rows.slice(0, 3), new Set(['Example3']), undefined, batch)
it('uses one season batch for totals and medals when no override is available', async () => {
  const battles = Array.from({ length: 128 }, (_, i) => ({
    ...rows[0]!,
    displayName: i % 2 ? 'Excluded' : 'Eligible',
    damageDealt: i % 2 ? 80 : 50,
    remainingHp: 1,
    set: '2',
    loopIndex: 1,
    Name: 'Stage',
    encounterIndex: 1
  }))
  const excluded = new Set(['Excluded'])
  const expected = await scoreSeason(battles, [], excluded)
  expect(expected.setWinners[0]).toMatchObject({
    levelString: 'L3',
    gold: 'Eligible',
    goldValue: 50,
    sideBoss1: 'Eligible',
    mostDamageValue: 3200
  })
  const output = new Float64Array(10 + 10 * 15)
  output.set([3200, 64, 0, 0, 0, 5120, 64, 0, 0, 0])
  output[10] = output[25] = -1
  output.set([1, 1, 50, 0, 0, 0, 0, 1, 3200, 1, 50, 0, 0, 1, 50], 40)
  const run = vi.fn(() => output)
  probe.mockImplementation((name) => (name === 'award_standings' ? run : null))
  expect(
    await scoreSeason(battles, [], excluded, undefined, awardTotals)
  ).toEqual(expected)
  expect(run).toHaveBeenCalledTimes(1)
  expect(run).toHaveBeenCalledWith(
    expect.any(Float64Array),
    Float64Array.from(Array(128).fill([2, 1, 1, 1, 0]).flat()),
    Uint8Array.of(1, 0)
  )
  expect((await awardTotals(battles, excluded))?.setWinners).toEqual(
    expected.setWinners
  )
  for (const [index, value] of [
    [11, 1], // A skipped level must be empty.
    [41, 2], // The excluded player cannot win.
    [159, NaN]
  ] as const) {
    const invalid = output.slice()
    invalid[index] = value
    run.mockReturnValue(invalid)
    expect(await awardTotals(battles, excluded)).toBeUndefined()
    expect(
      await scoreSeason(battles, [], excluded, undefined, awardTotals)
    ).toEqual(expected)
  }
})
it('preserves precomputed medals and falls back for ambiguous tie order or dates', async () => {
  const totals = vi.fn(() =>
    Float64Array.from(Array(5).fill([928, 20, 4, 8, 8]).flat())
  )
  const standings = vi.fn()
  probe.mockImplementation((name) =>
    name === 'award_totals' ? totals : standings
  )
  const result = await scoreSeason(
    rows,
    [],
    new Set(),
    { setWinnersOverride: [] },
    awardTotals
  )
  expect(result.setWinners).toEqual([])
  expect(probe).not.toHaveBeenCalledWith('award_standings')
  for (const change of [{ displayName: '1' }, { startedOn: 'invalid' }]) {
    const battles = rows.map((row, i) =>
      i === 1 ? { ...row, ...change } : row
    )
    const expected = await scoreSeason(battles, [], new Set())
    expect(
      await scoreSeason(battles, [], new Set(), undefined, awardTotals)
    ).toEqual(expected)
  }
  expect(totals).toHaveBeenCalledTimes(3)
  expect(standings).not.toHaveBeenCalled()
})
it('matches scalar standings with one batch across mixed finishing hits', async () => {
  // Each player receives four of each of the eight hit types.
  const batch = vi.fn(() =>
    Float64Array.from(Array(5).fill([928, 20, 4, 8, 8]).flat())
  )
  probe.mockImplementation((name) => (name === 'award_totals' ? batch : null))
  const expected = await score()
  expect(expected.playerPoints.length).toBeGreaterThan(0)
  expect(await score(awardTotals)).toEqual(expected)
  expect(batch).toHaveBeenCalledTimes(1)
  expect(probe).toHaveBeenCalledWith('award_totals')
  expect(batch).toHaveBeenCalledWith(
    Float64Array.from(
      rows.flatMap((r, i) => [i % 5, r.damageDealt, r.remainingHp ? 0 : 100])
    ),
    5
  )
  expect(await awardTotals(rows)).toBeDefined()
})
it('skips small seasons and falls back on absent or stale bindings', async () => {
  expect(await awardTotals(rows.slice(0, 127))).toBeUndefined()
  expect(init).not.toHaveBeenCalled()
  init.mockResolvedValueOnce(false)
  const expected = await score()
  expect(await score(awardTotals)).toEqual(expected)
  expect(probe).not.toHaveBeenCalled()
  probe.mockReturnValue(null)
  expect(await score(awardTotals)).toEqual(expected)
})
it('discards the entire reply on a trap, bad length or invalid final group', async () => {
  const expected = await score()
  for (const batch of [
    () => {
      throw Error('trap')
    },
    () => new Float64Array(1),
    ...[-1, NaN, 33, 1.5].map(
      (n) => () =>
        Float64Array.from([
          ...Array(4).fill([10, 1, 0, 0, 31]).flat(),
          10,
          1,
          0,
          0,
          n
        ])
    )
  ]) {
    probe.mockImplementation((name) => (name === 'award_totals' ? batch : null))
    expect(await score(awardTotals)).toEqual(expected)
  }
})
