import assert from 'node:assert/strict'
import { computeRequiredSpend } from '../../../app/lib/boss-assignments/season-planner/planner-engine.ts'
import {
  spendWindows,
  windowSpend,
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

export function compareSpend(run) {
  assert.equal(typeof run, 'function')
  const settings = { max: 3, regenerationSeconds: 43200, amountPerTick: 1 }
  const tick = settings.regenerationSeconds * 1000
  for (const size of [255, 256, 1024, 4096]) {
    const events = Array.from({ length: size }, (_, i) => {
      const at = 1700000000000 + i * 1000
      const available = i % 4
      const phase = [1, tick / 2, tick][Math.floor(i / 4) % 3]
      const gap = [0, tick - 1, tick, tick + 1, tick * 1.5, tick * 2, tick * 4][
        Math.floor(i / 12) % 7
      ]
      return {
        at,
        nextAt: at + gap,
        settings,
        state: { available, nextRegenAt: available === 3 ? null : at + phase }
      }
    })
    const original = () => events.map((event) => computeRequiredSpend(event))
    const batch = () => {
      const windows = spendWindows(events, settings, run)
      if (!windows) return null
      return events.map(({ state, at }, i) =>
        windowSpend(windows, i, state, at, tick)
      )
    }
    if (size < 256) {
      assert.equal(batch(), null)
      continue
    }
    assert.deepStrictEqual(batch(), original())
    if (process.argv.includes('--bench-spend')) {
      const median = (fn) => {
        const times = []
        for (let i = 0; i < 51; i++) {
          const start = performance.now()
          for (let j = 0; j < 10; j++) fn()
          if (i >= 10) times.push((performance.now() - start) * 100)
        }
        return times.sort((a, b) => a - b)[20].toFixed(1)
      }
      console.log(
        'spend sessions, simulator µs, packed batch µs',
        size,
        median(original),
        median(batch)
      )
    }
  }
}
