import assert from 'node:assert/strict'
import { memberGapBatch } from '../../../app/lib/roster-development/member-gap-batch.ts'
import {
  bestPercentage,
  scoreCapabilities
} from '../../../app/lib/discord/playbook-capability.ts'

export async function compareCapabilities(batch) {
  assert.equal(typeof batch, 'function', 'Missing playbook_capabilities')
  const teams = Array.from({ length: 9 }, (_, team) =>
    Array.from({ length: 4 }, (_, boss) =>
      Array.from({ length: boss === 0 ? 0 : team + boss }, (_, i) => ({
        hero_name: i % 2 ? 'Alpha' : i % 3 ? 'ALPHA' : 'Beta',
        min_rank_index: team % 2 ? null : 0,
        min_ability_active: boss === 2 ? null : boss,
        min_ability_passive: i % 3 ? 0 : null
      }))
    )
  )
  teams.push([
    [],
    Array.from({ length: 8 }, (_, i) => ({
      hero_name: i === 0 ? 'alpha' : 'absent',
      min_rank_index: null,
      min_ability_active: null,
      min_ability_passive: null
    }))
  ])
  const work = Array.from({ length: 32 }, (_, i) => {
    const roster = new Map([
      [
        'alpha',
        {
          rank: i % 2 ? null : 0,
          activeAbility: i % 4,
          passiveAbility: i % 5 ? 0 : null
        }
      ]
    ])
    if (i % 3)
      roster.set('beta', { rank: 1, activeAbility: null, passiveAbility: 0 })
    return teams.map((sets) => ({ roster, sets }))
  }).flat()
  let native
  const result = await scoreCapabilities(work, async () => (...args) => {
    native = batch(...args)
    return native
  })
  assert.equal(result, native, 'Expected compiled scores without fallback')
  assert.deepEqual(result, Uint8Array.from(work, bestPercentage))
}

export async function compareMemberGaps(batch) {
  assert.equal(typeof batch, 'function')
  const gate = {
    min_rank_index: 1,
    min_rank: 'One',
    min_ability_active: 0,
    min_ability_passive: 4,
    strength_level: 'Strong'
  }
  const names = ['Alpha', 'Beta', 'ALPHA', 'Missing', 'Engine', 'Gamma']
  const rosters = Array.from(
    { length: 30 },
    (_, i) =>
      new Map([
        ['alpha', { rank: i % 2, activeAbility: 0, passiveAbility: 4 }],
        ['beta', { rank: 1, activeAbility: null, passiveAbility: 4 }],
        [
          'engine',
          {
            machine: true,
            rank: null,
            activeAbility: i % 3 ? 4 : null,
            passiveAbility: 4
          }
        ],
        ['gamma', { rank: 1, activeAbility: 0, passiveAbility: 3 }]
      ])
  )
  for (const global of [true, false]) {
    const targets = Array.from({ length: 24 }, (_, i) => {
      const units = names.slice(i % 3)
      return global
        ? { hero_names: units }
        : {
            hero_requirements: units.map((hero_name) => ({
              ...gate,
              hero_name
            }))
          }
    })
    let calls = 0
    const start = performance.now()
    const scores = await memberGapBatch(
      rosters,
      targets,
      [gate],
      async () =>
        (...args) => {
          calls++
          assert.equal(args[0].length, 30 * 5 * 4)
          return batch(...args)
        }
    )
    const elapsed = performance.now() - start
    assert.equal(calls, 1)
    assert.ok(scores)
    for (const [i, row] of scores.entries()) {
      for (const [j, score] of row.entries()) {
        const expected = names.slice(j % 3).map((heroName) => {
          const passes =
            heroName.toLowerCase() === 'alpha'
              ? i % 2 === 1
              : heroName === 'Engine' && global && i % 3 !== 0
          return { heroName, passes }
        })
        const passing = expected.filter((d) => d.passes).length
        assert.deepEqual(
          score.details.map(({ heroName, passes }) => ({ heroName, passes })),
          expected
        )
        assert.equal(
          score.percentage,
          Math.round((passing / expected.length) * 100)
        )
        assert.equal(score.missing, 1)
        assert.equal(score.failing, expected.length - passing - 1)
      }
    }
    console.log(
      'Member gaps (30 × 24, including indexing, packing and decoding)',
      { global, elapsed }
    )
  }
}
