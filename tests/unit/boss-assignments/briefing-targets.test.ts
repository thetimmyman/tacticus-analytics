import { expect, it, vi } from 'vitest'
import { briefingTargets } from '@/app/lib/officer-briefing/briefing-targets'

it('joins weights by display name and extremes by raw key, preserving first ties', async () => {
  const data = {
    first: Object.fromEntries(
      Array.from({ length: 512 }, (_, i) => [
        'Synthetic_' + i + '_M1',
        {
          displayName: ' second ',
          tier: 'per_boss' as const,
          actualDamage: 0,
          expectedTokens: 2,
          tokensSpent: 2,
          encounterId: 1,
          score: i === 0 ? null : i === 1 ? 0 : 1,
          expectedDamage: i === 1 ? null : 10
        }
      ])
    ),
    empty: {}
  }
  const members = ['first', 'second', 'absent'].map((displayName) => ({
    displayName
  }))
  const batch = vi.fn((_lengths: Uint32Array, _rows: Float64Array) =>
    Float64Array.of(1020, 1, 1, 2, 0, 0, -1, -1)
  )
  const load = vi.fn(async () => batch)
  await briefingTargets(members, { second: {} }, load)
  expect(load).not.toHaveBeenCalled()
  const result = await briefingTargets(members, data, load)
  expect(batch).toHaveBeenCalledTimes(1)
  const [lengths, rows] = batch.mock.calls[0]!
  expect([...lengths]).toEqual([512, 0])
  expect([...rows.slice(0, 6)]).toEqual([0, NaN, 0, 0, 2, 1])
  expect(result.get('first')?.worst?.bossName).toBe('Synthetic_1')
  expect(result.get('first')?.best?.bossName).toBe('Synthetic_2')
  expect(result.get('second')?.targetScore).toBe(1)
  expect(result.get('second')?.best).toBeNull()
  expect(result.get('first')?.targetScore).toBeNull()
  expect(result).toEqual(await briefingTargets(members, data, async () => null))
  for (const invalid of [
    () => Float64Array.of(1),
    () => Float64Array.of(1020, 1, 1, 512, 0, 0, -1, -1),
    () => {
      throw Error()
    }
  ]) {
    expect(await briefingTargets(members, data, async () => invalid)).toEqual(
      result
    )
  }
})
