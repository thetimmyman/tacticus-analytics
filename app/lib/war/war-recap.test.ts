import { expect, it } from 'vitest'
import { warRange } from '@/app/lib/war/war-range'

const wars = [21, 21, 20, 20, 20, 20, 20, 20, 19, null].map(
  (war_season, index) => ({ war_season, war_id: String(index) })
)

it('offers a whole recorded war season as well as the most recent completed matches', () => {
  expect(warRange(wars, 'season:20')).toEqual({
    seasons: [21, 20, 19],
    wars: wars.slice(2, 8)
  })
  expect(warRange(wars, '6').wars).toEqual(wars.slice(0, 6))
  expect(warRange(wars, 'all').wars).toEqual(wars)
  expect(warRange(wars, 'season:22').wars).toEqual([])
})
import { warBoard } from '@/app/lib/war/war-recap'

it('uses only the included wars, treats tokens as attacks and compares points per attack with the weighted guild rate', () => {
  const board = warBoard(
    'Starforge',
    [
      { ...wars[0]!, war_result: 'win' },
      { ...wars[1]!, war_result: 'loss' }
    ],
    3,
    [
      {
        player: 'Opal',
        playerId: 'member-a',
        attempts: 10,
        suc: 9,
        total: 60,
        atk: 50,
        buf: 5,
        bon: 5,
        tok: 0
      },
      {
        player: 'Quartz',
        playerId: 'member-b',
        attempts: 5,
        suc: 3,
        total: 15,
        atk: 20,
        buf: 0,
        bon: 0,
        tok: -5
      },
      {
        player: 'member-c',
        playerId: 'member-c',
        attempts: 0,
        suc: 0,
        total: 0,
        atk: 0,
        buf: 0,
        bon: 0,
        tok: 0
      }
    ]
  )
  expect(board.period).toBe('Season 21 · 2 of 3 wars')
  expect(board.stats.map((s) => s.value)).toEqual([
    '1W 1L 0D',
    '15',
    '75',
    '5.00'
  ])
  expect(board.rows.map((r) => [r.name, r.relative])).toEqual([
    ['Opal', 20],
    ['Quartz', -40],
    ['Unknown', null]
  ])
  expect(board.rows[1]?.values).toEqual(['5', '3', '20', '0', '0', '−5', '15'])
  expect(JSON.stringify(board)).not.toContain('member-')
})
