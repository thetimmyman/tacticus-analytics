import { expect, it } from 'vitest'
import { warBoard } from '@/app/lib/war/war-recap'
import {
  pagesFor,
  withNames,
  discordText
} from '@/app/components/season-recap/pages'
it('ranks war points per token by the signed comparison before masking either export', () => {
  const row = (player: string, used: number, points: number) => ({
    playerId: 'fixture-' + player,
    player,
    attempts: used,
    suc: used,
    atk: points,
    buf: 0,
    bon: 0,
    tok: 0,
    total: points
  })
  const input = [
    row('FixtureVolume', 8, 40),
    row('FixtureInactive', 0, 0),
    row('FixtureHighRate', 2, 20)
  ]
  const board = warBoard(
    'Starforge',
    [{ war_result: 'win', war_season: 9 }],
    1,
    input
  )
  expect(board.rows.map((row) => row.name)).toEqual([
    'FixtureHighRate',
    'FixtureVolume',
    'FixtureInactive'
  ])
  expect(board.rows[0]?.relative).toBeCloseTo(66.667)
  expect(board.rows.at(-1)?.relative).toBeNull()
  expect(input[0]?.player).toBe('FixtureVolume')
  const page = pagesFor(withNames(board, true))[0]!
  expect(page.board.rows[0]?.values[0]).toBe('2')
  expect(discordText(page)).toMatch(/Member 1.*\+66\.7%/)
  expect(discordText(page)).not.toMatch(
    /FixtureHighRate|FixtureVolume|FixtureInactive/
  )
})
