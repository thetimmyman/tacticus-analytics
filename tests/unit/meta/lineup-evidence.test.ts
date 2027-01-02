import { describe, expect, it } from 'vitest'
import {
  comparableSeasons,
  rankLineups,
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
  rankLineups(rows).lineups.map((lineup) => [
    lineup.team_hash,
    lineup.evidence.standing
  ])

describe('rankLineups', () => {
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

  it('calls two identical results even, without any spread', () => {
    const same = { typical_low: 1000, typical_high: 1000 }
    expect(
      order([
        { ...row('A', 1000), ...same },
        { ...row('B', 1000), ...same }
      ])
    ).toEqual([
      ['A', 'best'],
      ['B', 'even']
    ])
  })

  it('never ranks a lineup of under ten players, nor shows their number', () => {
    const { lineups } = rankLineups([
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
    const { lineups } = rankLineups([bare])
    expect(lineups[0]!.evidence).toMatchObject({ standing: 'few', runs: 60 })
    expect(lineups[0]!.planning_damage).toBe(500)
  })

  it('breaks exact ties the same way whatever the input order', () => {
    const rows = [row('B', 1000), row('A', 1000), row('C', 1000)]
    expect(order(rows)).toEqual(order([...rows].reverse()))
  })

  it('weights seasons equally, however many battles each has', () => {
    const { lineups } = rankLineups([
      ...['B', 'C', 'D'].flatMap((team) => [
        row(team, 500),
        row(team, 500, { season: '5' })
      ]),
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

  it('does not let one weak player make a far worse lineup look equal', () => {
    for (const typical_low of [0, 1, 9_000])
      expect(
        order([
          row('Good', 1_000_000, { players: 200 }),
          row('Bad', 300_000, {
            players: 10,
            typical_low,
            typical_high: 400_000
          })
        ])[1]
      ).toEqual(['Bad', 'behind'])
  })

  it('keeps its answer when a new season has only just begun', () => {
    const earlier = ['101', '102'].flatMap((season) => {
      const lift = season === '101' ? 1.5 : 1
      return ['A', 'B', 'C', 'D'].map((team, i) =>
        row(team, lift * (1_000_000 - i * 150_000), { season })
      )
    })
    earlier.push(row('X', 1_200_000, { season: '101' }))
    const before = rankLineups(earlier)
    const after = rankLineups([
      ...earlier,
      row('A', null, { season: '103', players: 3 })
    ])
    const early = rankLineups([...earlier, row('D', 2e6, { season: '103' })])
    for (const result of [after, early])
      expect(
        result.lineups.map((l) => [l.team_hash, l.evidence.typical])
      ).toEqual(before.lineups.map((l) => [l.team_hash, l.evidence.typical]))
    expect(before.lineups.find((l) => l.team_hash === 'X')).toMatchObject({
      evidence: { typical: 800_000, standing: 'behind' }
    })
    expect(early.seasons).toEqual(['102', '101'])
  })

  it('leaves out a season it cannot level', () => {
    const { lineups, seasons } = rankLineups([
      row('A', 1000),
      row('B', 900),
      row('A', 9000, { season: '5' })
    ])
    expect(seasons).toEqual(['10'])
    expect(lineups[0]!.evidence.typical).toBe(1000)
  })

  it('brings an older season to the newest hero power', () => {
    const { lineups } = rankLineups(
      ['A', 'B', 'C'].flatMap((team, i) => [
        row(team, 1000 - i * 100),
        row(team, 500 - i * 50, { season: '5', reference_power: 500 })
      ])
    )
    expect(lineups[0]!.evidence).toMatchObject({
      typical: 1000,
      changed: false
    })
  })

  it('does not hold a general rise in damage against an older lineup', () => {
    const old = { season: '5' }
    const { lineups } = rankLineups([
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
    const result = rankLineups([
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
    expect(rankLineups([])).toMatchObject({ lineups: [], alternative: null })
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
