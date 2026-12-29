import { expect, it, vi } from 'vitest'
import { groupCandidates } from '@/app/lib/meta/optimizer-groups'

it('packs exact and shared type matches once and restores ranked row references', () => {
  const keys = Array.from({ length: 50 }, (_, i) => 'unit' + i)
  const types = { unit0: 'shared', unit2: 'shared' }
  const rows = Array.from({ length: 1000 }, () => ({
    boss_unit_id: null as string | null,
    boss_type: 'other'
  }))
  rows[0] = { boss_unit_id: 'unit1', boss_type: 'shared' }
  rows[2] = { boss_unit_id: 'unit2', boss_type: 'shared' }
  const expected = groupCandidates(rows, keys, types, 250)
  expect(expected).toEqual({
    unit0: [rows[0], rows[2]],
    unit1: [rows[0]],
    unit2: [rows[0], rows[2]]
  })
  const run = vi.fn(() => Uint32Array.of(1000, 0, 1, 2, 100, 102))
  const actual = groupCandidates(rows, keys, types, 250, run)
  expect(run).toHaveBeenCalledOnce()
  expect(actual).toEqual(expected)
  expect(actual.unit2![1]).toBe(rows[2])
  expect(
    groupCandidates(rows, keys, types, 250, () => Uint32Array.of(1000, 2, 1))
  ).toEqual(expected)
  expect(
    groupCandidates(rows, keys, types, 250, () => {
      throw Error()
    })
  ).toEqual(expected)
  groupCandidates(rows.slice(0, 3), keys, types, 250, run)
  expect(run).toHaveBeenCalledOnce()
})

it('skips missing rows and preserves the last valid row at the batch threshold', () => {
  const keys = Array.from({ length: 8 }, (_, i) => 'unit' + i)
  const team = { boss_unit_id: 'unit7', boss_type: 'other' }
  const rows = new Array<typeof team>(4000)
  rows[3999] = team
  expect(
    groupCandidates(rows, keys, {}, 1, () => Uint32Array.of(4000, 0))
  ).toEqual({ unit7: [team] })
})

it('accepts the last packed index and rejects one past the end', () => {
  const keys = Array.from({ length: 8 }, (_, i) => 'unit' + i)
  const rows = Array.from({ length: 4000 }, () => ({
    boss_unit_id: 'unit7',
    boss_type: 'other'
  }))
  const group = (index: number) =>
    groupCandidates(rows, keys, {}, 1, () => Uint32Array.of(4000, index))
  expect(group(31999).unit7?.[0]).toBe(rows[3999])
  expect(group(32000).unit7?.[0]).toBe(rows[0])
})
