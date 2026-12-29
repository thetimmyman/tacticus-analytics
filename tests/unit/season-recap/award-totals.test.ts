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
it('matches scalar standings with one batch across mixed finishing hits', async () => {
  // Each player receives four of each of the eight hit types.
  const batch = vi.fn(() =>
    Float64Array.from(Array(5).fill([928, 20, 4, 8, 8]).flat())
  )
  probe.mockReturnValue(batch)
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
    probe.mockReturnValue(batch)
    expect(await score(awardTotals)).toEqual(expected)
  }
})
