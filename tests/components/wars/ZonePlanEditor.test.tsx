import {
  cleanup,
  fireEvent,
  render,
  screen,
  within
} from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import ZoneManagement from '@/app/(dashboard)/wars/_components/ZoneManagement'
import {
  mapScene,
  mapRead,
  mapsTable,
  resetMapExample
} from '../../../.storybook/fixtures/war-maps'

const writes = vi.fn()
vi.mock('@/app/lib/db/client', () => ({
  dbClient: () => ({
    rpc: async () => ({ data: [], error: null }),
    from(table: string) {
      const query = mapsTable(mapScene(), table)
      if (!query || table !== 'guild_war_zone_assignments') return query
      return {
        ...query,
        upsert(...args: Parameters<typeof query.upsert>) {
          writes(...args)
          return query.upsert(...args)
        }
      }
    }
  })
}))
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  writes.mockClear()
  window.history.replaceState(null, '', '/')
})

async function launch(scene: string) {
  window.history.replaceState(null, '', '/?id=ui-war-maps--' + scene)
  resetMapExample()
  vi.stubGlobal('fetch', async (url: string) =>
    mapRead(new URL(url, location.origin))
  )
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } }
  })
  render(
    <QueryClientProvider client={client}>
      <ZoneManagement
        guildCode="EXAMPLE"
        userRole={scene === 'member' ? 'member' : 'officer'}
        seasonId="guildWarSeasonC"
        preferredBattlefieldLevel={4}
      />
    </QueryClientProvider>
  )
  const board = within(
    await screen.findByRole('region', { name: 'Zone positions' })
  )
  return {
    left: board.getByRole('button', { name: /Left Frontline/ }),
    right: board.getByRole('button', { name: /Right Frontline/ })
  }
}

const button = (name: string | RegExp) => screen.getByRole('button', { name })
const leaving = () =>
  !window.dispatchEvent(new Event('beforeunload', { cancelable: true }))
async function reviewMove(scene: string) {
  const cells = await launch(scene)
  fireEvent.click(cells.right)
  const choose = within(await screen.findByRole('dialog'))
  fireEvent.click(choose.getByRole('button', { name: /Example 02/ }))
  expect(cells.left).not.toHaveTextContent('Example 02')
  expect(cells.right).toHaveTextContent('Example 02')
  expect(cells.right).toHaveFocus()
  expect(leaving()).toBe(true)
  button('Review 2 changes').focus()
  fireEvent.click(button('Review 2 changes'))
  const review = within(await screen.findByRole('dialog'))
  expect(review.getAllByRole('listitem')).toHaveLength(2)
  expect(writes).not.toHaveBeenCalled()
  return cells
}
it('keeps moves local until confirmation, with cancellation and undo', async () => {
  const { left, right } = await reviewMove('active')
  fireEvent.click(button('Keep editing'))
  fireEvent.click(button('Undo'))
  expect(left).toHaveTextContent('Example 02')
  expect(right).not.toHaveTextContent('Example 02')
  expect(leaving()).toBe(false)
  expect(writes).not.toHaveBeenCalled()
})
it('keeps a failed draft available for a confirmed retry', async () => {
  const { right } = await reviewMove('save-error')
  fireEvent.click(button('Save plan'))
  expect(await screen.findByRole('alert')).toHaveTextContent('draft is intact')
  expect(leaving()).toBe(true)
  fireEvent.click(button('Save plan'))
  expect(await screen.findByText('Defense plan saved.')).toHaveFocus()
  expect(writes).toHaveBeenCalledTimes(2)
  expect(writes.mock.calls[1]?.[0]).toEqual([
    expect.objectContaining({
      zone_id: 'Trenches1',
      assigned_players: ['Example 01']
    }),
    expect.objectContaining({
      zone_id: 'Trenches3',
      assigned_players: ['Example 02']
    })
  ])
  expect(right).toHaveTextContent('Example 02')
  expect(leaving()).toBe(false)
})
it('requires confirmation to discard a conflicting edit and load the latest plan', async () => {
  const { right } = await reviewMove('concurrent')
  fireEvent.click(button('Save plan'))
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Another officer changed'
  )
  fireEvent.click(button('Review reload'))
  expect(leaving()).toBe(true)
  fireEvent.click(button('Reload saved plan'))
  expect(await screen.findByText('Latest saved plan loaded.')).toHaveFocus()
  expect(right).toHaveTextContent('Example 18')
  expect(leaving()).toBe(false)
  expect(writes).not.toHaveBeenCalled()
})
it('retains unknown assignments without repairing records on view', async () => {
  await launch('partial')
  expect(screen.getByText(/No unique roster match/)).toHaveTextContent(
    'Former member'
  )
  expect(screen.getByText(/Shared names cannot/)).toHaveTextContent(
    'Example 04'
  )
  expect(writes).not.toHaveBeenCalled()
})
it('lets members inspect and compare without editing', async () => {
  const { left } = await launch('member')
  fireEvent.click(left)
  const info = await screen.findByRole('dialog')
  expect(info).toHaveTextContent('Example 02')
  expect(within(info).queryByRole('button', { name: /Remove/ })).toBeNull()
  fireEvent.click(button('Close assignment'))
  fireEvent.click(await screen.findByRole('button', { name: 'Compare' }))
  expect(
    screen.getByRole('heading', { name: 'Game and plan' })
  ).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /Copy/ })).toBeNull()
  expect(screen.queryByText('Plan tools')).toBeNull()
  expect(writes).not.toHaveBeenCalled()
})
