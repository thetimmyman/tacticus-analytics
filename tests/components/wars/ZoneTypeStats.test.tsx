import { afterEach, expect, it, vi } from 'vitest'
import {
  render,
  screen,
  fireEvent,
  cleanup,
  waitFor
} from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import ZoneTypeStats from '@/app/(dashboard)/wars/metrics/ZoneTypeStats'
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

it('compares tracked zone types on their own period without inventing attempts or assignments', async () => {
  const read = vi.fn().mockImplementation(async () =>
    Response.json({
      maps: [
        {
          zone_type: 'Trenches1',
          offense_attacks: 0,
          offense_wins: 0,
          offense_win_rate: 0,
          offense_avg_score: 0,
          defense_attacks: 2,
          defense_holds: 1,
          defense_hold_rate: 50,
          defense_avg_conceded: 340.5
        }
      ]
    })
  )
  vi.stubGlobal('fetch', read)
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } }
  })
  render(
    <QueryClientProvider client={client}>
      <ZoneTypeStats guildCode="TEST" />
    </QueryClientProvider>
  )
  await screen.findByText('No attempts')
  expect(screen.getByText('50% held')).toBeVisible()
  expect(screen.queryByText(/No assignment/)).toBeNull()
  fireEvent.click(
    screen.getByRole('button', { name: 'View Left Frontline terrain' })
  )
  expect(screen.getByRole('dialog')).toHaveTextContent('Left Frontline terrain')
  fireEvent.click(screen.getByRole('button', { name: 'Close terrain' }))
  fireEvent.change(screen.getByRole('combobox', { name: 'Zone period' }), {
    target: { value: '0' }
  })
  await waitFor(() =>
    expect(read.mock.calls[1]?.[0]).toBe('/api/wars/analytics/maps?days=0')
  )
})
