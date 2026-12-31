import assert from 'node:assert/strict'
import { indexSavedHistory } from '../../../app/lib/boss-assignments/saved-history.ts'
import {
  applyQualifyingSweepException,
  isSweepRow
} from '../../../app/lib/calculations/utils/sweep-helpers.ts'

function reference(rows) {
  const bosses = new Map()
  const buckets = []
  for (const row of rows) {
    const key =
      row.Name + '_' + (row.rarity === 'Mythic' ? 'M' : 'L') + (row.set + 1)
    if (!bosses.has(key))
      bosses.set(key, {
        row: { ...row },
        total: 0,
        count: 0,
        players: new Map()
      })
    const boss = bosses.get(key)
    boss.row.maxHp = Math.max(boss.row.maxHp ?? 0, row.maxHp ?? 0)
    const sweep = isSweepRow(row)
    if (!sweep) {
      boss.total += row.damageDealt
      boss.count++
    }
    if (!row.userId) continue
    let bucket = boss.players.get(row.userId)
    if (!bucket) {
      bucket = {
        key,
        id: row.userId,
        encounter: row.encounterId,
        total: 0,
        count: 0,
        sweeps: []
      }
      buckets.push(bucket)
      boss.players.set(row.userId, bucket)
    }
    if (sweep) bucket.sweeps.push(row.damageDealt)
    else {
      bucket.total += row.damageDealt
      bucket.count++
    }
  }
  return {
    bosses: Array.from(bosses.values(), (b) => b.row),
    buckets: Array.from(
      buckets.values(),
      ({ key, id, encounter, total, count, sweeps }) => {
        const b = bosses.get(key)
        return {
          key,
          id,
          encounter,
          count: applyQualifyingSweepException(
            total,
            count,
            sweeps,
            b.total / (b.count || 1),
            total / (count || 1)
          ).adjustedCount
        }
      }
    )
  }
}

function median(fn) {
  const samples = []
  for (let i = 0; i < 21; i++) {
    const start = performance.now()
    for (let j = 0; j < 5; j++) fn()
    samples.push((performance.now() - start) / 5)
  }
  return samples.sort((a, b) => a - b)[10].toFixed(3)
}

// Both paths need the exact target tuples. The scalar path enumerates the
// original history, while the batch can reuse its first-seen boss index.
function targets(rows) {
  const identities = new Map()
  for (const row of rows) {
    const identity = {
      name: row.Name,
      rarity: row.rarity,
      set: row.set + 1,
      encounter: row.encounterId
    }
    identities.set(JSON.stringify(identity), identity)
  }
  return identities
}

export function compareSavedHistory(run) {
  assert.equal(typeof run, 'function')
  for (const size of [512, 2048, 10000]) {
    const rows = Array.from({ length: size }, (_, i) => ({
      Name: ['01', '1', 'stage_A'][i % 3],
      rarity: i % 2 ? 'Legendary' : 'Mythic',
      set: i % 5,
      encounterId: i % 3,
      userId: i % 11 ? String(i % 31).padStart(i % 2 ? 1 : 3, '0') : null,
      maxHp: i % 7 ? 100 : null,
      remainingHp: i % 4 ? 0 : null,
      damageDealt: 1.25 + (i % 101)
    }))
    const compiled = () => indexSavedHistory(rows, run)
    assert.deepEqual(compiled(), reference(rows))
    assert.equal(
      indexSavedHistory(
        [...rows.slice(1), { ...rows[1], encounterId: 0 }],
        run
      ),
      null
    )
    assert.deepEqual([...targets(compiled().bosses)], [...targets(rows)])
    assert.equal(
      indexSavedHistory([{ ...rows[0], damageDealt: NaN }], run),
      null
    )
    console.log(
      'Saved history including indexing and packing',
      size,
      'rows, median ms',
      {
        js: median(() => [reference(rows), targets(rows)]),
        wasm: median(() => {
          const index = compiled()
          return [index, targets(index.bosses)]
        })
      }
    )
  }
}
