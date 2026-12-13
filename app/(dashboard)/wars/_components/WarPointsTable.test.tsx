import { describe, it, expect } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { WarPointsTable } from '@/app/(dashboard)/wars/_components/WarPointsTable'
import type { WarPointsRow } from '@/app/(dashboard)/wars/_components/_hooks/useWarAnalyticsData'

const row = (patch: Partial<WarPointsRow> = {}): WarPointsRow => ({
  playerId: 'p1',
  player: 'Guilliman',
  wars: 1,
  attempts: 10,
  total: 42,
  atk: 30,
  buf: 4,
  bon: 10,
  tok: -2,
  suc: 8,
  cnt16: 3,
  cnt14: 2,
  cnt12: 1,
  cnt11: 0,
  cln: 2,
  failN: 1,
  failM: 0,
  ...patch
})

describe('WarPointsTable', () => {
  it('renders headers in order and the first row', () => {
    render(
      <WarPointsTable
        warPoints={{ players: [row()], chartMax: 42, totalAttempts: 10 }}
        deselectedCount={0}
        warsCount={1}
      />
    )

    const table = screen.getByRole('table')
    const headerCells = within(table)
      .getAllByRole('columnheader')
      .map((th) => th.textContent)
    expect(headerCells).toEqual([
      'Player',
      'Points',
      'Attacks',
      'Wins',
      'Attack pts',
      'Buff',
      'Bonus',
      'Penalty'
    ])
    const body = within(within(table).getAllByRole('row')[1]!)
    const player = body.getByRole('rowheader')
    expect(player.textContent).toContain('Guilliman')
    const bar = player.querySelector('[data-score-bar]') as HTMLElement
    expect(bar.style.width).toBe('100%')
    const cells = body.getAllByRole('cell')
    expect(cells[0]?.textContent).toContain('42')
    expect(cells.slice(1).map((td) => td.textContent)).toEqual([
      '10',
      '8',
      '30',
      '+4',
      '+10',
      '-2'
    ])
    fireEvent.click(body.getByRole('button', { name: /Score details/ }))
    const dialog = within(screen.getByRole('dialog'))
    for (const label of [
      'No units lost',
      'One lost',
      'Two lost',
      'Three or more lost',
      'Cleanups',
      'Without Medicae',
      'With Medicae'
    ])
      expect(dialog.getByText(label)).toBeTruthy()
    fireEvent.click(dialog.getByRole('button', { name: 'Done' }))
    expect(screen.queryByRole('dialog')).toBeNull()
  })
  it('shows a negative total with a valid bar and the sign intact', () => {
    render(
      <WarPointsTable
        warPoints={{
          players: [row({ total: -8 })],
          chartMax: 0,
          totalAttempts: 1
        }}
        deselectedCount={0}
        warsCount={1}
      />
    )
    const table = within(screen.getByRole('table'))
    const bar = table
      .getByRole('rowheader')
      .querySelector('[data-score-bar]') as HTMLElement
    expect(bar.style.width).toBe('100%')
    expect(
      table.getByRole('button', { name: /Score details/ }).textContent
    ).toContain('-8')
  })

  it('has no sort controls — every column is static', () => {
    render(
      <WarPointsTable
        warPoints={{ players: [row()], chartMax: 42, totalAttempts: 10 }}
        deselectedCount={0}
        warsCount={1}
      />
    )
    expect(screen.queryAllByRole('button', { name: /Sort/ })).toHaveLength(0)
  })

  it('renders the empty state when there are no players', () => {
    render(
      <WarPointsTable
        warPoints={{ players: [], chartMax: 0, totalAttempts: 0 }}
        deselectedCount={0}
        warsCount={0}
      />
    )
    // Outside the tests directory's jest-dom types.
    expect(screen.getByText('No completed guild attacks yet.')).toBeTruthy()
  })
})
