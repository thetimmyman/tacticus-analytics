import { describe, expect, it, vi } from 'vitest'
import { render, screen, within, fireEvent } from '@testing-library/react'
import type { PlayerTokens } from '@/app/components/token-usage/types'
import HistoricalChart from '@/app/components/token-usage/HistoricalChart'
import BurnedTokensChart from '@/app/components/token-usage/BurnedTokensChart'
import RarityDistributionChart from '@/app/components/token-usage/RarityDistributionChart'
import { createEmptyTokensByRarity } from '@/app/components/token-usage/utils'
vi.mock('@/app/components/ui/PlayerLink', () => ({
  PlayerLink: ({
    playerName,
    season,
    guild
  }: {
    playerName: string
    season: string
    guild: string
  }) => <a href={'/' + guild + '/' + season}>{playerName}</a>
}))
const player = (
  name: string,
  extra: Partial<PlayerTokens> = {}
): PlayerTokens => ({
  userId: name,
  displayName: name,
  totalTokens: 7,
  bossTokens: 7,
  primeTokens: 0,
  avgTokensPerLoop: 1,
  efficiency: 2000,
  tokensByRarity: { ...createEmptyTokensByRarity(), epic: 7 },
  ...extra
})
describe('Usage breakdowns', () => {
  it('shows exact signed differences for eligible members and keeps links in season', () => {
    render(
      <HistoricalChart
        players={[
          player('Alpha', { historicalAvg: 8.2 }),
          player('Bravo', { historicalAvg: 4.2 }),
          player('Echo')
        ]}
        season="104"
        guild="EXAMPLE"
      />
    )
    expect(screen.getByRole('link', { name: 'Alpha' })).toHaveAttribute(
      'href',
      '/EXAMPLE/104'
    )
    expect(screen.getByRole('row', { name: /Alpha/ })).toHaveTextContent('−1.2')
    expect(screen.getByRole('row', { name: /Bravo/ })).toHaveTextContent('+2.8')
    expect(screen.queryByText('Echo')).not.toBeInTheDocument()
  })
  it('distinguishes no readings from a measured on-pace roster', () => {
    const { rerender } = render(
      <BurnedTokensChart players={[player('Unknown')]} />
    )
    expect(screen.getByText(/No pace data/)).toBeInTheDocument()
    rerender(
      <BurnedTokensChart
        players={[player('Known', { burnedTokensUsage: 0 })]}
      />
    )
    expect(
      screen.getByText(/All measured players are on pace/)
    ).toBeInTheDocument()
  })
  it('retains the full list and exact counts when expanding pace results', () => {
    render(
      <BurnedTokensChart
        players={Array.from({ length: 12 }, (_, i) =>
          player('Example ' + i, { burnedTokensUsage: i + 1 })
        )}
      />
    )
    expect(screen.getByRole('link', { name: 'Example 11' })).toBeVisible()
    expect(
      screen.queryByRole('link', { name: 'Example 0' })
    ).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Show all 12/ }))
    expect(screen.getByRole('link', { name: 'Example 0' })).toBeVisible()
  })
  it('limits the legend to the selected rarities even when some have zero battles', () => {
    render(
      <RarityDistributionChart
        players={[player('Unknown')]}
        rarities={['Epic', 'Rare']}
      />
    )
    const row = within(screen.getByText('Epic').closest('li')!)
    expect(row.getByText('7')).toBeVisible()
    expect(row.getByText('100%')).toBeVisible()
    expect(screen.getByText('Rare')).toBeVisible()
    expect(screen.queryByText('Legendary')).not.toBeInTheDocument()
  })
})
