import assert from 'node:assert/strict'
import { registerWasmSolver } from '../src/wasmLoader.ts'
import { selectTemplates } from '../../../app/lib/officer-briefing/select-templates.ts'

export function compareOfficerChoices(batch, missing) {
  assert.equal(typeof batch, 'function')
  assert.equal(typeof missing, 'function')
  const heroes = Array.from({ length: 80 }, (_, i) => 'hero-' + i)
  const rosters = Array.from(
    { length: 30 },
    (_, member) => new Set(heroes.filter((_, i) => member && (i + member) % 9))
  )
  const lineups = Array.from({ length: 1200 }, (_, i) =>
    Array.from({ length: 5 }, (_, j) => heroes[(i + j * 13) % heroes.length])
  )
  const buckets = Array.from({ length: 12 }, (_, b) =>
    Array.from({ length: 400 }, (_, i) => ({
      team_hash: 'team-' + (i % 397),
      lineup: i % 19 ? (i + b * 101) % lineups.length : null,
      damage_avg: i % 13 ? (i * 7 + b) % 41 : null
    }))
  )
  const requests = buckets.flatMap((templates) =>
    rosters.map((_, member) => ({
      templates,
      member,
      usedHash: 'team-' + member * 17
    }))
  )
  const run = () => selectTemplates(requests, lineups, rosters)
  const base = {
    solve_raid_assignments_json: () => '',
    lineup_missing: missing
  }
  registerWasmSolver(base)
  const expected = run()
  function median() {
    const samples = []
    for (let i = 0; i < 11; i++) {
      const start = performance.now()
      const choices = run()
      samples.push(performance.now() - start)
      assert.deepEqual(choices, expected)
    }
    return samples.sort((a, b) => a - b)[5].toFixed(2)
  }
  const before = median()
  let calls = 0
  let raw
  registerWasmSolver({
    ...base,
    officer_choices: (...args) => {
      calls++
      raw = batch(...args)
      return raw
    }
  })
  const after = median()
  assert.equal(calls, 11)
  assert.deepEqual(
    raw,
    Uint32Array.from(
      expected.flatMap(({ usedTemplate, bestFieldable }, i) => {
        const rows = requests[i].templates
        return [rows.indexOf(usedTemplate) + 1, rows.indexOf(bestFieldable) + 1]
      })
    )
  )
  console.log(
    `Officer choices, 144000 candidates including packing and lookup, median ms: existing ${before}, fused ${after}`
  )
}
