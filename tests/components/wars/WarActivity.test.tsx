import {
  render,
  screen,
  within,
  fireEvent,
  waitFor,
  cleanup
} from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import RecentActivityClient from '@/app/(dashboard)/wars/[warId]/recent/RecentActivityClient'
import PerfectHitsClient from '@/app/(dashboard)/wars/[warId]/perfect/PerfectHitsClient'
import FailedAttemptsClient from '@/app/(dashboard)/wars/[warId]/failed/FailedAttemptsClient'
import { activityReads } from '../../../.storybook/fixtures/war-activity'

vi.mock('@/app/lib/catalogs/heroes', () => ({
  useHeroCatalog: () => ({ data: null })
}))

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})
function show(scene: string) {
  const read = activityReads(scene)
  const fetch = vi.fn(async (url: string) =>
    read(new URL(url, 'https://example.org'))
  )
  vi.stubGlobal('fetch', fetch)
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } }
  })
  const Client =
    scene === 'perfect'
      ? PerfectHitsClient
      : scene === 'failed'
        ? FailedAttemptsClient
        : RecentActivityClient
  render(
    <QueryClientProvider client={client}>
      <Client warId="example-war" />
    </QueryClientProvider>
  )
  return fetch
}

it('finds a zone throughout the full match and resets without discarding loaded rows', async () => {
  const read = show('all')
  const field = await screen.findByRole('combobox', { name: 'Zone' })
  fireEvent.change(field, { target: { value: 'Trenches1' } })
  await screen.findByText('3 of 12 battles')
  const table = within(screen.getByRole('table'))
  expect(table.getByText('Example 09')).toBeVisible()
  expect(read).toHaveBeenCalledTimes(3)
  fireEvent.click(screen.getByRole('button', { name: 'Reset' }))
  expect(screen.getAllByRole('row')).toHaveLength(13)
  expect(screen.getByRole('searchbox')).toHaveFocus()
})

it('keeps already loaded rows and retries only the failed page', async () => {
  const read = show('partial')
  fireEvent.click(await screen.findByRole('button', { name: 'Load all' }))
  const retry = await screen.findByRole('button', { name: 'Retry page' })
  expect(screen.getByRole('alert')).toHaveTextContent('4 battles')
  expect(screen.getAllByRole('row')).toHaveLength(5)
  fireEvent.click(retry)
  await waitFor(() => expect(screen.getAllByRole('row')).toHaveLength(13))
  expect(
    read.mock.calls.map(([url]) =>
      new URL(url, 'https://example.org').searchParams.get('cursor')
    )
  ).toEqual([null, '4', '4', '8'])
})
it('stops at a repeated cursor and does not label a partial search complete', async () => {
  const read = show('stalled')
  const field = await screen.findByRole('searchbox')
  fireEvent.change(field, { target: { value: 'Example 12' } })
  expect(await screen.findByRole('alert')).toHaveTextContent(/incomplete/i)
  expect(screen.queryByText(/No matching battles/i)).toBeNull()
  expect(read).toHaveBeenCalledTimes(2)
})
it('handles a trimmed search across both teams on the final page', async () => {
  const read = show('all')
  const field = await screen.findByRole('searchbox')
  fireEvent.change(field, { target: { value: '  rival 12 ' } })
  await screen.findByText('1 of 12 battles')
  expect(within(screen.getByRole('table')).getByText('Rival 12')).toBeVisible()
  expect(read).toHaveBeenCalledTimes(3)
})
it.each([
  ['perfect', 'Perfect hits'],
  ['failed', 'Failed attacks']
])(
  'keeps %s filters and summaries on the same sample',
  async (scene, title) => {
    const read = show(scene!)
    await screen.findByRole('heading', { name: title })
    const field = await screen.findByRole('searchbox')
    fireEvent.change(field, { target: { value: 'nothing here' } })
    expect(
      screen.getByText('No matching battles. Try another name or zone.')
    ).toBeVisible()
    expect(screen.queryByRole('table')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Reset' }))
    expect(screen.getAllByRole('table').length).toBeGreaterThan(0)
    expect(read).toHaveBeenCalledTimes(1)
  }
)

it('keeps missing results, scores and lineups distinct from a known hit', async () => {
  show('older')
  await screen.findByRole('table')
  fireEvent.click(
    within(screen.getByRole('table')).getByRole('button', {
      name: /Battle details for Example 01/
    })
  )
  const battle = within(await screen.findByRole('dialog'))
  for (const label of ['Unconfirmed', 'Score unavailable', 'Time unavailable'])
    expect(battle.getByText(label)).toBeVisible()
  expect(battle.getAllByText('Lineup unavailable.')).toHaveLength(2)
  expect(battle.getAllByText('—')).toHaveLength(3)
  fireEvent.click(battle.getByRole('button', { name: 'Done' }))
  expect(screen.queryByRole('dialog')).toBeNull()
})
