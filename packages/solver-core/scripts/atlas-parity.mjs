import assert from 'node:assert/strict'
import { registerWasmSolver } from '../src/wasmLoader.ts'
import {
  topAtlasRows,
  pickBestRowPerCell,
  filterMetaAtlasRowsForCell,
  compareMetaAtlasRowsByStrength
} from '../../../app/lib/meta/meta-atlas-compositions.ts'

export function compareAtlasCells(rank) {
  assert.equal(typeof rank, 'function')
  const cells = Array.from({ length: 30 }, (_, i) => ({
    rarity: i < 15 ? 'A' : 'B',
    set: Math.floor(i / 3) % 5,
    encounterIndex: i % 3
  }))
  const rows = Array.from({ length: 20000 }, (_, i) => {
    const cell = cells[i % 30]
    return {
      team_hash: 'team-' + i,
      rarity: cell.rarity,
      set_num: cell.set,
      encounter_index: cell.encounterIndex || null,
      damage_p90: [null, 'bad', 0, '20', -1, Infinity, 3.5][i % 7],
      attack_count: String(i % 11)
    }
  })
  const scalar = (data) =>
    cells.map((cell) =>
      filterMetaAtlasRowsForCell(data, cell)
        .sort(compareMetaAtlasRowsByStrength)
        .slice(0, 50)
    )
  const expected = scalar(rows)
  function median(run) {
    const samples = []
    for (let i = 0; i < 11; i++) {
      // A new season array each time includes first-use indexing and every lookup.
      const data = rows.slice()
      const start = performance.now()
      const actual = run(data)
      samples.push(performance.now() - start)
      assert.deepEqual(actual, expected)
    }
    return samples.sort((a, b) => a - b)[5].toFixed(3)
  }
  let calls = 0
  let indices
  registerWasmSolver({
    solve_raid_assignments_json: () => '',
    atlas_cells(...args) {
      calls++
      indices = rank(...args)
      return indices
    }
  })
  try {
    const baseline = median(scalar)
    const packed = median((data) =>
      cells.map((cell) => topAtlasRows(data, cell, 50))
    )
    assert.equal(calls, 11)
    // A rejected batch would otherwise pass through the scalar fallback.
    assert.deepEqual(
      indices,
      Uint32Array.from(expected.flat(), (row) => Number(row.team_hash.slice(5)))
    )
    console.log(
      '20000 Atlas rows, 30 cells including packing and lookup, median ms',
      { baseline, packed }
    )
  } finally {
    registerWasmSolver(null)
  }
}

export function compareAtlasBest(best) {
  const rarities = ['B', 'A', 'B']
  for (const size of [4096, 20000]) {
    const rows = Array.from({ length: size }, (_, i) => ({
      rarity: i % 17 === 0 ? 'C' : i % 2 ? 'B' : 'A',
      set_num: i % 19 === 0 ? 5 : i % 5,
      encounter_index: i % 3 || null,
      damage_p90: [null, 'bad', 0, '20', -1, Infinity, 3.5][i % 7],
      attack_count: String(i % 11),
      team_hash: 'team-' + i
    }))
    registerWasmSolver(null)
    const expected = pickBestRowPerCell(rows, rarities)
    const expectedIndices = Uint32Array.from(expected, (row) =>
      rows.indexOf(row)
    )
    let calls = 0
    function median(packed) {
      const samples = []
      let indices
      if (packed)
        registerWasmSolver({
          solve_raid_assignments_json: () => '',
          atlas_best(cells, scores) {
            calls++
            indices = best(cells, scores)
            return indices
          }
        })
      for (let i = 0; i < 15; i++) {
        const start = performance.now()
        const result = pickBestRowPerCell(rows, rarities)
        samples.push(performance.now() - start)
        assert.deepEqual(result, expected)
        if (packed) assert.deepEqual(indices, expectedIndices)
      }
      return samples.sort((a, b) => a - b)[7].toFixed(3)
    }
    try {
      const scalar = median(false)
      const packed = median(true)
      assert.equal(calls, 15)
      console.log(
        'Atlas recommendations, warm median ms including packing and lookup',
        { size, scalar, packed }
      )
    } finally {
      registerWasmSolver(null)
    }
  }
}
