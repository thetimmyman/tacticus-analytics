import {
  cleanup,
  fireEvent,
  render,
  screen,
  within
} from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, it, expect, vi } from 'vitest'
import BoardClient from '@/app/(dashboard)/wars/[warId]/board/BoardClient'
import ZoneStatsSection from '@/app/(dashboard)/wars/[warId]/board/ZoneStatsSection'
import { warDetailReads } from '../../../.storybook/fixtures/war-detail'
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function show(scene = 'final') {
  const read = warDetailReads('board-' + scene)
  const fetch = vi.fn(async (url: string) =>
    read(new URL(url, 'https://example.org'))
  )
  vi.stubGlobal('fetch', fetch)
  const client = new QueryClient({
    defaultOptions: { queries: { gcTime: 0, retry: false } }
  })
  render(
    <QueryClientProvider client={client}>
      <BoardClient warId="example-war" />
      <ZoneStatsSection warId="example-war" />
    </QueryClientProvider>
  )
  return fetch
}
it('finds either team by name without re-ranking or recalculating totals', async () => {
  const fetch = show()
  const field = await screen.findByRole('searchbox', {
    name: 'Find a player on either side'
  })
  expect(screen.getByText('40,880')).toBeVisible()
  expect(screen.getByText('112 / 300')).toBeVisible()
  expect(screen.getByText('3.7')).toBeVisible()
  fireEvent.change(field, { target: { value: '  rival 05 ' } })
  expect(screen.queryByText('Example 05')).toBeNull()
  const row = screen.getByText('Rival 05').closest('tr')!
  expect(within(row).getByText('5')).toBeVisible()
  expect(screen.getByText('40,880')).toBeVisible()
  fireEvent.change(field, { target: { value: 'nobody' } })
  expect(screen.getByText(/No matching players/)).toBeVisible()
  fireEvent.click(screen.getByRole('button', { name: 'Reset' }))
  expect(field).toHaveFocus()
  expect(screen.getByText('Example 24')).toBeVisible()
  expect(fetch).toHaveBeenCalledTimes(3)
})
it('shows both assigned players and leaves rates for an unplayed side blank', async () => {
  show()
  expect(await screen.findByText(/Example 01, Example 17/)).toBeVisible()
  expect(screen.getByText('Destroyed')).toBeVisible()
  expect(screen.queryByText('0%')).toBeNull()
})
it('does not replace missing failure counts with zero', async () => {
  show('older')
  expect(
    await screen.findByText(/Failed token counts are unavailable/)
  ).toBeVisible()
})
it('does not infer a leader during preparation', async () => {
  show('preparation')
  expect(await screen.findByText(/No player activity/)).toBeVisible()
  expect(screen.queryByText(/level$|leading|wins the war/i)).toBeNull()
  expect(screen.queryByText('0%')).toBeNull()
})
it.each([
  ['retry', 'Retry board', 'Example 01'],
  ['zone-error', 'Retry zones', 'Headquarters']
])(
  'keeps the other section available when retrying %s',
  async (scene, button, after) => {
    const reads = show(scene)
    await screen.findByText(
      after === 'Example 01' ? 'Headquarters' : 'Example 01'
    )
    fireEvent.click(await screen.findByRole('button', { name: button }))
    await screen.findByText(after!)
    expect(reads).toHaveBeenCalledTimes(4)
  }
)

it('filters by recorded token use and includes defenders with no attacks', async () => {
  show()
  const field = await screen.findByRole('combobox', {
    name: 'Filter by token use'
  })
  fireEvent.change(field, { target: { value: 'none' } })
  expect(screen.getByText('Example 24')).toBeVisible()
  expect(screen.getByText('Rival 18')).toBeVisible()
  expect(screen.queryByText('Example 01')).toBeNull()
  expect(screen.getByText('112 / 300')).toBeVisible()
  fireEvent.change(field, { target: { value: 'all-used' } })
  expect(screen.getByText('Example 01')).toBeVisible()
  expect(screen.queryByText('Example 24')).toBeNull()
})
