import assert from 'node:assert/strict'
import { packOwnership } from '../../../app/lib/meta/lineup-ownership.ts'
import {
  batchSamples,
  collectSample
} from '../../../app/lib/roster-development/unit-samples.ts'

export function compareUnitSamples(run) {
  assert.ok(run, 'Missing roster_samples')
  const timing = process.argv.includes('--bench-unit-samples')
  for (const count of timing ? [2048, 8192, 25000] : [2048]) {
    const keys = Array.from({ length: 160 }, (_, i) => 'unit' + i)
    const members = Array.from(
      { length: 24 },
      (_, i) => new Set(keys.filter((_, j) => j % 9 && (j + i) % 3))
    )
    const roster = new Set(members.flatMap((m) => [...m]))
    const requirements = Array.from({ length: count }, (_, i) =>
      Array.from({ length: 6 }, (_, j) => keys[(i * 13 + j * 7) % keys.length])
    )
    const rows = requirements.map((team, i) => ({
      units: new Map(team.map((key) => [key, i % 2 ? key : key.toUpperCase()])),
      boss: 'boss' + (i % 17),
      damage: i % 7 ? (i % 11) * 0.25 : null,
      missing: []
    }))
    // Both paths build the same lineup ownership index for the downstream summary.
    function reduce(native) {
      for (const row of rows) row.missing.length = 0
      if (native) return batchSamples(run, rows, requirements, roster, members)
      const samples = new Map()
      for (const row of rows) collectSample(samples, row, roster)
      return { samples, packed: packOwnership(requirements, members) }
    }
    const expected = reduce(false)
    const missing = rows.map((row) => row.missing.slice())
    const actual = reduce(true)
    assert.deepEqual(actual?.packed, expected.packed)
    assert.deepEqual(
      [...actual.samples].map(([k, v]) => [k, { ...v, bosses: [...v.bosses] }]),
      [...expected.samples].map(([k, v]) => [
        k,
        { ...v, bosses: [...v.bosses] }
      ])
    )
    assert.deepEqual(
      rows.map((row) => row.missing),
      missing
    )
    if (timing) {
      const times = [[], []]
      for (let i = 0; i < 15; i++)
        for (const mode of [i % 2, 1 - (i % 2)]) {
          const start = performance.now()
          const result = reduce(mode)
          assert.equal(result.samples.size, keys.length)
          if (i >= 4) times[mode].push(performance.now() - start)
        }
      const [jsMs, wasmMs] = times.map((t) => t.sort((a, b) => a - b)[5])
      console.log({ count, jsMs, wasmMs })
    }
  }
}
