import {
  render,
  screen,
  within,
  cleanup,
  fireEvent
} from '@testing-library/react'
import { afterEach, it, expect, vi } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import WarReportsOverview from '@/app/(dashboard)/wars/_components/WarReportsOverview'
import {
  warReportsTable,
  resetWarRequests
} from '../../../.storybook/fixtures/war-reports'

const from = vi.hoisted(() => vi.fn())
vi.mock('@/app/lib/db/client', () => ({ dbClient: () => ({ from }) }))
vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams({ season: '112' })
}))

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})
function show(scene = 'active') {
  resetWarRequests()
  from.mockImplementation((name: string) => warReportsTable(scene, name))
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } }
  })
  return render(
    <QueryClientProvider client={client}>
      <WarReportsOverview guildCode="EXAMPLE" />
    </QueryClientProvider>
  )
}
const link = (name: string) => screen.getByRole('link', { name })
const button = (name: string) => screen.getByRole('button', { name })
it('loads the active and complete history separately, follows short pages and links to the correct season', async () => {
  show()
  await screen.findByText('Cinder Wolves')
  await screen.findByText('24 of 24 reports')
  expect(from).toHaveBeenCalledTimes(4)
  expect(link('Open report')).toHaveAttribute(
    'href',
    '/wars/example-current?season=112'
  )
  expect(link('View board')).toHaveAttribute(
    'href',
    '/wars/example-current/board?season=112'
  )
  expect(screen.getByText('Ahead by 2,230')).toBeVisible()
  expect(screen.getByText('54%')).toBeVisible()
  const search = screen.getByRole('searchbox', { name: 'Find an opponent' })
  fireEvent.change(search, { target: { value: '  VERDANT  ' } })
  expect(screen.getByText('3 of 24 reports')).toBeVisible()
  fireEvent.change(screen.getByLabelText('War season'), {
    target: { value: '17' }
  })
  expect(screen.getByText('1 of 24 reports')).toBeVisible()
  fireEvent.change(screen.getByLabelText('Result'), {
    target: { value: 'loss' }
  })
  expect(screen.getByText('0 of 24 reports')).toBeVisible()
  fireEvent.click(button('Reset'))
  expect(screen.getByText('24 of 24 reports')).toBeVisible()
  expect(from).toHaveBeenCalledTimes(4)
})
it('opens a preparation match while its opponent is unresolved', async () => {
  show('preparation')
  await screen.findByText('Opponent pending')
  expect(screen.getByText('Preparation')).toBeVisible()
  expect(link('View board')).toHaveAttribute(
    'href',
    '/wars/example-current/board?season=112'
  )
  expect(screen.queryByText('Tied')).toBeNull()
})
it('does not claim that a completed phase waiting for sync is still live', async () => {
  show('pending')
  expect(await screen.findByText('Awaiting result')).toBeVisible()
  expect(screen.queryByText('Attacks open')).toBeNull()
})
it('keeps a missing match result and unavailable scores distinct', async () => {
  show('incomplete')
  await screen.findByText('2 of 2 reports')
  const table = screen.getByRole('table', { name: 'War history' })
  expect(within(table).getByText('No result')).toBeInTheDocument()
  expect(screen.getByText(/1 archived match has no opponent/)).toBeVisible()
  expect(screen.getByText(/1 of 2 reports has a result/)).toBeVisible()
  expect(screen.queryByText('Draw')).toBeNull()
})
it('shows completed history on an interrupted active match and retries only the failed area', async () => {
  show('retry')
  await screen.findByText('24 of 24 reports')
  fireEvent.click(
    await screen.findByRole('button', { name: 'Retry current match' })
  )
  await screen.findByText('Cinder Wolves')
  expect(from).toHaveBeenCalledTimes(5)
})
it('preserves the last current match when a refresh fails', async () => {
  show('refresh-error')
  await screen.findByText('Cinder Wolves')
  fireEvent.click(button('Refresh war reports'))
  await screen.findByText(/last known score/i)
  expect(link('Open report')).toBeVisible()
})
