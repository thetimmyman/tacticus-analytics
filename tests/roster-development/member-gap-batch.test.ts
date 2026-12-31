import { expect, it, vi } from 'vitest'
import { memberGapBatch } from '@/app/lib/roster-development/member-gap-batch'
import { scoreRosterAgainstThresholds } from '@/app/lib/roster-development/member-roster'
import { scoreRosterAgainstPlaybook } from '@/app/lib/services/strength-precedence'

const threshold = {
  rarity: 'Legendary',
  strength_level: 'Strong',
  min_rank: 'One',
  min_rank_index: 1,
  min_ability_active: 0,
  min_ability_passive: 3
}
const names = ['Alpha', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'ALPHA']
const requirements = names.map((hero_name) => ({
  ...threshold,
  hero_name,
  min_ability_mythic: null,
  min_stars: null,
  min_rarity: null
}))
const rosters = Array.from(
  { length: 30 },
  () =>
    new Map(
      names.slice(0, 9).flatMap((name, i) =>
        i === 1
          ? []
          : [
              [
                name.toLowerCase(),
                {
                  machine: i >= 8,
                  rank: i === 2 || i === 8 ? null : i === 3 ? 0 : 1,
                  activeAbility:
                    i === 4 ? null : i === 5 ? -1 : i === 8 ? 2 : 0,
                  passiveAbility: i === 6 ? null : i === 7 ? 2 : 3
                }
              ] as const
            ]
      )
    )
)

it.each([true, false])(
  'preserves ordered details and totals (global %s)',
  async (global) => {
    const thresholds = [
      { ...threshold, strength_level: 'Suitable', min_rank_index: 0 },
      threshold
    ]
    const targets = Array.from({ length: 2 }, () =>
      global ? { hero_names: names } : { hero_requirements: requirements }
    )
    const run = vi.fn(() =>
      Uint32Array.from(
        Array(60)
          .fill([2, 1, 20, 0, 1, 2, 3, 4, 5, 6, 7, global ? 9 : 2, 0])
          .flat()
      )
    )
    const result = await memberGapBatch(
      rosters,
      targets,
      thresholds,
      async () => run
    )
    expect(run).toHaveBeenCalledTimes(1)
    expect(result).toEqual(
      rosters.map((r) =>
        targets.map(() =>
          global
            ? scoreRosterAgainstThresholds(r, names, thresholds)
            : scoreRosterAgainstPlaybook(r, requirements)
        )
      )
    )
  }
)

it('skips small work and discards unavailable, trapped or malformed batches', async () => {
  const targets = [
    { hero_requirements: requirements },
    { hero_requirements: requirements }
  ]
  const load = vi.fn(async () => null)
  expect(
    await memberGapBatch(rosters.slice(0, 1), targets, [], load)
  ).toBeUndefined()
  expect(load).not.toHaveBeenCalled()
  expect(await memberGapBatch(rosters, targets, [], load)).toBeUndefined()
  for (const run of [
    () => {
      throw Error()
    },
    () => new Uint32Array(0),
    () => new Uint32Array(780).fill(99)
  ]) {
    expect(
      await memberGapBatch(rosters, targets, [], async () => run)
    ).toBeUndefined()
  }
})
