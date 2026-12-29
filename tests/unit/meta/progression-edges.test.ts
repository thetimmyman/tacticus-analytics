import { describe, expect, it, vi } from 'vitest'
import { buildMetaTeamEdges } from '@/app/lib/meta/dag-progression/team-analysis'

const team = (team_hash: string, damageP90: number, composition: string) => ({
  team_hash,
  damageP90,
  composition,
  metaTeam: 'Group'
})
const teams = [
  team('weak', 5, 'Alpha, B, X, x! + M'),
  team('z', 10, 'B, X, C + M'),
  team('a', 10, 'A-lpha, B, D, d! + M'),
  team('same', 12, 'M, Alpha, X, B'),
  team('empty', 4, '!!!'),
  team('short', 3, 'B, D')
]
const expected = [
  {
    from_team_hash: 'a',
    to_team_hash: 'same',
    swapped_out: 'd!',
    swapped_in: 'X',
    from_damage_p90: 10,
    to_damage_p90: 12,
    damage_gain: 2
  },
  {
    from_team_hash: 'z',
    to_team_hash: 'same',
    swapped_out: 'C',
    swapped_in: 'Alpha',
    from_damage_p90: 10,
    to_damage_p90: 12,
    damage_gain: 2
  },
  {
    from_team_hash: 'weak',
    to_team_hash: 'a',
    swapped_out: 'x!',
    swapped_in: 'd!',
    from_damage_p90: 5,
    to_damage_p90: 10,
    damage_gain: 5
  }
]

describe('meta progression edges', () => {
  it('packs one sorted group and preserves spelling and edge order', () => {
    const batch = vi.fn(() => Uint32Array.of(0, 1, 1, 2, 0, 0))
    expect(buildMetaTeamEdges(teams, batch)).toEqual(expected)
    expect(batch).toHaveBeenCalledWith(
      Uint32Array.of(0, 4, 8, 12, 16, 16, 18),
      Uint32Array.of(1, 2, 3, 4, 2, 4, 5, 1, 4, 3, 6, 1, 2, 4, 3, 1, 4, 5),
      Float64Array.of(12, 10, 10, 5, 4, 3)
    )
  })
})

it('uses the same maps for missing, trapped and malformed solvers', () => {
  expect(buildMetaTeamEdges(teams)).toEqual(expected)
  for (const result of [
    new Uint32Array(),
    Uint32Array.of(0, 1, 2, 2, 0, 0),
    Uint32Array.of(0, 1, 1, 1, 0, 0),
    Uint32Array.of(0, 1, 1, 99, 0, 0)
  ]) {
    expect(buildMetaTeamEdges(teams, () => result)).toEqual(expected)
  }
  expect(
    buildMetaTeamEdges(teams, () => {
      throw new Error('trap')
    })
  ).toEqual(expected)
})

it('keeps unsupported sizes and damage on the reference path', () => {
  const batch = vi.fn(() => new Uint32Array())
  for (const group of [
    [team('a', 10, 'A,B,C,D,E,F,G'), team('b', 1, 'A,B,C,D,E,F,H')],
    [team('a', Infinity, 'A'), team('b', 1, 'B')]
  ]) {
    expect(buildMetaTeamEdges(group, batch)).toMatchObject([
      { from_team_hash: 'b', to_team_hash: 'a' }
    ])
  }
  expect(batch).not.toHaveBeenCalled()
})
