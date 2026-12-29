import { expect, it, vi } from 'vitest'
import { rosterGaps } from '@/app/lib/meta/roster-gaps'
import { normalizeIdentifier } from '@/app/lib/utils/normalize'

it('keeps raw names, duplicate slots, machines, prefix aliases and first-seen ties', () => {
  const teams = new Map([
    [
      'B',
      [{ team_composition: 'Zulu, Black Pilot, Zulu + Gun', damage_p90: 2 }]
    ],
    [
      'A',
      [
        {
          team_composition: 'Pilot, Shadowkeeper Scout, zulu + Gun',
          damage_p90: 3
        }
      ]
    ]
  ])
  const run = vi.fn()
  expect(
    rosterGaps(
      ['B', 'A'],
      teams,
      new Set(['Tzeentchian Pilot', 'Scout']),
      normalizeIdentifier,
      run
    )
  ).toEqual([
    {
      hero_name: 'Zulu',
      appears_in_meta_teams: 2,
      damage_boost_potential: 2,
      boss_types: ['B']
    },
    {
      hero_name: 'Gun',
      appears_in_meta_teams: 2,
      damage_boost_potential: 3,
      boss_types: ['B', 'A']
    },
    {
      hero_name: 'zulu',
      appears_in_meta_teams: 1,
      damage_boost_potential: 3,
      boss_types: ['A']
    }
  ])
  expect(run).not.toHaveBeenCalled()
})

it('uses one batch and falls back for invalid or unavailable results', () => {
  const bosses = Array.from({ length: 8 }, (_, i) => String(i))
  const teams = new Map(
    bosses.map((boss) => [
      boss,
      Array(8).fill({ team_composition: 'Pilot + Gun', damage_p90: 5 })
    ])
  )
  const calculate = (run: () => Float64Array) =>
    rosterGaps(
      bosses,
      teams,
      new Set(['Black Pilot']),
      normalizeIdentifier,
      run
    )
  const expected = [
    {
      hero_name: 'Gun',
      appears_in_meta_teams: 64,
      damage_boost_potential: 5,
      boss_types: bosses
    }
  ]
  const run = vi.fn(() => Float64Array.of(0, 64, 320, 255))
  expect(calculate(run)).toEqual(expected)
  expect(run).toHaveBeenCalledTimes(1)
  expect(calculate(() => Float64Array.of(99, 64, 320, 255))).toEqual(expected)
  expect(
    calculate(() => {
      throw new Error('offline')
    })
  ).toEqual(expected)
})
