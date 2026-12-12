import {
  fireEvent,
  render,
  screen,
  within,
  cleanup
} from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import ClusterManagement from '@/app/(dashboard)/leaderboards/components/cluster-management/ClusterManagement'
import { ToastProvider } from '@/app/hooks/useToast'
import {
  exampleCluster,
  managementReads
} from '../../../.storybook/fixtures/cluster-management'

vi.mock('@/app/hooks/useClusterContext', () => ({
  useClusterContext: () => ({ displayName: 'Example member' })
}))
vi.mock('@/app/lib/db/client', () => ({
  dbClient: () => ({
    from: () => ({
      select: () => ({
        eq: () => ({
          single: async () => ({ data: exampleCluster, error: null })
        })
      })
    })
  })
}))
vi.mock(
  '@/app/(dashboard)/leaderboards/components/InlineWebhookManager',
  () => ({ default: () => <p>Delivery settings</p> })
)
vi.mock(
  '@/app/(dashboard)/leaderboards/components/ClusterIdentityManager',
  () => ({ default: () => <p>Brand settings</p> })
)

const view = (scene = 'leader', initialTab?: string) => {
  const read = managementReads(scene)
  vi.stubGlobal(
    'fetch',
    vi.fn((path: string) =>
      Promise.resolve(read(new URL(path, 'https://example.org')))
    )
  )
  return render(
    <ToastProvider>
      <ClusterManagement
        userRole="leader"
        clusterCode="EX"
        userGuildCode="EXAMPLE"
        initialTab={initialTab}
      />
    </ToastProvider>
  )
}
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})
const tab = (name: string) => screen.getByRole('tab', { name })
const byName = (name: string) => screen.getAllByRole('button', { name })[0]!
it('filters by name or tag and retains filters between sections', async () => {
  view()
  const search = await screen.findByRole('searchbox', { name: 'Search guilds' })
  fireEvent.change(search, { target: { value: 'ex1' } })
  expect(screen.queryAllByText('Vanguard')).toHaveLength(0)
  expect(screen.getAllByText('Iron Guard').length).toBeGreaterThan(0)
  fireEvent.click(tab('Identity'))
  expect(screen.getByText('Brand settings')).toBeVisible()
  fireEvent.click(tab('Guilds'))
  expect(search).toHaveValue('ex1')
  fireEvent.change(search, { target: { value: 'absent' } })
  fireEvent.click(byName('Clear filters'))
  expect(search).toHaveValue('')
  expect(screen.getAllByText('Vanguard').length).toBeGreaterThan(0)
})
it('opens a single editor and keeps text when cancelling a discard', async () => {
  view()
  await screen.findAllByText('Vanguard')
  fireEvent.click(byName('Edit Vanguard'))
  const dialog = within(await screen.findByRole('dialog'))
  const name = dialog.getByLabelText('Guild display name')
  fireEvent.change(name, { target: { value: 'New name' } })
  fireEvent.click(dialog.getByRole('button', { name: 'Cancel editing' }))
  fireEvent.click(dialog.getByRole('button', { name: 'Keep editing' }))
  expect(dialog.getByLabelText('Guild display name')).toHaveValue('New name')
  fireEvent.click(dialog.getByRole('button', { name: 'Cancel editing' }))
  fireEvent.click(dialog.getByRole('button', { name: 'Discard changes' }))
  expect(screen.queryByRole('dialog')).toBeNull()
})
it('does not mistake an interrupted directory for an empty cluster', async () => {
  view('retry')
  fireEvent.click(await screen.findByRole('button', { name: 'Retry guilds' }))
  await screen.findAllByText('Vanguard')
  expect(screen.queryByRole('alert')).toBeNull()
})
it('provides an action to start an empty directory', async () => {
  view('empty')
  await screen.findByText(/No guilds in this cluster/)
  fireEvent.click(byName('Add guild'))
  expect(await screen.findByRole('dialog')).toBeVisible()
})
it('respects an initial section and keeps webhooks scoped to one guild', async () => {
  view('leader', 'identity')
  expect(await screen.findByText('Brand settings')).toBeVisible()
  fireEvent.click(tab('Guilds'))
  await screen.findAllByText('Vanguard')
  fireEvent.click(byName('Manage webhooks for Vanguard'))
  expect(await screen.findByText('Delivery settings')).toBeVisible()
  expect(screen.getAllByText('Delivery settings')).toHaveLength(1)
  expect(
    document.querySelectorAll('[id="guild-webhooks-EXAMPLE"]')
  ).toHaveLength(1)
})
