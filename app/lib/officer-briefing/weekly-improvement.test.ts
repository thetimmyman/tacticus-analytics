import { expect, it, vi } from 'vitest'
import { weeklyImprovement } from './weekly-improvement'

it('counts members once across bosses and replays invalid batch replies', () => {
  const cutoff = Date.parse('2025-01-08T00:00:00Z')
  const group = (displayName: string, set: number, recent: number) =>
    [100, 100, recent, recent].map((damageDealt, i) => ({
      displayName,
      Name: 'Boss',
      set,
      rarity: null,
      damageDealt,
      startedOn: new Date(cutoff - Number(i < 2)).toISOString()
    }))
  const rows = [
    ...group('A', 1, 106),
    ...group('A', 2, 107),
    ...group('B', 1, 105),
    ...group('C', 1, 120).slice(1),
    ...group('C', 2, 120).slice(0, 2)
  ]
  const attacks = [
    ...rows,
    { ...rows[0]!, startedOn: 'bad' },
    { ...rows[0]!, damageDealt: null }
  ]
  expect(weeklyImprovement(attacks, cutoff)).toBe(1)
  const batch = vi.fn(() => Uint8Array.of(1, 1, 0, 0, 0))
  expect(weeklyImprovement(attacks, cutoff, batch)).toBe(1)
  expect(batch).toHaveBeenCalledExactlyOnceWith(
    expect.any(Float64Array),
    5,
    cutoff
  )
  for (const broken of [
    () => Uint8Array.of(0),
    () => Uint8Array.of(0, 0, 2, 0, 0),
    () => {
      throw new Error('trap')
    }
  ])
    expect(weeklyImprovement(attacks, cutoff, broken)).toBe(1)
})
