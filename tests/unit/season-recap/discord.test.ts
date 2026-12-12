import { expect, it } from 'vitest'
import {
  discordText,
  pagesFor,
  withNames
} from '@/app/components/season-recap/pages'
import { usageBoard } from '@/app/components/season-recap/raid-boards'

const players = Array.from({ length: 30 }, (_, i) => ({
  userId: 'secret-' + i,
  displayName: 'Indigo ' + (i + 1),
  totalTokens: 20,
  bossTokens: 16,
  primeTokens: 4
}))

it('fits a typical roster in one PNG and one Discord message, with no raw keys or stray mentions', () => {
  const roster = players.map((p, i) =>
    i ? p : { ...p, displayName: '**Nova**\n@everyone <@1234>' }
  )
  const pages = pagesFor(usageBoard('Sky @here', '44', [], roster))
  expect(pages).toHaveLength(1)
  const text = discordText(pages[0]!)
  expect(text).toContain('Indigo 30')
  expect(text).toContain('Tokens used')
  expect(text).toContain('Nova')
  expect(text).not.toMatch(/@|\*\*Nova|secret-/)
  expect(text.length).toBeLessThanOrEqual(2000)
})
it('keeps long names in the image, shortens text on row boundaries and can mask names before either export', () => {
  const board = usageBoard(
    'Starforge',
    '42',
    [],
    players.map((p) => ({ ...p, displayName: 'A'.repeat(95) + p.displayName }))
  )
  const message = discordText(pagesFor(board)[0]!)
  expect(message.length).toBeLessThanOrEqual(2000)
  expect(message).toMatch(/more in the image/)
  expect(message.match(/```/g)).toHaveLength(2)
  const hidden = withNames(board, true)
  expect(JSON.stringify(hidden)).not.toContain('Indigo')
  expect(discordText(pagesFor(hidden)[0]!)).toContain('Member 30')
  expect(board.rows[0]?.name).toContain('Indigo 1')
})
it('keeps continuous rank numbers across oversized rosters and rejects an empty report', () => {
  const board = usageBoard('Starforge', '42', [], players.concat(players))
  const parts = pagesFor(board)
  expect(parts.map((p) => p.offset)).toEqual([0, 30])
  expect(discordText(parts[1]!)).toContain('Members 31–60 of 60')
  expect(pagesFor({ ...board, rows: [] })).toEqual([])
})

it('keeps the key numbers and all normal members when a wide table needs to collapse for Discord', () => {
  const board = usageBoard('Starforge', '42', [], players)
  board.columns = [
    'Tokens',
    'Wins',
    'Attack',
    'Bonus',
    'Penalties',
    'Misc',
    'Points'
  ]
  board.rows.forEach((r, i) => {
    r.name = 'The Azure Knight ' + (i + 1)
    r.values = ['39', '34', '540', '10', '−1', '15', '564']
  })
  const text = discordText(pagesFor(board)[0]!)
  expect(text).toContain('The Azure Knight 30')
  expect(text).toMatch(/Member +Tokens +Points +vs avg/)
  expect(text.length).toBeLessThanOrEqual(2000)
})
