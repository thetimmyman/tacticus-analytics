import assert from 'node:assert/strict'
import { packBattle } from '../../../app/lib/war/battle-signals.ts'

// Independent hand-scored attacks feed the existing aggregation as a control.
export function compareBattleRanking(batch, aggregate) {
  assert.equal(typeof batch, 'function')
  const alive = { remainingHPBefore: 1 }
  const npc = { unitId: 'templNpc1InitiateA' }
  const buff = { abilityId: 'EnvDefenderHealthBuff1' }
  const cases = [
    [
      { defender_units_json: Array(5).fill(alive), buffs: [buff, null, buff] },
      0,
      3
    ],
    [{ defender_units_json: [alive, {}] }, 5, 0],
    [{ defender_units_json: [npc] }, 3, 1.25],
    [{ defender_units_json: [npc], defender_player_id: '' }, 5, 0],
    [{ defender_units_json: [npc], attempt_result: 'loss' }, 2, 1],
    [{ attempt_result: null }, 4, 0],
    [{ defender_units_json: [{ remainingHPBefore: 0 }] }, 6, 0],
    [{ defender_units_json: [alive], attacker_units_lost: 2 }, 1, 1.4],
    [{ defender_units_json: [alive], attacker_units_json: [{}, {}] }, 1, 1.5],
    [
      {
        defender_units_json: [alive],
        raw_loki_data: {
          log: {
            buffs: [buff],
            attacker: { units: [{}, { remainingHPAfter: 0 }] }
          }
        }
      },
      1,
      1.7
    ]
  ]
  for (const size of [256, 4096, 15000]) {
    const rows = Array.from({ length: size }, (_, i) => ({
      war_id: 'war-' + Math.floor(i / 300),
      player_id: 'member-' + (i % 31),
      attempt_result: 'win',
      score_earned: i % 11 ? i % 200 : 6000,
      ...cases[i % cases.length][0]
    }))
    const control = new Uint32Array(size * 3)
    const scores = new Float64Array(size * 2)
    for (const [i, row] of rows.entries()) {
      const [, kind, multiplier] = cases[i % cases.length]
      control.set([Math.floor(i / 300), i % 31, kind], i * 3)
      scores.set([row.score_earned, multiplier], i * 2)
    }
    const expected = aggregate(control, scores, Math.ceil(size / 300), 31)
    assert.equal(expected.length, 31 * 9)
    const start = performance.now()
    const wars = new Map()
    const players = new Map()
    const indices = new Uint32Array(size * 6)
    const values = new Float64Array(size * 2)
    const signals = new Uint8Array(size * 16)
    let end = 0
    for (const [i, row] of rows.entries()) {
      if (!wars.has(row.war_id)) wars.set(row.war_id, wars.size)
      if (!players.has(row.player_id)) players.set(row.player_id, players.size)
      indices[i * 6] = wars.get(row.war_id)
      indices[i * 6 + 1] = players.get(row.player_id)
      values[i * 2] = row.score_earned
      values[i * 2 + 1] = row.attacker_units_lost ?? 0
      end = packBattle(row, undefined, indices, i * 6, signals, end)
    }
    const actual = batch(
      indices,
      values,
      signals.subarray(0, end),
      wars.size,
      players.size
    )
    const elapsed = performance.now() - start
    assert.deepEqual(actual, expected)
    console.log('War ranking including indices and packing', {
      size,
      elapsedMs: elapsed
    })
  }
}
