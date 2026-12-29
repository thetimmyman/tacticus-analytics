import assert from 'node:assert/strict'
import { registerWasmSolver } from '../src/wasmLoader.ts'
import { guildReplay } from '../../../app/lib/token-service/guild-replay.ts'
import { calculateTokenAvailability } from '../../../app/lib/calculations/token-calculation.ts'

export function compareGuildReplay(batch) {
  assert.equal(typeof batch, 'function')
  let calls = 0
  registerWasmSolver({
    solve_raid_assignments_json: () => '',
    guild_replay(...args) {
      calls++
      return batch(...args)
    }
  })
  const now = 1700000000
  const members = Array.from({ length: 30 }, (_, i) => 'member-' + i)
  for (const size of [256, 2048]) {
    const rows = Array.from({ length: size }, (_, i) => ({
      userId: i % 8 ? members[i % 29] : 'former',
      damageType: i % 7 ? 'Battle' : 'Bomb',
      startedOn: new Date(
        (now - ((i * 1709) % 1200000)) * 1000 + (i % 1000)
      ).toISOString(),
      damageDealt: i % 5
    }))
    const current = rows.slice(0, size / 2)
    const previous = rows.slice(size / 2)
    const start = size === 256 ? undefined : new Date((now - 800000) * 1000)
    const scalar = () => {
      const ordered = [...current, ...previous].sort(
        (a, b) => Date.parse(a.startedOn) - Date.parse(b.startedOn)
      )
      const players = new Map()
      const counts = new Map()
      for (const hit of current) {
        if (hit.damageType === 'Battle' && hit.damageDealt > 0)
          counts.set(hit.userId, (counts.get(hit.userId) ?? 0) + 1)
      }
      for (const id of [...members, 'former']) {
        const history = ordered.filter((hit) => hit.userId === id)
        const {
          tokensAvailable,
          bombsAvailable,
          tokenNextSeconds,
          bombNextSeconds
        } = calculateTokenAvailability(history, start, new Date(now * 1000))
        players.set(id, {
          used: current.filter(
            (hit) => hit.userId === id && hit.damageType === 'Battle'
          ).length,
          last: history.at(-1)?.startedOn ?? null,
          tokensAvailable,
          bombsAvailable,
          tokenNextSeconds: tokenNextSeconds ?? null,
          bombNextSeconds
        })
      }
      return { players, maxPossible: Math.max(...counts.values()) }
    }
    const expected = scalar()
    const measure = (fn) => {
      const samples = []
      for (let i = 0; i < 11; i++) {
        const before = performance.now()
        const result = fn()
        const readings = members.map((id) => result.players.get(id))
        samples.push(performance.now() - before)
        assert.deepEqual(result, expected)
        assert.equal(readings.length, members.length)
      }
      return samples.sort((a, b) => a - b)[5].toFixed(3)
    }
    const baseline = measure(scalar)
    const packed = measure(() =>
      guildReplay(members, current, previous, start, now)
    )
    console.log(
      `Guild replay, ${size} rows, median ms including packing and index lookup: scalar ${baseline}, batch ${packed}`
    )
  }
  assert.equal(calls, 22)
}
