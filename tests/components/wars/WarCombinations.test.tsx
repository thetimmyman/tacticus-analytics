import { describe, it, expect, afterEach, vi } from 'vitest'
import {
  render,
  screen,
  within,
  fireEvent,
  waitFor
} from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { combinationRows } from '../../../.storybook/fixtures/war-combinations'
import WarCombinations from '@/app/(dashboard)/wars/_components/WarCombinations'

let path = '/wars/lineups/offense'
vi.mock('next/navigation', () => ({
  usePathname: () => path,
  useSearchParams: () => new URLSearchParams('season=112')
}))
vi.mock('@/app/lib/catalogs', () => ({
  useHeroCatalog: () => ({ data: null })
}))
afterEach(() => vi.unstubAllGlobals())
const button = (name: string | RegExp) => screen.getByRole('button', { name })
const open = async (
  side: 'offense' | 'defense' = 'offense',
  size: 3 | 5 = 5,
  scene = 'offense'
) => {
  path = '/wars/' + (size === 5 ? 'lineups/' : 'cores/') + side
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } }
  })
  const read = vi.fn(async (link: string) =>
    Response.json(combinationRows(new URL(link, 'https://example.test'), scene))
  )
  vi.stubGlobal('fetch', read)
  render(
    <QueryClientProvider client={client}>
      <WarCombinations side={side} size={size} />
    </QueryClientProvider>
  )
  await screen.findByRole('button', {
    name: /^(Details|Flex options) for team 1$/
  })
  return read
}
describe('Compare teams', () => {
  it.each(['offense', 'defense'] as const)(
    'links only a five-hero attack to guild analysis from %s',
    async (side) => {
      await open(side)
      fireEvent.click(button('Details for team 1'))
      const dialog = await screen.findByRole('dialog')
      const link = within(dialog).queryByRole('link', {
        name: 'Analyze with my guild'
      })
      if (side === 'defense') {
        expect(link).toBeNull()
        return
      }
      const url = new URL(link!.getAttribute('href')!, 'https://example.test')
      expect(url.pathname).toBe('/wars/analyze/team')
      expect(url.searchParams.get('season')).toBe('112')
      expect(url.searchParams.get('team')?.split(',')).toHaveLength(5)
    }
  )
  it('searches beyond the first page without fetching on every keystroke and keeps the side link scoped', async () => {
    const read = await open()
    const area = screen.getByRole('searchbox', { name: 'Find heroes' })
    const gallery = screen.getByRole('list', { name: 'Team results' })
    expect(within(gallery).getAllByRole('listitem')).toHaveLength(12)
    fireEvent.click(button(/Show 12 more/))
    expect(within(gallery).getAllByRole('listitem')).toHaveLength(24)
    fireEvent.change(area, {
      target: { value: 'ultraCalgar ultraInceptorSgt' }
    })
    expect(within(gallery).getAllByRole('listitem').length).toBeLessThan(12)
    expect(read).toHaveBeenCalledTimes(1)
    const link = screen.getByRole('link', { name: 'Defense' })
    expect(link.getAttribute('href')).toContain(
      'heroes=ultraCalgar+ultraInceptorSgt'
    )
    expect(link.getAttribute('href')).toContain('season=112')
    fireEvent.change(area, { target: { value: 'no matches' } })
    expect(screen.getByText(/No matching teams/)).toBeVisible()
    fireEvent.click(button('Reset'))
    expect(area).toHaveValue('')
    expect(read).toHaveBeenCalledTimes(1)
  })
  it('preserves the reference while sorting and clears it when the report changes', async () => {
    const read = await open('defense')
    fireEvent.click(button('Compare team 1'))
    expect(button('Remove reference')).toBeVisible()
    fireEvent.change(screen.getByLabelText('Sort teams'), {
      target: { value: 'uses' }
    })
    fireEvent.click(button('Compare team 2 with reference'))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText('Hold rate')).toBeInTheDocument()
    expect(within(dialog).queryByText(/Win rate/)).toBeNull()
    expect(within(dialog).getByText('Holds')).toBeInTheDocument()
    expect(within(dialog).getByText('Breaches')).toBeInTheDocument()
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Close comparison' })
    )
    fireEvent.change(screen.getByLabelText('War season'), {
      target: { value: '33' }
    })
    await waitFor(() => expect(read).toHaveBeenCalledTimes(2))
    expect(
      screen.queryByRole('button', { name: 'Remove reference' })
    ).toBeNull()
    await screen.findByRole('button', {
      name: /^(Details|Flex options) for team 1$/
    })
    expect(screen.getByLabelText('War season')).toHaveValue('33')
  })
  it('changes a trio to a pair and exposes commonly played partners', async () => {
    const read = await open('offense', 3, 'trio')
    fireEvent.change(screen.getByLabelText('Core size'), {
      target: { value: '2' }
    })
    await waitFor(() => expect(read).toHaveBeenCalledTimes(2))
    expect(String(read.mock.calls[1]?.[0])).toContain('core_size=2')
    fireEvent.click(
      await screen.findByRole('button', {
        name: /^(Details|Flex options) for team 1$/
      })
    )
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText('Flex options')).toBeVisible()
    expect(within(dialog).getByText(/49.6%/)).toBeVisible()
  })

  it('uses the selected portraits as a new search without reloading', async () => {
    const read = await open()
    fireEvent.click(button('Details for team 1'))
    fireEvent.click(button('ultraCalgar'))
    fireEvent.click(button('ultraInceptorSgt'))
    fireEvent.click(button('Find teams with 2 heroes'))
    expect(screen.getByRole('searchbox', { name: 'Find heroes' })).toHaveValue(
      'ultraCalgar, ultraInceptorSgt'
    )
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(read).toHaveBeenCalledTimes(1)
  })
  it('links a defensive core to full lineups with those same heroes and season', async () => {
    await open('defense', 3, 'defense-cores')
    fireEvent.change(screen.getByLabelText('War season'), {
      target: { value: '33' }
    })
    fireEvent.click(
      await screen.findByRole('button', {
        name: /^(Details|Flex options) for team 1$/
      })
    )
    const link = await screen.findByRole('link', { name: 'Find full lineups' })
    const url = new URL(link.getAttribute('href')!, 'https://example.test')
    expect(url.pathname).toBe('/wars/lineups/defense')
    expect(url.searchParams.get('heroes')).toBe(
      'ultraInceptorSgt, ultraCalgar, spaceBlackmane'
    )
    expect(url.searchParams.get('warSeason')).toBe('33')
    expect(url.searchParams.get('season')).toBe('112')
  })

  it('offers details without an impossible comparison for a single result', async () => {
    await open('defense', 5, 'single')
    expect(button('Details for team 1')).toBeVisible()
    expect(screen.queryByRole('button', { name: /Compare team/ })).toBeNull()
  })
})
