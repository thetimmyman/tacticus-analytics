import assert from 'node:assert/strict'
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
