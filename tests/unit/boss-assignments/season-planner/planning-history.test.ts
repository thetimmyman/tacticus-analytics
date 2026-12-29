import { expect, it, vi } from 'vitest'
import { planningHistory } from '@/app/lib/boss-assignments/season-planner/planning-history'

it('keeps pre-start spend separate from replay and falls back on invalid batches', () => {
  const hit = {
    userId: 'sample',
    displayName: 'Sample',
    Season: '2',
    startedOn: new Date(999).toISOString(),
    damageType: 'Battle',
    damageDealt: 5,
    Name: null,
    rarity: null,
    set: null,
    encounterId: 0
  }
  const rows = Array.from({ length: 512 }, () => hit)
  const run = vi.fn(() => new Float64Array(1))
  const result = planningHistory(
    rows,
    ['sample'],
    '2',
    1000,
    1000,
    new Date(2000),
    run
  )
  expect(run).toHaveBeenCalledOnce()
  expect(result.usedByPlayer.get('sample')).toBe(512)
  expect(result.recentByPlayer.size).toBe(0)
  expect(result.tokenStateFor('sample').available).toBe(2)
  expect(result.damageRecords).toHaveLength(512)
  expect(result.availabilityEventsByPlayer.size).toBe(0)
  run.mockClear()
  planningHistory([hit], ['sample'], '2', 1000, 1000, new Date(2000), run)
  expect(run).not.toHaveBeenCalled()
})
