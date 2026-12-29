import { vi } from 'vitest'
import {
  createTeamHash,
  formatLeaderboardTimestamp,
  formatTeam,
  getSortedBossKeys,
  indexLeaderboards,
  topFive,
  type LeaderboardBattleRow
} from '../../../supabase/functions/update-discord-leaderboards/leaderboard-helpers.ts'

describe('leaderboard helpers', () => {
  it('builds a stable team hash independent of hero order', () => {
    const first = createTeamHash(
      JSON.stringify([{ unitId: 'b' }, { unitId: 'a' }]),
      JSON.stringify({ unitId: 'mow' })
    )
    const second = createTeamHash(
      JSON.stringify([{ unitId: 'a' }, { unitId: 'b' }]),
      JSON.stringify({ unitId: 'mow' })
    )
    expect(first).toBe('heroes:a,b_mow:mow')
    expect(second).toBe(first)
  })

  it('keeps the highest hit for each stable player and team', () => {
    const battles: LeaderboardBattleRow[] = [
      {
        Guild: 'ABC',
        cluster_code: 'ONE',
        set: 0,
        rarity: 'Legendary',
        encounterIndex: 0,
        userId: 'player-1',
        heroDetails: '[]',
        damageDealt: 100
      },
      {
        Guild: 'ABC',
        cluster_code: 'ONE',
        set: 0,
        rarity: 'Legendary',
        encounterIndex: 0,
        userId: 'player-1',
        heroDetails: '[]',
        damageDealt: 250
      },
      {
        Guild: 'OTHER',
        cluster_code: 'TWO',
        set: 0,
        rarity: 'Legendary',
        encounterIndex: 0,
        userId: 'player-2',
        damageDealt: 999
      }
    ]

    const grouped = indexLeaderboards(
      battles,
      ['ABC'],
      'ONE',
      new Map()
    ).guilds.get('ABC')!
    expect([...grouped.keys()]).toEqual(['L1_Main'])
    expect([...grouped.get('L1_Main')!.values()]).toHaveLength(1)
    expect([...grouped.get('L1_Main')!.values()][0]?.damageDealt).toBe(250)
  })

  it('orders legendary before mythic and main before primes', () => {
    const groups = new Map([
      ['M1_Main', new Map()],
      ['L2_Prime2', new Map()],
      ['L2_Main', new Map()],
      ['L1_Prime1', new Map()]
    ])
    expect(getSortedBossKeys(groups)).toEqual([
      'L1_Prime1',
      'L2_Main',
      'L2_Prime2',
      'M1_Main'
    ])
  })

  it('formats teams and UTC timestamps for Discord', () => {
    const emojis = new Map([
      ['a', ':a:'],
      ['b', ':b:'],
      ['mow', ':mow:']
    ])
    expect(
      formatTeam(
        JSON.stringify([{ unitId: 'b' }, { unitId: 'a' }]),
        JSON.stringify({ unitId: 'mow' }),
        emojis
      )
    ).toBe(':a: :b: & :mow:')
    expect(formatLeaderboardTimestamp('2026-08-18T07:05:00Z')).toBe(
      '07:05 on 2026/08/18'
    )
  })
})

it('matches separate stable rankings for overlapping guilds in one pass', () => {
  const heroes = '[{"name":"b"},{"unitId":"a"}]'
  const machine = '{"name":"m"}'
  const emoji = new Map([['a', ':a:']])
  const rows = Array.from({ length: 240 }, (_, i) => ({
    Guild: ['A', 'AB', 'C'][i % 3]!,
    cluster_code: 'ONE',
    displayName: 'Alias ' + i,
    userId: 'p' + (i % 17),
    damageDealt: i % 7,
    heroDetails: heroes,
    machineOfWarDetails: machine
  }))
  const scopes = ['A', 'AB', null]
  let visits = 0
  const baseline = scopes.map((guild) => {
    const players = new Map<string, (typeof rows)[number]>()
    for (const row of rows) {
      visits++
      if (guild && row.Guild !== guild) continue
      if ((players.get(row.userId)?.damageDealt ?? -1) < row.damageDealt)
        players.set(row.userId, row)
    }
    return [...players.values()]
      .sort((a, b) => b.damageDealt - a.damageDealt)
      .slice(0, 5)
      .map((r) => r.displayName)
  })
  expect(visits).toBe(720)
  let reads = 0
  const counted = new Proxy(rows, {
    get(target, key, receiver) {
      if (typeof key === 'string' && /^\d+$/.test(key)) reads++
      return Reflect.get(target, key, receiver)
    }
  })
  const parse = vi.spyOn(JSON, 'parse')
  try {
    const boards = indexLeaderboards(counted, ['A', 'AB'], 'ONE', emoji)
    const actual = scopes.map((g) => {
      const board = g ? boards.guilds.get(g)! : boards.cluster
      return topFive(board.get('L1_Main')!).map((hit) => {
        expect(boards.team(hit)).toBe(':a: b & m')
        return hit.displayName
      })
    })
    expect(actual).toEqual(baseline)
    expect(reads).toBe(240)
    expect(
      parse.mock.calls.filter(([raw]) => raw === heroes || raw === machine)
    ).toHaveLength(2)
  } finally {
    parse.mockRestore()
  }
})

it('isolates independent guilds and retains fallback names and malformed teams', () => {
  const row = {
    Guild: 'A',
    displayName: ' Name ',
    heroDetails: '{',
    damageDealt: 10
  }
  const boards = indexLeaderboards(
    [
      row,
      { ...row, displayName: 'name' },
      { ...row, Guild: 'B' },
      { ...row, cluster_code: 'ONE', damageDealt: 99 }
    ],
    ['A', 'B'],
    null,
    new Map()
  )
  for (const board of boards.guilds.values()) {
    const hits = topFive(board.get('L1_Main')!)
    expect(hits).toHaveLength(1)
    expect(hits[0]).toMatchObject({ displayName: ' Name ', damageDealt: 10 })
    expect(boards.team(hits[0]!)).toBe('No team data')
  }
  expect(boards.cluster.size).toBe(0)
})
