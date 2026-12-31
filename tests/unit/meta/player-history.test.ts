import { expect, it, vi } from 'vitest'
import { summarizeHistory } from '@/app/lib/player-stats/history-batch'

it('keeps first boss ties, zero floors and numeric season order', () => {
  const rows = [
    { Season: '9', Name: null, damageDealt: -2 },
    { Season: '10', Name: 'B', damageDealt: 1.5 },
    { Season: '10', Name: 'A', damageDealt: 3 },
    { Season: '10', Name: 'B', damageDealt: 1.5 }
  ]
  const run = vi.fn()
  const result = summarizeHistory(rows, 2, run)
  expect(run).not.toHaveBeenCalled()
  expect(result.seasonSummaries.map((s) => s.best_boss)).toEqual(['B', null])
  expect(result.bossBreakdown.map((b) => [b.boss_type, b.best_damage])).toEqual(
    [
      ['B', 2],
      ['A', 3],
      ['Unknown', 0]
    ]
  )
})

it('packs only selected seasons and restores names from request-local indices', () => {
  const old = { Season: '9', Name: 'Old', damageDealt: 1 }
  const rows = [
    ...Array(512).fill(old),
    { Season: '10', Name: 'New', damageDealt: 2.5 }
  ]
  const run = vi.fn(() => Float64Array.of(1, 1, 2.5, 0, 2.5, 0, 1, 2.5, 2.5))
  expect(summarizeHistory(rows, 1, run)).toEqual(
    summarizeHistory(rows, 1, null)
  )
  expect(run).toHaveBeenCalledExactlyOnceWith(Float64Array.of(0, 0, 2.5), 1, 1)
})

it('falls back on a missing, failed or truncated batch', () => {
  const rows = Array(1024).fill({ Season: '5', Name: 'A', damageDealt: 2 })
  const reference = summarizeHistory(rows, 1, null)
  const truncated = vi.fn(() => Float64Array.of(1))
  expect(summarizeHistory(rows, 1, truncated)).toEqual(reference)
  expect(truncated).toHaveBeenCalledTimes(1)
  expect(
    summarizeHistory(rows, 1, () => {
      throw new Error('unavailable')
    })
  ).toEqual(reference)
})
