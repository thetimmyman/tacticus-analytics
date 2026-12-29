import assert from 'node:assert/strict'
import {
  batchTeam,
  readTeamAnalysis,
  summarizeTeam
} from '../../../app/lib/war/read-team-analysis.ts'

const keys = ['alpha', 'beta', 'gamma', 'delta', 'epsilon']

function history(size, frequency) {
  return Array.from({ length: size }, (_, i) => {
    const attackers = keys.map((_, j) => {
      const id = keys[(i + j) % 5]
      return j % 3 === 0
        ? { heroKey: id, unitId: 'other' }
        : j % 3 === 1
          ? { heroKey: null, unitId: id, id: 'other' }
          : { id }
    })
    if (i % frequency)
      attackers[2] = { heroKey: 'other', unitId: attackers[2].id }
    const defense = [
      { id: 'guard-' + (i % 19) },
      {
        unitId: 'shield',
        remainingHPAfter: [0, ' 1 ', 'NaN', -1, '0x2', null][i % 6]
      },
      { heroKey: 'scout' },
      { id: 'archer' },
      { id: 'mage' }
    ]
    if (i % 2) defense.reverse()
    if (i % 11 === 0) defense[0] = { heroKey: 'bad,key' }
    if (i % 13 === 0) defense.push(...defense, ...defense)
    return {
      id: 'battle-' + i,
      attacker_units_json: attackers,
      defender_units_json: i % 17 ? defense : null,
      attempt_result: ['win', 'win', 'loss', null, 'unknown'][i % 5],
      attempt_debuff: [10, 2, 0, null, -1][i % 5],
      zone_type: [null, 'null', 'west', 'east'][i % 4],
      score_earned: i % 3 ? i % 91 : null
    }
  })
}

export function compareWarTeams(batch) {
  assert.equal(typeof batch, 'function', 'Missing war_team')
  const rows = history(4096, 3)
  const one = rows[0]
  const invalid = [
    null,
    [],
    keys.slice(1).map((id) => ({ id })),
    [...keys, 'extra'].map((id) => ({ id })),
    ['alpha', ...keys.slice(0, 4)].map((id) => ({ id })),
    [{ heroKey: 0, id: 'alpha' }, ...keys.slice(1).map((id) => ({ id }))]
  ].map((attacker_units_json) => ({
    ...one,
    attacker_units_json,
    score_earned: 999
  }))
  for (const input of [
    [],
    invalid,
    [{ ...one, score_earned: null }],
    [one],
    [...invalid, ...rows, ...rows],
    history(1024, 1)
  ]) {
    assert.deepEqual(batchTeam(keys, input, batch), summarizeTeam(keys, input))
  }
}

// Exercise the application reader with overlapping lookups and two war slices.
export async function compareWarReader() {
  const wars = Array.from({ length: 61 }, (_, i) => ({
    war_id: String(i),
    war_season: 1
  }))
  const rows = history(768, 3)
  const slices = []
  const db = {
    from(table) {
      let data = wars
      return {
        select() {
          return this
        },
        eq(field, value) {
          assert.equal(value, field === 'guild_code' ? 'example' : true)
          return this
        },
        order() {
          return this
        },
        in(field, ids) {
          assert.equal(field, 'war_id')
          slices.push(ids.length)
          data = ids.length === 60 ? rows.slice(0, 600) : rows.slice(500)
          return this
        },
        contains() {
          return this
        },
        range(from, to) {
          assert.equal(
            table,
            data === wars ? 'guild_war_matches' : 'guild_war_battles'
          )
          return {
            data: data.slice(from, to + 1),
            count: data.length,
            error: null
          }
        }
      }
    }
  }
  assert.deepEqual(
    await readTeamAnalysis(db, 'example', { heroKeys: keys, seasonCount: 1 }),
    summarizeTeam(keys, rows)
  )
  assert.deepEqual(slices, [60, 60, 60, 1, 1, 1])
}

export function timeWarTeams(batch) {
  for (const frequency of [1, 8]) {
    const rows = history(4096, frequency)
    const direct = () => summarizeTeam(keys, rows)
    const packed = () => batchTeam(keys, rows, batch)
    assert.deepEqual(packed(), direct())
    function median(run) {
      for (let i = 0; i < 6; i++) run()
      return Array.from({ length: 21 }, () => {
        const start = performance.now()
        run()
        return performance.now() - start
      })
        .sort((a, b) => a - b)[10]
        .toFixed(3)
    }
    console.log(
      'War team (4096 rows, 1 in ' + frequency + ' exact), median ms',
      { direct: median(direct), packed: median(packed) }
    )
  }
}
