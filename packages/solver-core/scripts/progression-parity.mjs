import assert from 'node:assert/strict'
import { progressionScores } from '../../../app/lib/meta/dag-progression/scores.ts'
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

export function compareProgressionScores(run, overlap) {
  assert.equal(typeof run, 'function')
  assert.equal(typeof overlap, 'function')
  assert.deepEqual(
    run(Int32Array.of(1), Float64Array.of(1)),
    new Float64Array()
  )
  for (const n of [256, 1024, 4096]) {
    const teams = Array.from({ length: n }, (_, i) => ({
      team_hash: String(i),
      composition:
        i % 101 === 0
          ? ''
          : 'Unit' +
            (i % 80) +
            ', U-nit1, Unit1, Missing, Unit' +
            (i % 91) +
            ' + Unit' +
            (i % 23),
      metaTeam: i % 5 ? 'group' + (i % 13) : null,
      damageP90: (i % 29) - 10.25
    }))
    const find = (name) => name !== 'Missing' && name !== 'Unit17'
    const baseline = ['Missing', 'Unit1', 'Unit17']
    const normalize = (name) => name.toLowerCase().replace(/[^a-z0-9]/g, '')
    const expected = new Map()
    const groups = new Map()
    let best = null
    let count = -1
    for (const team of teams) {
      const group = groups.get(team.metaTeam) ?? new Map()
      groups.set(team.metaTeam, group)
      const { units, heroes } = parseTeamComposition(team.composition)
      let hits = 0
      for (const [j, name] of units.entries()) {
        const key = normalize(name)
        if (baseline.map(normalize).includes(key)) hits++
        if (!find(name)) continue
        for (const map of [expected, group]) {
          const entry = map.get(key)
          if (entry) entry.score += team.damageP90
          else
            map.set(key, {
              name,
              score: team.damageP90,
              isMow: j === heroes.length
            })
        }
      }
      if (hits > count || (hits === count && team.damageP90 > best.damageP90)) {
        best = team
        count = hits
      }
    }
    let lookups = 0
    const start = performance.now()
    const parsed = teams.map((t) => parseTeamComposition(t.composition))
    const actual = progressionScores(
      teams,
      parsed.map((p) => p.units),
      parsed.map((p) => p.heroes.length),
      (name) => {
        lookups++
        return find(name)
      },
      run
    )
    const closest = actual.closest(baseline, overlap)
    const elapsed = performance.now() - start
    assert.equal(closest, best)
    assert.deepEqual([...actual.global], [...expected])
    for (const [key, group] of groups)
      assert.deepEqual([...actual.byGroup.get(key)], [...group])
    assert.equal(lookups, new Set(parsed.flatMap((p) => p.units)).size)
    console.log(
      'Progression scores and overlap including parse, lookup, pack, WASM and result indexing',
      n,
      lookups,
      elapsed.toFixed(2) + ' ms'
    )
  }
}
