import assert from 'node:assert/strict'
import { progressionChoices } from '../../../app/lib/meta/dag-progression/choices.ts'
import { parseTeamComposition } from '../../../app/lib/meta/team-coverage.ts'

export function compareProgressionChoices(run) {
  assert.equal(typeof run, 'function')
  assert.deepEqual(
    run(new Uint32Array(8), Float64Array.of(1)),
    new Uint32Array()
  )
  for (const size of [256, 1024, 4096]) {
    const roster = new Set(Array.from({ length: 80 }, (_, i) => 'unit' + i))
    const teams = Array.from({ length: size }, (_, i) => ({
      team_hash: String(i),
      composition:
        i % 101 === 0
          ? ''
          : Array.from(
              { length: 5 },
              (_, j) => 'Unit' + ((i * 13 + j) % 96)
            ).join(',') +
            ' + Unit' +
            (i % 82),
      metaTeam: i % 11 === 0 ? null : 'group' + (i % 17),
      damageP90: ((i * 19) % 41) - 12
    }))
    const find = (name) => roster.has(name.toLowerCase())
    const groups = new Map()
    let topOwned = null
    for (const team of teams) {
      const choice = groups.get(team.metaTeam) ?? {
        target: team,
        low: null,
        high: null
      }
      groups.set(team.metaTeam, choice)
      if (team.damageP90 > choice.target.damageP90) choice.target = team
      const names = parseTeamComposition(team.composition).units
      if (!names.every(find)) continue
      if (!topOwned || team.damageP90 > topOwned.damageP90) topOwned = team
      if (!names.length) continue
      if (!choice.low || team.damageP90 < choice.low.damageP90)
        choice.low = team
      if (!choice.high || team.damageP90 > choice.high.damageP90)
        choice.high = team
    }
    let lookups = 0
    const start = performance.now()
    const units = teams.map(
      (team) => parseTeamComposition(team.composition).units
    )
    const actual = progressionChoices(
      teams,
      units,
      (name) => {
        lookups++
        return find(name)
      },
      run
    )
    const elapsed = performance.now() - start
    assert.deepEqual(actual, { topOwned, byGroup: groups })
    assert.equal(lookups, new Set(units.flat()).size)
    console.log(
      'Progression parse, lookup, pack, WASM and result indexing',
      size,
      lookups,
      elapsed.toFixed(2) + ' ms'
    )
  }
}
