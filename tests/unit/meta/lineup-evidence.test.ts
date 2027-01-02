import { describe, expect, it } from 'vitest'
import {
  comparableSeasons,
  compareLineups,
  type EvidenceRow
} from '@/app/lib/meta/lineup-evidence'

const row = (
  team: string,
  typical: number | null,
  extra: Partial<EvidenceRow> = {}
): EvidenceRow => ({
  team_hash: team,
  team_composition: `${team}1, ${team}2, ${team}3, ${team}4, ${team}5 + Mow`,
  meta_team: null,
  season: '10',
  attack_count: 60,
  damage_avg: 500,
  damage_p90: 900,
  runs: 60,
  kills: 1,
  weak_runs: 2,
  players: 30,
  guilds: 5,
  run_p10: 200,
  run_p25: 300,
  run_median: 500,
  run_mean: 510,
  power_median: 1000,
  reference_power: 1000,
  power_slope: 1,
  typical_damage: typical,
  typical_low: typical && typical * 0.95,
  typical_high: typical && typical / 0.95,
  ...extra
})
const order = (rows: EvidenceRow[]) =>
  compareLineups(rows).lineups.map((lineup) => [
    lineup.team_hash,
    lineup.evidence.standing
  ])

describe('compareLineups', () => {
  it('ranks on typical damage, not on the best runs', () => {
    expect(
      order([
        row('Flashy', 700, { damage_p90: 9_000_000 }),
        row('Steady', 1000)
      ])
    ).toEqual([
      ['Steady', 'best'],
      ['Flashy', 'behind']
    ])
  })

  it('says so when the data cannot separate two lineups', () => {
    expect(order([row('A', 1000), row('B', 970)])[1]).toEqual(['B', 'even'])
  })

  it('never ranks a lineup of under ten players, nor shows their number', () => {
    const { lineups } = compareLineups([
      row('Rare', 5000, { players: 9, guilds: 1 }),
      row('Known', 1000)
    ])
    expect(lineups.map((l) => l.team_hash)).toEqual(['Known', 'Rare'])
    expect(lineups[1]!.evidence).toMatchObject({
      standing: 'few',
      typical: null,
      share: null,
      players: null,
      guilds: null
    })
    expect(lineups[1]!.planning_damage).toBe(1000)
  })

  it('keeps rows without evidence, unranked', () => {
    const bare = row('Old', null, { players: null, runs: null })
    const { lineups } = compareLineups([bare])
    expect(lineups[0]!.evidence).toMatchObject({ standing: 'few', runs: 60 })
    expect(lineups[0]!.planning_damage).toBe(500)
  })

  it('breaks exact ties the same way whatever the input order', () => {
    const rows = [row('B', 1000), row('A', 1000), row('C', 1000)]
    expect(order(rows)).toEqual(order([...rows].reverse()))
  })

  it('weights seasons equally, however many battles each has', () => {
    const { lineups } = compareLineups([
      row('A', 1000, { runs: 5000 }),
      row('A', 4000, { season: '5', runs: 10 })
    ])
    expect(lineups[0]!.evidence.typical).toBe(2000)
    expect(lineups[0]!.evidence).toMatchObject({
      runs: 5010,
      seasons: ['10', '5'],
      changed: true
    })
  })

  it('brings an older season to the newest hero power', () => {
    const { lineups } = compareLineups([
      row('A', 1000),
      row('A', 500, { season: '5', reference_power: 500 })
    ])
    expect(lineups[0]!.evidence).toMatchObject({
      typical: 1000,
      changed: false
    })
  })

  it('does not hold a general rise in damage against an older lineup', () => {
    const old = { season: '5' }
    const { lineups } = compareLineups([
      ...['A', 'B', 'C'].flatMap((team, i) => [
        row(team, 1000 - i * 200),
        row(team, (1000 - i * 200) / 2, old)
      ]),
      row('Gone', 550, old)
    ])
    expect(lineups[0]!.team_hash).toBe('Gone')
    expect(lineups[0]!.evidence).toMatchObject({
      typical: 1100,
      seasons: ['5']
    })
  })

  it('finds one-unit swaps and a genuinely different team', () => {
    const team = (team_composition: string) => ({ team_composition })
    const result = compareLineups([
      row('Best', 1000, team('A, B, C, D, E + M')),
      row('Hero', 900, team('A, B, C, D, F + M')),
      row('Mow', 800, team('A, B, C, D, E + N')),
      row('Two', 700, team('A, B, C, D, F + N')),
      row('Other', 600, team('A, B, X, Y, Z + M')),
      row('Later', 500, team('V, W, X, Y, Z + M'))
    ])
    expect(result.swaps).toEqual([
      {
        team_hash: 'Hero',
        out: 'E',
        in: 'F',
        change: expect.closeTo(-0.1),
        clear: true
      },
      {
        team_hash: 'Mow',
        out: 'M',
        in: 'N',
        change: expect.closeTo(-0.2),
        clear: true
      }
    ])
    expect(result.alternative).toBe('Other')
  })

  it('has an answer for a fight without battles', () => {
    expect(compareLineups([])).toMatchObject({ lineups: [], alternative: null })
  })
})

describe('comparableSeasons', () => {
  const fight = (boardId: string, set = 2) => ({
    encounters: [
      { bossType: 'Boss', boardId, rarityIndex: 5, set, encounterIndex: 0 },
      { bossType: 'Boss', boardId, rarityIndex: 3, set, encounterIndex: 0 }
    ]
  })
  const lineups: Record<number, ReturnType<typeof fight>> = {
    20: fight('map_04'),
    19: fight('map_01'),
    18: fight('map_04', 1),
    17: fight('map_04'),
    ...Object.fromEntries([9, 8, 7, 6, 5].map((s) => [s, fight('map_04')]))
  }
  const of = (season: number) => lineups[season] ?? null

  it('joins the same stage and map only, at most five seasons', () => {
    expect([...comparableSeasons(20, of, 1)]).toEqual([
      ['Boss|M3|0', { map: 'map_04', seasons: ['20', '17', '9', '8', '7'] }]
    ])
  })

  it('never looks at later seasons, or joins fights of unknown maps', () => {
    expect(comparableSeasons(17, of, 10).get('Boss|M3|0')?.seasons).toEqual([
      '17'
    ])
    expect(comparableSeasons(16, of, 1).size).toBe(0)
  })
})
