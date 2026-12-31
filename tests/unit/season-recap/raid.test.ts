import { describe, expect, it, vi } from 'vitest'
import { registerWasmSolver } from '@tacticus/solver-core/wasmLoader'
import {
  discordText,
  pagesFor,
  raidPages
} from '@/app/components/season-recap/pages'
import { seasonBoard } from '@/app/components/season-recap/raid-boards'
import { raidReport, type RaidHit } from '@/app/components/season-recap/raid'

function hit(patch: Partial<RaidHit> = {}): RaidHit {
  return {
    userId: 'member-a',
    displayName: 'Opal',
    damageType: 'Battle',
    damageDealt: 400,
    rarity: 'Legendary',
    set: 3,
    encounterId: 0,
    Name: 'Sentinel',
    loopIndex: 0,
    remainingHp: 0,
    maxHp: null,
    startedOn: null,
    completedOn: null,
    heroDetails: null,
    ...patch
  }
}

describe('Guild Raid recap', () => {
  it('shares stage, member, squad and clock reductions across a complete loop', () => {
    const hits = Array.from({ length: 512 }, (_, i) =>
      hit({
        startedOn: '2026-01-01T00:01:00Z',
        completedOn: '2026-01-01T00:02:00Z',
        heroDetails: JSON.stringify([{ unitId: i % 2 ? 'Alpha' : 'Zulu' }])
      })
    )
    hits.push(
      hit({
        damageType: 'Bomb',
        startedOn: '2026-01-01T00:00:00Z',
        completedOn: '2026-01-01T00:03:00Z'
      })
    )
    hits.push(
      hit({
        loopIndex: null,
        userId: null,
        displayName: 'Guest',
        encounterId: 1,
        damageDealt: null
      })
    )
    const expected = raidReport(hits, ['L4'])
    const batch = vi.fn((_rows: Float64Array) =>
      Float64Array.of(
        512,
        400,
        512,
        400,
        512,
        204800,
        0,
        1,
        0,
        1,
        512,
        180000,
        512,
        180000,
        256,
        256
      )
    )
    const oldStages = vi.fn(() => new Float64Array())
    registerWasmSolver({
      solve_raid_assignments_json: () => '',
      recap_stages: oldStages,
      recap_activity: batch
    })
    try {
      expect(raidReport(hits, ['L4'])).toEqual(expected)
      expect(batch).toHaveBeenCalledTimes(1)
      expect(oldStages).not.toHaveBeenCalled()
      expect(expected.stages[0]?.clears[0]).toMatchObject({
        minutes: 3,
        squad: ['Alpha'],
        usage: 50
      })
      expect(batch.mock.calls[0]![0].slice(4, 14)).toEqual(
        Float64Array.of(-1, -1, -1, 1, 1, -1, -1, 0, 0, -1)
      )
      expect(batch.mock.calls[0]![0].slice(0, 4)).toEqual(
        Float64Array.of(2, 2, 2, 2)
      )
      batch.mockReturnValueOnce(new Float64Array(16).fill(NaN))
      expect(raidReport(hits, ['L4'])).toEqual(expected)
      batch.mockImplementationOnce(() => {
        throw Error('unavailable')
      })
      expect(raidReport(hits, ['L4'])).toEqual(expected)
      batch.mockClear()
      raidReport(hits.slice(0, 511), ['L4'])
      expect(batch).not.toHaveBeenCalled()
    } finally {
      registerWasmSolver(null)
    }
  })
  it('reduces complete stages and individual clears in one batch, retaining side order and names', () => {
    const hits = [
      ...Array.from({ length: 508 }, () => hit()),
      hit({ encounterId: 2, Name: null, damageDealt: null }),
      hit({ encounterId: 1, Name: null, damageDealt: 0 }),
      hit({ encounterId: 2, Name: 'Scout', damageDealt: 13 }),
      hit({ damageType: 'Bomb', damageDealt: 900 }),
      hit({ loopIndex: 1, remainingHp: 10, damageDealt: 7 })
    ]
    const expected = raidReport(hits, ['L4'])
    const batch = vi.fn((_rows: Float64Array) =>
      Float64Array.of(508, 400, 508, 400, 2, 13, 1, 0, 1, 7)
    )
    registerWasmSolver({
      solve_raid_assignments_json: () => '',
      recap_stages: batch
    })
    try {
      expect(raidReport(hits, ['L4'])).toEqual(expected)
      expect(batch).toHaveBeenCalledTimes(1)
      expect(batch.mock.calls[0]![0].slice(-12)).toEqual(
        Float64Array.of(2, -1, -1, 3, -1, 0, 2, -1, 13, 4, -1, 7)
      )
      for (const bad of [
        [],
        [508, 400, 508, 400, 2, NaN, 1, 0, 1, 7],
        [508, 400, 508, 400, 1, 13, 1, 0, 1, 7]
      ]) {
        batch.mockReturnValueOnce(Float64Array.from(bad))
        expect(raidReport(hits, ['L4'])).toEqual(expected)
      }
      batch.mockImplementationOnce(() => {
        throw Error('unavailable')
      })
      expect(raidReport(hits, ['L4'])).toEqual(expected)
      raidReport(hits.slice(1), ['L4'])
      expect(batch).toHaveBeenCalledTimes(5)
    } finally {
      registerWasmSolver(null)
    }
  })
  it('ranks by signed performance before damage, leaving unscored members last in both exports', () => {
    const members = [
      ['No score', 900, null],
      ['Low', 820, -35],
      ['Even', 300, 0],
      ['Ahead', 110, 5],
      ['Close', 290, -2],
      ['Leader', 90, 12],
      ['Tied', 200, 5]
    ] as const
    const report = raidReport(
      members.map(([displayName, damageDealt], index) =>
        hit({ displayName, userId: 'fixture-' + index, damageDealt })
      ),
      ['L4'],
      members.map(([, , avg_vs_guild], index) => ({
        playerId: 'fixture-' + index,
        total_battles: 1,
        avg_vs_guild
      }))
    )
    const board = seasonBoard('Starforge', '42', report)
    const expected = [
      'Leader',
      'Tied',
      'Ahead',
      'Even',
      'Close',
      'Low',
      'No score'
    ]
    expect(board.rows.map((row) => row.name)).toEqual(expected)
    const message = discordText(pagesFor(board)[0]!)
    expected.forEach((name, i) =>
      expect(message).toContain(i + 1 + ' ' + name + ' ')
    )
  })

  it('prints the dashboard boss names in each export and keeps the original art lookup key', () => {
    const report = raidReport(
      [
        hit({ Name: 'RogalDorn' }),
        hit({ set: 4, Name: 'AvatarOfKhaine' }),
        hit({ rarity: 'Mythic', set: 0, Name: 'BelisariusRW' })
      ],
      ['L4', 'L5', 'M1']
    )
    expect(report.stages.map((stage) => stage.name)).toEqual([
      'Rogal Dorn',
      'Avatar of Khaine',
      'Belisarius Cawl'
    ])
    expect(report.stages[2]).toMatchObject({ assetName: 'BelisariusRW' })
    const board = seasonBoard('Starforge', '42', report)
    for (const view of ['loops', 'bosses'] as const) {
      const message = discordText(raidPages(board, report, view)[0]!)
      expect(message).toContain('Belisarius Cawl')
      expect(message).not.toMatch(/RogalDorn|AvatarOfKhaine|BelisariusRW/)
    }
  })

  it('counts every token for a set, including side bosses, zeroes and finishes, and leaves a partial loop out of averages', () => {
    const rows = [
      hit({ set: 0 }),
      hit({ encounterId: 1, Name: 'Sentry', damageDealt: 100 }),
      hit({ damageDealt: 0, remainingHp: 400 }),
      hit({ damageType: 'Bomb', damageDealt: 20, remainingHp: 380 }),
      hit({ damageDealt: 380 }),
      hit({ rarity: 'Mythic', set: 0, Name: 'Sphinx' }),
      hit({ loopIndex: 1 }),
      hit({ loopIndex: 1, rarity: 'Mythic', set: 0, Name: 'Sphinx' }),
      hit({ loopIndex: 2, remainingHp: 60 })
    ]
    const report = raidReport(rows, ['L4', 'M1'])
    expect(report).toMatchObject({
      tokens: 8,
      primes: 1,
      damage: 2480,
      loops: [
        { number: 1, tokens: 4, complete: true },
        { number: 2, tokens: 2, complete: true },
        { number: 3, tokens: 1, complete: false }
      ],
      stages: [
        { level: 'L4', name: 'Sentinel', tokens: [3, 1, 1], average: 2 },
        { level: 'M1', name: 'Sphinx', tokens: [1, 1, null], average: 1 }
      ],
      average: 3
    })
  })
})
it('infers the repeated sets when the season lineup has not been captured, without promoting a first pass to a clear', () => {
  const rows = [hit({ set: 1 }), hit(), hit({ rarity: 'Mythic', set: 0 })]
  expect(raidReport(rows, []).average).toBeNull()
  const result = raidReport([...rows, hit({ loopIndex: 1 })], [])
  expect(result.stages.map((s) => s.level)).toEqual(['L4', 'M1'])
  expect(result.loops.map((l) => l.complete)).toEqual([true, false])
  expect(result.average).toBe(2)
})
it('keeps same-name players distinct, uses the latest label and does not make a missing comparison a zero', () => {
  const raid = raidReport(
    [
      hit({ displayName: 'Echo', completedOn: '2026-02-02T09:00:00Z' }),
      hit({
        displayName: 'Old',
        completedOn: '2026-02-01T09:00:00Z',
        encounterId: 1
      }),
      hit({ userId: 'member-b', displayName: 'Echo', damageDealt: 90 }),
      hit({ userId: 'member-c', displayName: 'member-c', damageDealt: 11 })
    ],
    ['L4'],
    [{ playerId: 'member-a', avg_vs_guild: 0, total_battles: 2 }]
  )
  expect(raid.players).toEqual([
    { name: 'Echo', tokens: 2, primes: 1, damage: 800, relative: 0 },
    { name: 'Echo', tokens: 1, primes: 0, damage: 90, relative: null },
    { name: 'Unknown', tokens: 1, primes: 0, damage: 11, relative: null }
  ])
})
it('compares main hits, teams and elapsed time to clears without mixing in side damage or timing unfinished stages', () => {
  const heroDetails = JSON.stringify([
    { unitId: 'heroTwo' },
    { unitId: 'heroOne' }
  ])
  const report = raidReport(
    [
      hit({ loopIndex: 1, remainingHp: 1, damageDealt: 700 }),
      hit({
        heroDetails,
        damageDealt: 500,
        startedOn: '2026-02-13T01:20:00Z',
        completedOn: '2026-02-13T01:25:00Z'
      }),
      hit({
        heroDetails,
        damageDealt: 200,
        remainingHp: 500,
        startedOn: '2026-02-13T01:15:00Z',
        completedOn: '2026-02-13T01:19:00Z'
      }),
      hit({
        encounterId: 1,
        Name: 'FixtureBossTwo',
        damageDealt: 2000,
        startedOn: '2026-02-13T01:05:00Z',
        completedOn: '2026-02-13T01:12:00Z'
      })
    ],
    ['L4']
  )
  expect(report.stages[0]).toMatchObject({
    clears: [
      {
        main: 2,
        side: 1,
        median: 350,
        minutes: 20,
        squad: ['heroOne', 'heroTwo'],
        usage: 100
      },
      { main: 1, side: 0, median: 700, minutes: null }
    ],
    median: 350,
    minutes: 20
  })
  expect(report.loops.map((loop) => loop.minutes)).toEqual([20, null])
})
it('opens all bosses for the season and still offers complete and unfinished loops', () => {
  const raid = raidReport(
    [hit(), hit({ loopIndex: 1, remainingHp: 123 })],
    ['L4']
  )
  const board = seasonBoard('Starforge', '42', raid)
  const heatmap = raidPages(board, raid, 'loops')[0]!
  expect(discordText(heatmap)).toContain('1+')
  expect(discordText(heatmap)).toContain('L4 Sentinel')
  const boss = raidPages(board, raid, 'bosses')[0]!
  expect(discordText(boss)).toContain('Overall season')
  expect(discordText(raidPages(board, raid, 'bosses', 1)[0]!)).toContain(
    'Loop 1 · Complete'
  )
  expect(discordText(boss)).toContain('400')
  expect(discordText(raidPages(board, raid, 'bosses', 2)[0]!)).toContain(
    'Loop 2 · Partial'
  )
})

it('labels the repeated sets separately and changes the headline metrics with the view', () => {
  const raid = raidReport(
    [hit(), hit(), hit({ loopIndex: 1, remainingHp: 123 })],
    ['L4']
  )
  const board = seasonBoard('Starforge', '42', raid)
  const heatmap = raidPages(board, raid, 'loops')[0]!
  expect(heatmap.board.period).toBe('Season 42 · L4')
  expect(heatmap.board.stats[0]).toEqual({ label: 'Tokens used', value: '3' })
  expect(heatmap.board.stats[2]).toEqual({ label: 'Avg tokens', value: '2.0' })
  const boss = raidPages(board, raid, 'bosses', 2)[0]!
  expect(boss.board.stats.map((s) => s.value)).toEqual(['1+', '2.0', '—', '—'])
  expect(heatmap.board.rows).toEqual([])
  expect(board.rows).toHaveLength(1)
})

it('breaks out the side bosses actually fought and counts their finishing hits separately from bombs', () => {
  const raid = raidReport(
    [
      hit(),
      hit({ Name: 'Lookout', encounterId: 1, damageDealt: 20 }),
      hit({ Name: 'Lookout', encounterId: 1, damageType: 'Bomb' }),
      hit({ Name: 'FixtureBossTwo', encounterId: 2, remainingHp: 10 })
    ],
    ['L4']
  )
  const clear = raid.stages[0]!.clears[0]!
  expect(clear.sides).toEqual([
    { name: 'Lookout', tokens: 1, median: 20 },
    { name: 'FixtureBossTwo', tokens: 1, median: 400 }
  ])
  const boss = raidPages(
    seasonBoard('Starforge', '42', raid),
    raid,
    'bosses'
  )[0]!
  expect(discordText(boss)).toContain('Lookout')
})
