import { expect, it, vi, afterEach } from 'vitest'
import {
  render,
  screen,
  within,
  fireEvent,
  waitFor
} from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import WarHeroes from '@/app/(dashboard)/wars/_components/WarHeroes'
import { combinationRows } from '../../../.storybook/fixtures/war-combinations'

vi.mock('@/app/lib/catalogs', () => ({
  useHeroCatalog: () => ({ data: null })
}))
vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams('season=112'),
  usePathname: () => '/wars/lineups/defenders'
}))
afterEach(() => vi.unstubAllGlobals())

const open = (fail = false) => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } }
  })
  const request = vi.fn(async (input: string) => {
    if (fail) {
      fail = false
      return new Response(null, { status: 503 })
    }
    return Response.json(
      combinationRows(new URL(input, 'https://example.test'), 'defenders')
    )
  })
  vi.stubGlobal('fetch', request)
  render(
    <QueryClientProvider client={client}>
      <WarHeroes guildCode="EXAMPLE" side="defense" title="Defense Heroes" />
    </QueryClientProvider>
  )
  return request
}
const table = () => screen.getByRole('table', { name: 'Defense Heroes' })
const rows = () => within(table()).getAllByRole('row').slice(1)
it('explains defense scores, preserves zeroes and supports a direct comparison', async () => {
  open()
  const results = await screen.findByRole('table', { name: 'Defense Heroes' })
  expect(within(results).getByText('Hold rate')).toBeInTheDocument()
  expect(within(results).getByText('Avg conceded')).toBeInTheDocument()
  expect(within(results).queryByText('Win rate')).toBeNull()
  const row = rows().find((item) => item.textContent?.includes('ultraCalgar'))!
  expect(within(row).getByText('0.0')).toBeVisible()
  expect(within(row).getByText('—')).toBeVisible()
  fireEvent.click(within(row).getByRole('button', { name: 'View ultraCalgar' }))
  const dialog = await screen.findByRole('dialog')
  const picker = within(dialog).getByLabelText('Compare with')
  fireEvent.change(picker, { target: { value: 'spaceBlackmane' } })
  expect(within(dialog).getByText('Holds')).toBeVisible()
  expect(within(dialog).getByText('Breaches')).toBeVisible()
  const link = within(dialog).getByRole('link', { name: 'Find full lineups' })
  const href = new URL(link.getAttribute('href')!, 'https://example.test')
  expect(href.pathname).toBe('/wars/lineups/defense')
  expect(href.searchParams.get('heroes')).toBe('ultraCalgar, spaceBlackmane')
  expect(href.searchParams.get('season')).toBe('112')
})
it('recovers from a failed request, searches the full report and reloads only for the period', async () => {
  const read = open(true)
  fireEvent.click(await screen.findByRole('button', { name: 'Try again' }))
  await screen.findByRole('table', { name: 'Defense Heroes' })
  const input = screen.getByRole('searchbox', { name: 'Find a hero' })
  fireEvent.change(input, { target: { value: 'ultraCalgar' } })
  expect(rows()).toHaveLength(1)
  expect(read).toHaveBeenCalledTimes(2)
  fireEvent.change(screen.getByLabelText('War period'), {
    target: { value: '8' }
  })
  await waitFor(() => expect(read).toHaveBeenCalledTimes(3))
  expect(String(read.mock.calls.at(-1)?.[0])).toContain('season_count=8')
  expect(input).toHaveValue('ultraCalgar')
  fireEvent.change(input, { target: { value: 'No example hero' } })
  expect(await screen.findByText('No matching heroes')).toBeVisible()
  fireEvent.click(screen.getByRole('button', { name: 'Reset' }))
  expect(input).toHaveValue('')
  await waitFor(() => expect(rows()).toHaveLength(12))
})
