import assert from 'node:assert/strict'
import { summarizeWarActivity } from '../../../app/lib/war/war-activity.ts'
import { registerWasmSolver } from '../src/wasmLoader.ts'

export function compareWarActivity(reduce) {
  const players = Array.from(
    { length: 60 },
    (_, i) => ' synthetic-player-' + i + ' '
  )
  const ids = new Set(players.slice(0, 30).map((id) => id.trim()))
  for (const team of [0, 1])
    for (const size of [1024, 8192]) {
      const zones = Array.from({ length: 20 }, () => ({ attempts: [] }))
      const logs = Array.from({ length: size }, (_, i) => {
        const createdOn = Math.floor(i / 2)
        if (i % 101 < 2)
          return { type: 'battlefieldSelected', battlefieldLevel: i, createdOn }
        if (i % 7 === 0) return { type: 'playerClaimedZone' }
        const userId = i % 19 ? players[i % 60] : undefined
        const attacker = { userId: i % 23 ? players[(i + 30) % 60] : undefined }
        const teamIndex = team && i % 2 ? 1 + (i % 3) : undefined
        const score = i % 93
        const zone = i % 13 ? { id: String(i % 20) } : undefined
        if (zone)
          zones[i % 20].attempts.push({
            playerId: userId ?? attacker.userId ?? 'unknown',
            scoreEarned: score,
            teamIndex
          })
        return {
          type: 'battleFinished',
          score,
          userId,
          attacker,
          teamIndex,
          zone,
          createdOn
        }
      })
      const run = () =>
        summarizeWarActivity(logs, zones, ids, team, true, { info() {} })
      registerWasmSolver(null)
      const expected = run()
      const expectedRaw = Float64Array.of(
        expected.activityScores.ourScore,
        expected.activityScores.opponentScore,
        expected.zoneScores.ourScore,
        expected.zoneScores.opponentScore,
        logs.filter((log) => log.type === 'battleFinished').length,
        0,
        Math.floor((size - 1) / 2),
        expected.battlefieldLevel
      )
      let raw
      const median = () => {
        const times = []
        for (let i = 0; i < 41; i++) {
          const start = performance.now()
          const result = run()
          times.push(performance.now() - start)
          assert.deepEqual(result, expected)
          if (calls) assert.deepEqual(raw, expectedRaw)
        }
        return times.sort((a, b) => a - b)[20].toFixed(3)
      }
      let calls = 0
      const scalar = median()
      try {
        registerWasmSolver({
          solve_raid_assignments_json: () => '',
          war_activity(rows, index) {
            raw = reduce(rows, index)
            calls++
            return raw
          }
        })
        const packed = median()
        assert.equal(calls, 41)
        console.log('War summary warm median ms including packing and lookup', {
          team,
          size,
          scalar,
          packed
        })
      } finally {
        registerWasmSolver(null)
      }
    }
}
