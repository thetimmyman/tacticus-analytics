import { afterEach, expect, it, vi } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { PlayerRankingPanel } from '@/app/(dashboard)/wars/_components/PlayerRankingPanel'
import { metricsReads } from '../../../.storybook/fixtures/war-metrics'
import type { WarRow } from '@/app/(dashboard)/wars/_components/war-analytics-types'

vi.mock('@/app/hooks/useMemberLabels', () => ({
  useMemberLabels: () => ({
    labelFor: (value: string | null) => value ?? 'Unknown'
  })
}))
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const period = (season: number): WarRow[] =>
  Array.from({ length: 6 }, (_, i) => ({
    war_id: 'example-war-' + (i + (17 - season) * 6),
    opponent_guild_name: 'Opponent ' + i,
    war_result: 'win',
    guild_score: 36000,
    opponent_score: 30000,
    war_season: season,
    battlefield_level: 4,
    war_start_date: null,
    war_end_date: null
  }))
it('reloads equal-sized seasons and names the excluded matches', async () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } }
  })
  const read = metricsReads('recent')
  const calls: number[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body))
      calls.push(body.warSeason)
      return Promise.resolve(
        read(new URL(url, 'https://example.org'), 'POST', body)
      )
    })
  )
  const show = (season: number) => (
    <QueryClientProvider client={client}>
      <PlayerRankingPanel
        guildCode="TEST"
        wars={period(season)}
        range={`season:${season}`}
      />
    </QueryClientProvider>
  )
  const { rerender } = render(show(17))
  await screen.findAllByText('Example 01')
  expect(screen.getByText(/Opponent 5/)).toBeVisible()
  rerender(show(16))
  await screen.findAllByText('Past Example 01')
  expect(calls).toEqual([17, 16])
  expect(screen.queryByText('Example 01')).toBeNull()
})
it('withholds stale rankings when a different match list comes back', async () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } }
  })
  const read = metricsReads('recent')
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string) =>
      Promise.resolve(
        read(new URL(url, 'https://example.org'), 'POST', { warSeason: 17 })
      )
    )
  )
  render(
    <QueryClientProvider client={client}>
      <PlayerRankingPanel
        guildCode="TEST"
        wars={period(16)}
        range="season:16"
      />
    </QueryClientProvider>
  )
  expect(await screen.findByRole('alert')).toHaveTextContent(/changed/i)
  expect(screen.queryByRole('table')).toBeNull()
})
