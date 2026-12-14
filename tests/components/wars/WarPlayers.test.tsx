import {
  render,
  screen,
  within,
  cleanup,
  fireEvent
} from '@testing-library/react'
import { afterEach, vi, it, expect } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import WarPlayerStatsClient from '@/app/(dashboard)/wars/_components/WarPlayerStatsClient'
import { warDetailReads } from '../../../.storybook/fixtures/war-detail'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})
function show(scene = 'guild', side: 'guild' | 'opponent' = 'guild') {
  const read = warDetailReads('players-' + scene)
  const fetch = vi.fn(async (url: string) =>
    read(new URL(url, 'https://example.org'))
  )
  vi.stubGlobal('fetch', fetch)
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } }
  })
  render(
    <QueryClientProvider client={client}>
      <WarPlayerStatsClient side={side} warId="example-war" />
    </QueryClientProvider>
  )
  return fetch
}
it('preserves the full roster total and tied leaders when searching names or zones', async () => {
  const read = show()
  const field = await screen.findByRole('searchbox', {
    name: 'Find players or zones'
  })
  const table = within(screen.getByRole('table'))
  expect(table.getAllByText('Top score')).toHaveLength(2)
  expect(table.getAllByText('Perfect offense')).toHaveLength(1)
  expect(table.getAllByText('Unbreached').length).toBeGreaterThan(0)
  fireEvent.change(field, { target: { value: '  example 12  ' } })
  expect(table.getAllByRole('rowheader')).toHaveLength(1)
  expect(table.queryByText('Top score')).toBeNull()
  expect(screen.getByText('43,680')).toBeVisible()
  fireEvent.change(field, { target: { value: 'headquarters' } })
  expect(table.getAllByRole('rowheader')).toHaveLength(3)
  fireEvent.change(field, { target: { value: 'never-matches' } })
  expect(screen.getByText(/No matching players/)).toBeVisible()
  fireEvent.click(screen.getByRole('button', { name: 'Reset' }))
  expect(field).toHaveFocus()
  expect(screen.getAllByRole('rowheader')).toHaveLength(24)
  expect(read).toHaveBeenCalledTimes(1)
})
it('does not award a lead to zero scores or imply failures without any attacks', async () => {
  show('defenders')
  await screen.findByRole('table')
  expect(screen.getByText('No attacks')).toBeVisible()
  const table = within(screen.getByRole('table'))
  expect(table.queryByText('Top score')).toBeNull()
  expect(table.queryByText('Perfect offense')).toBeNull()
  const row = screen
    .getByRole('rowheader', { name: /Example 01/ })
    .closest('tr')!
  expect(within(row).queryByText(/^0%/)).toBeNull()
})
it('keeps an empty response distinct from an error', async () => {
  show('empty', 'opponent')
  expect(await screen.findByText(/No player records/)).toBeVisible()
  expect(screen.queryByRole('alert')).toBeNull()
  expect(screen.queryByRole('table')).toBeNull()
})
it('retries the selected side and supports a defense-only filter', async () => {
  const read = show('retry', 'opponent')
  fireEvent.click(
    await screen.findByRole('button', { name: 'Retry opponent players' })
  )
  const usage = await screen.findByRole('combobox', {
    name: 'Filter player records'
  })
  fireEvent.change(usage, { target: { value: 'defenders' } })
  expect(screen.getAllByRole('rowheader')).toHaveLength(2)
  expect(screen.getByText('35,890')).toBeVisible()
  expect(read).toHaveBeenCalledTimes(2)
})
