import { describe, it, expect, vi, afterEach } from 'vitest'
import {
  render,
  screen,
  within,
  fireEvent,
  waitFor
} from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { exampleAnalysis } from '../../../.storybook/fixtures/war-combinations'
import TeamAnalyzerPage from '@/app/(dashboard)/wars/analyze/team/ClientPage'

let team = ''
vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams({ season: '112', team })
}))
const names = ['Bellator', 'Calgar', 'Aethana', 'Ragnar', 'Revas', 'Eldryon']
const canonical = names.slice(0, 5).map((_, i) => 'unit' + i)
vi.mock('@/app/(dashboard)/wars/_hooks/useWarLineups', () => ({
  useHeroMappings: () => ({
    data: names.map((name, i) => ({
      display_name: name,
      unit_id: 'unit' + i,
      engineId: 'raw' + i,
      category: 'Hero'
    }))
  })
}))
vi.mock('@/app/lib/hooks/shared', () => ({
  usePlayerRoster: () => ({
    heroes: names.slice(0, 4).map((name, i) => ({
      id: 'raw' + i,
      engineId: 'unit' + i,
      name,
      rank: 14 - i
    })),
    refetch: vi.fn()
  })
}))
const setup = (initial = '', guild: string | null = 'EXAMPLE') => {
  team = initial
  const read = vi
    .fn<typeof fetch>()
    .mockImplementation(async () => Response.json(exampleAnalysis('normal')))
  vi.stubGlobal('fetch', read)
  const client = new QueryClient({
    defaultOptions: { queries: { gcTime: 0, retry: false } }
  })
  render(
    <QueryClientProvider client={client}>
      <TeamAnalyzerPage guildCode={guild} />
    </QueryClientProvider>
  )
  return read
}
afterEach(() => vi.unstubAllGlobals())
const button = (name: RegExp | string) => screen.getByRole('button', { name })
const choose = (name: string) =>
  fireEvent.click(
    within(screen.getByRole('toolbar', { name: 'Hero choices' })).getByRole(
      'button',
      { name: new RegExp(name) }
    )
  )
describe('Team Analysis', () => {
  it('keeps the five picks across sources and sends catalog unit ids for roster aliases', async () => {
    const read = setup()
    expect(button('Analyze team')).toBeDisabled()
    names.slice(0, 4).forEach(choose)
    fireEvent.click(screen.getByText('All heroes'))
    choose('Revas')
    expect(button('Remove Bellator')).toBeVisible()
    expect(button('Analyze team')).toBeEnabled()
    expect(read).not.toHaveBeenCalled()
    fireEvent.click(button('Analyze team'))
    expect(await screen.findByText('Vox-Station')).toBeVisible()
    expect(screen.getByText('727.1')).toBeVisible()
    expect(JSON.parse(String(read.mock.calls[0]?.[1]?.body))).toEqual({
      heroKeys: canonical,
      seasonCount: 4
    })
    fireEvent.click(button('Edit team'))
    fireEvent.click(button('Remove Bellator'))
    expect(screen.queryByText('727.1')).toBeNull()
    expect(button('Analyze team')).toBeDisabled()
    fireEvent.click(button('Clear team'))
    expect(screen.queryByRole('button', { name: 'Remove Revas' })).toBeNull()
  })
  it('prefills a linked attack without submitting and cancels work on edit', async () => {
    const read = setup(canonical.join(','))
    read.mockImplementationOnce(() => new Promise<Response>(() => {}))
    expect(button('Remove Revas')).toBeVisible()
    expect(read).not.toHaveBeenCalled()
    fireEvent.click(button('Analyze team'))
    expect(await screen.findByText('Checking guild attacks…')).toBeVisible()
    const signal = read.mock.calls[0]?.[1]?.signal
    fireEvent.click(button('Edit team'))
    await waitFor(() => expect(signal?.aborted).toBe(true))
    fireEvent.click(button('Remove Calgar'))
    fireEvent.click(screen.getByText('All heroes'))
    choose('Eldryon')
    fireEvent.change(screen.getByLabelText('War seasons'), {
      target: { value: '2' }
    })
    fireEvent.click(button('Analyze team'))
    expect(await screen.findByText('727.1')).toBeVisible()
    expect(JSON.parse(String(read.mock.calls[1]?.[1]?.body))).toEqual({
      heroKeys: ['unit0', 'unit2', 'unit3', 'unit4', 'unit5'],
      seasonCount: 2
    })
  })
  it('distinguishes a failed request from zero exact matches', async () => {
    const read = setup(canonical.join(','))
    read
      .mockResolvedValueOnce(Response.json({}))
      .mockResolvedValueOnce(Response.json(exampleAnalysis('analyzer-empty')))
    fireEvent.click(button('Analyze team'))
    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('No attacks with this team')).toBeVisible()
    expect(button('Edit team')).toBeVisible()
  })
  it('holds the period constant across a comparison and switches the active team', async () => {
    const read = setup(canonical.join(','))
    read.mockImplementation(async (_, init) =>
      Response.json(
        exampleAnalysis(
          'normal',
          JSON.parse(String(init?.body)).heroKeys.includes('unit5')
        )
      )
    )
    fireEvent.click(button('Analyze team'))
    fireEvent.click(
      await screen.findByRole('button', { name: 'Pin & compare' })
    )
    expect(button('Analyze team')).toBeDisabled()
    fireEvent.click(button('Remove Aethana'))
    fireEvent.click(screen.getByText('All heroes'))
    choose('Eldryon')
    fireEvent.click(button('Analyze team'))
    const table = await screen.findByRole('table', { name: 'Team records' })
    expect(within(table).getByText('Pinned')).toBeVisible()
    expect(within(table).getByText('Selected')).toBeVisible()
    expect(within(table).getByText('727.1')).toBeVisible()
    expect(within(table).getByText('804.5')).toBeVisible()
    expect(screen.getByText(/7.1 percentage points higher/)).toBeVisible()
    expect(read).toHaveBeenCalledTimes(2)
    fireEvent.change(screen.getByLabelText('War seasons'), {
      target: { value: '1' }
    })
    await waitFor(() => expect(read).toHaveBeenCalledTimes(4))
    expect(
      read.mock.calls
        .slice(2)
        .every(([, init]) => JSON.parse(String(init?.body)).seasonCount === 1)
    ).toBe(true)
    fireEvent.click(await screen.findByRole('button', { name: 'Swap teams' }))
    expect(
      screen.getByRole('list', { name: 'Selected attackers' })
    ).toHaveTextContent('Aethana')
    expect(await screen.findByText(/7.1 percentage points lower/)).toBeVisible()
    fireEvent.click(button('End comparison'))
    expect(screen.queryByRole('table', { name: 'Team records' })).toBeNull()
    expect(button('Pin & compare')).toBeVisible()
  })
  it('does not fetch guild reports for a visitor without a guild', () => {
    const read = setup('', null)
    expect(screen.getByText(/Join a guild/)).toBeVisible()
    expect(screen.queryByRole('searchbox')).toBeNull()
    expect(read).not.toHaveBeenCalled()
  })
})
