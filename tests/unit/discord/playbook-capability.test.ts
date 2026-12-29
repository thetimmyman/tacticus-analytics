import { expect, it, vi } from 'vitest'
import { scoreRosterAgainstPlaybook } from '@/app/lib/services/strength-precedence'
import { scoreCapabilities } from '@/app/lib/discord/playbook-capability'

const requirement = (hero_name: string) => ({
  hero_name,
  min_rank: null,
  min_rank_index: null,
  min_ability_active: null,
  min_ability_passive: null,
  min_ability_mythic: null,
  min_rarity: null,
  min_stars: null
})
const hero = { rank: null, activeAbility: 0, passiveAbility: 3 }
const sets = [
  [],
  [requirement('Absent')],
  [
    requirement('A'),
    { ...requirement('a'), min_rank_index: 0 },
    { ...requirement('a'), min_ability_active: 0 }
  ]
]
const roster = new Map([['a', hero]])
const pair = { roster, sets }

it('matches detailed scoring without initializing a small batch', async () => {
  const load = vi.fn()
  const pairs = [pair, ...sets.map((set) => ({ roster, sets: [set] }))]
  expect(Array.from(await scoreCapabilities(pairs, load))).toEqual(
    pairs.map((p) =>
      Math.max(
        ...p.sets.map((s) => scoreRosterAgainstPlaybook(roster, s).percentage)
      )
    )
  )
  expect(load).not.toHaveBeenCalled()
})

it('packs repeated requirements once and rejects a whole malformed batch', async () => {
  const pairs = Array.from({ length: 300 }, () => ({
    ...pair,
    roster: new Map(roster)
  }))
  const batch = vi.fn((heroes: Float64Array, requirements: Float64Array) => {
    expect(heroes.length).toBe(300 * 2 * 4)
    expect(requirements.length).toBe(4 * 4)
    return new Uint8Array(300).fill(101)
  })
  const result = await scoreCapabilities(pairs, async () => batch)
  expect(batch).toHaveReturned()
  expect(result).toEqual(new Uint8Array(300).fill(67))
})

it('rounds half up and falls back on short or trapped batches', async () => {
  const fractional = {
    roster,
    sets: [
      [
        requirement('A'),
        ...Array.from({ length: 7 }, () => requirement('absent'))
      ]
    ]
  }
  const pairs = Array.from({ length: 128 }, () => fractional)
  for (const batch of [
    () => Uint8Array.of(100),
    () => {
      throw new Error('trap')
    }
  ]) {
    expect(await scoreCapabilities(pairs, async () => batch)).toEqual(
      new Uint8Array(128).fill(13)
    )
  }
})
