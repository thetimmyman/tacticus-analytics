import assert from 'node:assert/strict'
import { rankBossGroups } from '../../../app/lib/meta/boss-ranking.ts'
import { registerWasmSolver } from '../src/wasmLoader.ts'
import {
  topAtlasRows,
  pickBestRowPerCell,
  filterMetaAtlasRowsForCell,
  compareMetaAtlasRowsByStrength
} from '../../../app/lib/meta/meta-atlas-compositions.ts'

export function compareBossRanking(rank) {
  let calls = 0
  registerWasmSolver({
    solve_raid_assignments_json: () => '',
    atlas_rank(...args) {
      calls++
      return rank(...args)
    }
  })
  try {
    for (const [count, bosses, limit] of [
      [4096, 1, 60],
      [20000, 1, 60],
      [16384, 8, undefined],
      [20000, 8, undefined]
    ]) {
      const groups = Array.from({ length: bosses }, (_, boss) =>
        Array.from({ length: count / bosses }, (_, i) => ({
          boss,
          i,
          damage_p90: i % 17 ? (i * 7919) % 503 : null,
          damage_avg: i % 13 ? i % 97 : null
        }))
      )
      const scalar = () =>
        groups.map((group) =>
          group
            .slice()
            .sort((a, b) =>
              limit
                ? (b.damage_p90 || 0) - (a.damage_p90 || 0)
                : (b.damage_p90 ?? -1) - (a.damage_p90 ?? -1) ||
                  (b.damage_avg ?? -1) - (a.damage_avg ?? -1)
            )
            .slice(0, limit)
        )
      const expected = scalar()
      function median(run) {
        const times = []
        for (let j = 0; j < 11; j++) {
          const start = performance.now()
          const actual = run()
          times.push(performance.now() - start)
          assert.deepEqual(actual, expected)
        }
        return times.sort((a, b) => a - b)[5].toFixed(3)
      }
      console.log(
        'Boss ranking including packing and index lookup, median ms',
        {
          count,
          bosses,
          baseline: median(scalar),
          packed: median(() => rankBossGroups(groups, count, limit))
        }
      )
    }
    assert.equal(calls, 44)
  } finally {
    registerWasmSolver(null)
  }
}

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
