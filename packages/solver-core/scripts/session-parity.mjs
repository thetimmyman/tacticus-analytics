import assert from 'node:assert/strict'
import {
  seasonEvents,
  batchEvents
} from '../../../app/lib/boss-assignments/season-planner/season-events.ts'

export function compareSessions(run) {
  assert.equal(typeof run, 'function')
  const window = { snapshotAt: 10, seasonEndAt: 1000 }
  for (const size of [1, 8, 32, 128, 256, 512, 1024, 4096]) {
    const count = Math.min(32, size)
    const players = Array.from({ length: count }, (_, i) => ({
      playerId: 'member' + (31 - i),
      sessionsAt: Array.from(
        { length: size / count },
        (_, j) =>
          [10.8, 1000, NaN, 9, Infinity, 10][(i + j) % 29] ??
          10 + ((j * 137 + i * 29) % 990)
      )
    }))
    const original = () => seasonEvents(players, window, null)
    const native = () => batchEvents(players, window, size, run)
    assert.deepStrictEqual(native(), original())
    let calls = 0
    assert.deepStrictEqual(
      seasonEvents(players, window, (...input) => {
        calls++
        return run(...input)
      }),
      original()
    )
    assert.equal(calls, size >= 256 ? 1 : 0)
    if (process.argv.includes('--bench-sessions')) {
      const median = (fn) => {
        const times = []
        for (let i = 0; i < 61; i++) {
          const start = performance.now()
          for (let j = 0; j < 20; j++) fn()
          if (i >= 10) times.push((performance.now() - start) * 50)
        }
        return times.sort((a, b) => a - b)[25].toFixed(1)
      }
      console.log(size, median(original), median(native))
    }
  }
}
