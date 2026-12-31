import assert from 'node:assert/strict'
import { rosterIndex } from '../../../app/lib/meta/roster-prefix.ts'

export function comparePrefixes(run) {
  assert.equal(typeof run, 'function')
  const normalize = (name) => name.toLowerCase().replace(/[^a-z0-9]/g, '')
  for (const [size, count] of [
    [30, 256],
    [128, 256],
    [300, 4096]
  ]) {
    const entries = Array.from({ length: size }, (_, i) => ({
      tokens: ['unit' + String(i).padStart(3, '0') + 'long', 'alias' + i]
    }))
    entries[0].tokens.push('alpha', 'betaextended')
    entries[1].tokens.push('alpha', 'betax')
    const names = [
      ...Array.from({ length: 7 }, (_, i) => 'Warmup' + i),
      'Alpha',
      'Alpha Variant',
      'Beta',
      'Bet',
      'Beta-X',
      'Unit-000',
      ...Array.from({ length: 150 }, (_, i) =>
        i % 2 ? 'Absent' + i : 'Alias' + i + 'suffix'
      )
    ]
    const teams = Array.from({ length: count }, (_, i) =>
      Array.from({ length: 6 }, (_, j) => names[(i * 6 + j) % names.length])
    )
    const lookup = (batch) => {
      const exact = new Map()
      for (const entry of entries)
        for (const token of entry.tokens) exact.set(token, entry)
      const index = rosterIndex(entries, exact, normalize)
      const find = index.forTeams(teams, batch)
      return teams.map((team) => team.map(find))
    }
    const expected = lookup(null)
    assert.deepEqual(expected.flat().slice(7, 13), [
      entries[1],
      entries[0],
      entries[0],
      null,
      entries[1],
      entries[0]
    ])
    let calls = 0
    let valid = 0
    const batch = (...args) => {
      calls++
      const out = run(...args)
      assert.equal(out.length, args[1].length - args[2])
      assert.deepEqual(Array.from(out.slice(0, 3)), [3, 4, 1])
      valid++
      return out
    }
    function measure(kernel) {
      const samples = []
      for (let i = 0; i < 9; i++) {
        const start = performance.now()
        const result = lookup(kernel)
        samples.push(performance.now() - start)
        assert.deepEqual(result, expected)
      }
      return samples.sort((a, b) => a - b)[4]
    }
    const scalar = measure(null)
    const wasm = measure(batch)
    assert.equal(calls, size === 30 ? 0 : 9)
    assert.equal(valid, calls)
    console.log(
      'Roster prefixes including index creation, packing and lookup (median ms)',
      { size, count, scalar, wasm }
    )
  }
}
