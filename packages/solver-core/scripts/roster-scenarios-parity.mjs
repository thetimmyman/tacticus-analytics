import assert from 'node:assert/strict'

export function checkRosterScenarios(run) {
  assert.ok(run, 'Missing roster_scenarios')
  const player = (damage, sessions) => ({
    available: 1,
    next: null,
    spent: 27,
    damage: [[damage, 0, 0]],
    sessions
  })
  const season = {
    groups: [[1, 0], [1], [0]],
    players: [player(12, [40, 10, 10]), player(16, [10])],
    events: [],
    hp: [[30, 0, 0]],
    edges: [[null, null]],
    start: 0,
    end: 1000,
    tick: 43200000,
    max: 3,
    cap: 28,
    mult: 1.25,
    looping: false
  }
  const second = {
    ...season,
    groups: [],
    players: [season.players[0], player(16, [5])]
  }
  // The earlier attacker leaves too little HP for the other optional spend.
  const firstHit = [1, 0, 0, 0, 0, 0, 12, 12, 0]
  const secondHit = [1, 0, 0, 0, 0, 0, 16, 16, 0]
  assert.deepEqual(
    run(JSON.stringify([season, second]), 2),
    Float64Array.from([
      ...[1, 1, 0, 0, 0, 0, 12, 12, 0],
      ...secondHit,
      ...firstHit,
      ...[1, 3, 0, 0, 0, 0, 16, 16, 0],
      ...secondHit,
      ...firstHit,
      ...[1, 12, 12, 1, 16, 16],
      ...[0, 0, 0, 2, 32, 32]
    ])
  )
  assert.deepEqual(run(JSON.stringify([season]), 3), new Float64Array())
  season.groups[0] = [1, 1]
  assert.deepEqual(run(JSON.stringify([season]), 1), new Float64Array())
}
