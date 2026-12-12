import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { LapLedger } from '@/app/components/dashboard-summary/LapLedger'
import type { LapLedgerRow } from '@/app/components/dashboard-summary/model'

afterEach(cleanup)

const rows: LapLedgerRow[] = [
  {
    lap: 1,
    bossesHit: 6,
    bossesInLap: 6,
    totalDamage: 12_000_000,
    tokens: 80,
    damagePerToken: 150_000,
    isCurrent: false
  },
  {
    lap: 2,
    bossesHit: 2,
    bossesInLap: 6,
    totalDamage: null,
    tokens: null,
    damagePerToken: null,
    isCurrent: true
  }
]

describe('LapLedger', () => {
  it('lists laps in order in both the phone cards and the table', () => {
    render(<LapLedger state="ready" rows={rows} season="9" />)
    const cards = screen.getByTestId('datatable-mobile-cards')
    const tableRows = within(screen.getByRole('table')).getAllByRole('row')
    expect(
      within(cards)
        .getAllByText(/^Lap \d$/)
        .map((node) => node.textContent)
    ).toEqual(['Lap 1', 'Lap 2'])
    expect(tableRows[1]).toHaveTextContent('Lap 1')
    expect(tableRows[2]).toHaveTextContent('Lap 2')
  })

  it('marks only the current lap and exposes progress with an accessible name', () => {
    render(<LapLedger state="ready" rows={rows} season="9" />)
    expect(screen.getAllByText('Current')).toHaveLength(2) // card + table row
    expect(
      screen.getAllByRole('progressbar', { name: /Lap 2/ }).length
    ).toBeGreaterThan(0)
  })

  it('says Not recorded for missing figures and never shows a zero for them', () => {
    render(<LapLedger state="ready" rows={rows} season="9" />)
    const lapTwo = within(screen.getByRole('table')).getAllByRole('row')[2]!
    expect(within(lapTwo).getAllByText('Not recorded')).toHaveLength(3)
    expect(lapTwo).not.toHaveTextContent(/\b0\b/)
  })

  it('labels the last lap of a past season as last, not current', () => {
    render(
      <LapLedger state="ready" rows={rows} season="9" isLatestSeason={false} />
    )
    expect(screen.queryByText('Current')).toBeNull()
    expect(screen.getAllByText('Last lap').length).toBeGreaterThan(0)
  })

  it('keeps loading, empty and unavailable states distinct', () => {
    const { rerender } = render(
      <LapLedger state="loading" rows={[]} season="9" />
    )
    expect(
      screen.getByRole('status', { name: 'Loading lap ledger' })
    ).toBeVisible()
    expect(screen.queryByText('No laps recorded yet')).toBeNull()

    rerender(<LapLedger state="ready" rows={[]} season="9" />)
    expect(screen.getByText('No laps recorded yet')).toBeVisible()
    expect(screen.queryByText('Lap ledger unavailable')).toBeNull()

    rerender(<LapLedger state="unavailable" rows={rows} season="9" />)
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Lap ledger unavailable'
    )
    expect(screen.queryByText('No laps recorded yet')).toBeNull()
    expect(screen.queryByRole('table')).toBeNull()
  })

  it('never divides a fixed damage total by tokens from a different selection', () => {
    render(
      <LapLedger state="ready" rows={rows} season="9" rarities={['Mythic']} />
    )
    expect(screen.getByText(/Per-token damage requires/)).toBeVisible()
    expect(screen.queryByText('150k')).toBeNull()
    expect(screen.queryByText('Per token')).toBeNull()
    expect(screen.getAllByText('80')).toHaveLength(2)
  })

  it('names the rarities the token figures cover', () => {
    render(
      <LapLedger
        state="ready"
        rows={rows}
        season="9"
        rarities={['Legendary', 'Mythic']}
      />
    )
    expect(
      screen.getByText(/tokens counted for Legendary, Mythic/)
    ).toBeInTheDocument()
  })
})
