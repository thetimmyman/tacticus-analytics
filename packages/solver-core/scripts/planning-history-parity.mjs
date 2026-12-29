import assert from 'node:assert/strict'
import { planningHistory } from '../../../app/lib/boss-assignments/season-planner/planning-history.ts'

export function comparePlanning(run) {
  assert.equal(typeof run, 'function')
  const members = Array.from({ length: 30 }, (_, i) => 'member' + i)
  const start = 100000123,
    recent = start + 20000000,
    now = start + 80000456
  for (const size of [128, 512, 2048, 8192]) {
    const rows = Array.from({ length: size }, (_, i) => {
      const ms =
        [start - 1, start, recent - 1, recent, now, now + 1][i % 19] ??
        start + ((i * 777777) % 80000000)
      return {
        userId: i % 11 ? members[i % 29] : 'outside',
        Season: i % 7 ? '2' : '1',
        startedOn: i % 41 ? new Date(ms).toISOString() : 'bad',
        damageType: i % 5 ? 'Battle' : 'Bomb',
        damageDealt: i % 13 ? i : 0,
        Name: 'target' + (i % 4),
        encounterId: i % 3
      }
    })
    let calls = 0
    function measure(batch) {
      const before = performance.now()
      const data = planningHistory(
        rows,
        members,
        '2',
        start,
        recent,
        new Date(now),
        batch
      )
      const states = members.map((id) => [
        data.usedByPlayer.get(id),
        data.recentByPlayer.get(id),
        data.tokenStateFor(id)
      ])
      const elapsed = performance.now() - before
      return {
        states,
        elapsed,
        events: data.availabilityEventsByPlayer,
        damage: data.damageRecords
      }
    }
    const samples = [[], []]
    for (let i = 0; i < 9; i++) {
      const a = measure(null),
        b = measure((...args) => {
          calls++
          return run(...args)
        })
      assert.deepEqual(b.states, a.states)
      assert.deepEqual(b.events, a.events)
      assert.deepEqual(
        b.damage,
        size < 512
          ? a.damage
          : a.damage.map((row) => ({
              ...row,
              startedMs: Date.parse(row.startedOn)
            }))
      )
      if (i >= 2) {
        samples[0].push(a.elapsed)
        samples[1].push(b.elapsed)
      }
    }
    assert.equal(calls, size < 512 ? 0 : 9)
    const [scalar, wasm] = samples.map(
      (times) => times.sort((a, b) => a - b)[3]
    )
    console.log('season planning history including packing and lookup (ms)', {
      size,
      scalar,
      wasm
    })
  }
}
