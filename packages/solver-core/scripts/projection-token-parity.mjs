import assert from 'node:assert/strict'
import { prepareTokenReplay } from '../../../app/lib/boss-assignments/season-planner/token-replay.ts'
import { projectionTokens } from '../../../app/lib/boss-assignments/season-planner/roster-strategy/projection-tokens.ts'

export function compareProjectionTokens(batch) {
  assert.equal(typeof batch, 'function')
  const members = Array.from({ length: 61 }, (_, i) => 'member' + i)
  for (const [size, count] of [
    [1024, 1],
    [8192, 5]
  ]) {
    const windows = Array.from({ length: count }, (_, i) => ({
      season: String(i),
      seasonStartMs: i * 100000000 + 123,
      effectiveSnapshotMs: i * 100000000 + 80000456
    }))
    const rows = Array.from({ length: size }, (_, i) => {
      const w = windows[i % count]
      const ms =
        [
          w.seasonStartMs - 1,
          w.seasonStartMs,
          w.effectiveSnapshotMs,
          w.effectiveSnapshotMs + 1
        ][i % 23] ?? w.seasonStartMs + ((i * 777777) % 80000000)
      return {
        Season: i % 17 ? i % count : null,
        startedOn: i % 41 ? new Date(ms).toISOString() : 'invalid',
        userId: members[i % 59],
        damageType: i % 7 ? 'Battle' : i % 3 ? 'Bomb' : 'Other',
        displayName: null
      }
    })
    const times = new Map(
      rows.map((r) => [r.startedOn, Date.parse(r.startedOn)])
    )
    function measure(grouped) {
      const start = performance.now()
      const result = grouped
        ? projectionTokens(windows, rows, times, batch)
        : windows.map((w) => {
            const scoped = rows.filter((r) => {
              const ms = times.get(r.startedOn)
              return (
                String(r.Season) === w.season &&
                ms >= w.seasonStartMs &&
                ms <= w.effectiveSnapshotMs
              )
            })
            const spent = new Map()
            for (const r of scoped)
              if (r.damageType === 'Battle')
                spent.set(r.userId, (spent.get(r.userId) ?? 0) + 1)
            return {
              spent,
              tokenStateFor: prepareTokenReplay(
                scoped,
                new Date(w.seasonStartMs),
                new Date(w.effectiveSnapshotMs),
                times
              )
            }
          })
      const values = result.map((s) =>
        members.map((id) => [s.spent.get(id), s.tokenStateFor(id)])
      )
      return { values, ms: performance.now() - start }
    }
    const samples = [[], []]
    for (let i = 0; i < 13; i++) {
      const before = measure(false),
        after = measure(true)
      assert.deepEqual(after.values, before.values)
      if (i >= 2) {
        samples[0].push(before.ms)
        samples[1].push(after.ms)
      }
    }
    console.log(
      'Projection tokens including packing and lookup, rows, seasons, median ms per-season / grouped',
      size,
      count,
      ...samples.map((a) => a.sort((a, b) => a - b)[5].toFixed(3))
    )
    assert.equal(
      projectionTokens(windows, rows.slice(0, 20), times, assert.fail),
      null
    )
    assert.equal(
      projectionTokens(windows, rows, times, () => new Float64Array(1)),
      null
    )
    assert.equal(
      projectionTokens(windows, rows, times, (...args) => {
        const out = batch(...args)
        out[out.length - 1] = NaN
        return out
      }),
      null
    )
  }
}
