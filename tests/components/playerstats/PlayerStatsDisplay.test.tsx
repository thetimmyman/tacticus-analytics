import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, it, expect, vi } from 'vitest'
import type { ComponentProps } from 'react'
import { PlayerStatsDisplay } from '@/app/components/playerstats/PlayerStatsDisplay'
vi.mock('@/app/components/playerstats/OverviewTab', () => ({
  PlayerOverview: () => <p>Current performance</p>,
  HistoricalPerformanceSection: () => <p>History data</p>
}))
vi.mock('@/app/components/playerstats/DamageTrendsChart', () => ({
  DamageTrendsChart: () => null
}))
vi.mock('@/app/components/playerstats/ProfileTab', () => ({
  ProfileTab: () => null
}))
vi.mock('@/app/components/playerstats/RaidTeamsTab', () => ({
  RaidTeamsTab: () => null
}))
afterEach(cleanup)
const base = {
  playerStats: {},
  tokenAvailability: null,
  assignments: null,
  playerMapping: null,
  playerName: 'Example Atlas',
  guildName: 'Example Alliance',
  resolvedGuildCode: 'EXAMPLE',
  selectedSeason: '112',
  userRole: 'member',
  clusterCode: 'EX',
  historicalPerformanceData: null
} as ComponentProps<typeof PlayerStatsDisplay>
it('distinguishes a pending history request from a player with no history', async () => {
  const user = userEvent.setup()
  const { rerender } = render(
    <PlayerStatsDisplay {...base} historyStatus="loading" />
  )
  await user.click(screen.getByRole('tab', { name: 'Seasons' }))
  expect(screen.getByRole('tabpanel', { name: 'Seasons' })).toHaveTextContent(
    'Loading season history'
  )
  rerender(<PlayerStatsDisplay {...base} historyStatus="success" />)
  expect(screen.getByRole('tabpanel', { name: 'Seasons' })).toHaveTextContent(
    'No season history'
  )
  expect(screen.queryByText(/Loading season history/)).toBeNull()
})
it('offers a scoped retry for unavailable history and keeps the overview accessible', async () => {
  const retry = vi.fn()
  const user = userEvent.setup()
  render(
    <PlayerStatsDisplay {...base} historyStatus="error" retryHistory={retry} />
  )
  await user.click(screen.getByRole('tab', { name: 'Seasons' }))
  await user.click(screen.getByRole('button', { name: 'Retry history' }))
  expect(retry).toHaveBeenCalledOnce()
  await user.click(screen.getByRole('tab', { name: 'Overview' }))
  expect(screen.getByText('Current performance')).toBeVisible()
})
