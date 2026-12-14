import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
  fireEvent
} from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { it, expect, vi, afterEach } from 'vitest'
import MyLineups from '@/app/(dashboard)/wars/config/MyLineups'
import {
  configRead,
  configScene,
  configTable,
  resetConfigExample
} from '../../../.storybook/fixtures/war-config'

vi.mock('@/app/lib/db/client', () => ({
  dbClient: () => ({
    from: (table: string) => configTable(configScene(), table)
  })
}))
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  window.history.replaceState(null, '', '/')
})
function launch(scene = 'active') {
  window.history.replaceState(null, '', '/?id=ui-war-config--' + scene)
  resetConfigExample()
  vi.stubGlobal('fetch', (url: string) =>
    Promise.resolve(configRead(new URL(url, location.origin)))
  )
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } }
  })
  render(
    <QueryClientProvider client={client}>
      <MyLineups
        guildCode="EXAMPLE"
        userId={
          scene === 'member' ? 'example-member-user' : 'example-officer-user'
        }
      />
    </QueryClientProvider>
  )
}
const edit = async (name: string | RegExp) => {
  fireEvent.click(await screen.findByRole('button', { name }))
  const scope = within(await screen.findByRole('dialog'))
  await scope.findByRole('toolbar', { name: 'Hero choices' })
  return scope
}
const primary = () => screen.getByRole('button', { name: 'Save lineup' })
const exitWarning = () =>
  !window.dispatchEvent(new Event('beforeunload', { cancelable: true }))

it('does not turn a failed read into blank slots', async () => {
  launch('team-error')
  const retry = await screen.findByRole('button', {
    name: 'Retry personal lineups'
  })
  expect(screen.queryByRole('button', { name: 'New lineup' })).toBeNull()
  fireEvent.click(retry)
  expect(
    await screen.findByRole('button', { name: /Edit Defense 1/ })
  ).toBeVisible()
})
it('does not offer new positions after reaching either limit', async () => {
  launch('full-teams')
  expect(
    await screen.findByRole('radio', { name: 'Defense 5/5' })
  ).toHaveAttribute('aria-checked', 'true')
  expect(screen.queryByRole('button', { name: 'New lineup' })).toBeNull()
  fireEvent.click(screen.getByRole('radio', { name: 'Offense 10/10' }))
  expect(screen.getAllByRole('button', { name: /Edit Offense/ })).toHaveLength(
    10
  )
  expect(screen.queryByRole('button', { name: 'New lineup' })).toBeNull()
})
it('allows a member to edit a personal team, remove an alias and change the machine', async () => {
  launch('member')
  const d = await edit(/Edit Defense 1/)
  const list = within(d.getByRole('toolbar'))
  expect(list.getByRole('button', { name: /Bellator/ })).toHaveAttribute(
    'aria-pressed',
    'true'
  )
  expect(list.getByRole('button', { name: /Eldryon/ })).toHaveAttribute(
    'aria-disabled',
    'true'
  )
  fireEvent.click(d.getByRole('button', { name: 'Remove Bellator' }))
  fireEvent.click(list.getByRole('button', { name: /Eldryon/ }))
  expect(exitWarning()).toBe(true)
  fireEvent.click(d.getByRole('tab', { name: 'Machine of War' }))
  fireEvent.click(d.getByRole('button', { name: 'Biovore' }))
  fireEvent.click(d.getByRole('tab', { name: 'Notes' }))
  fireEvent.change(d.getByRole('textbox', { name: 'Lineup notes' }), {
    target: { value: 'Example plan' }
  })
  fireEvent.click(primary())
  await screen.findByText('Frontline watch saved.')
  expect(exitWarning()).toBe(false)
  const saved = screen.getByRole('button', { name: /Edit Defense 1/ })
  expect(saved).toHaveTextContent('Biovore')
  expect(saved).toHaveTextContent('Example plan')
  const again = await edit(/Edit Defense 1/)
  expect(again.getByRole('button', { name: 'Remove Eldryon' })).toBeVisible()
  expect(again.queryByRole('button', { name: 'Remove Bellator' })).toBeNull()
})
it('allows catalog search and save beyond the former cutoff without a roster', async () => {
  launch('no-roster')
  const d = await edit('New lineup')
  fireEvent.change(d.getByRole('searchbox', { name: 'Find a hero' }), {
    target: { value: 'guest 65' }
  })
  fireEvent.click(d.getByRole('button', { name: 'Example guest 65' }))
  fireEvent.click(primary())
  expect(await screen.findByText('Defense 4 saved.')).toBeInTheDocument()
  const saved = await edit(/Edit Defense 4/)
  expect(
    saved.getByRole('button', { name: 'Remove Example guest 65' })
  ).toBeVisible()
})
it('keeps the editor open on interruption and permits retry', async () => {
  launch('team-save-error')
  const d = await edit(/Edit Defense 2/)
  const name = d.getByRole('textbox', { name: 'Lineup name' })
  fireEvent.change(name, { target: { value: 'Revised example' } })
  fireEvent.click(primary())
  expect(await d.findByRole('alert')).toHaveTextContent('edits are intact')
  expect(name).toHaveValue('Revised example')
  fireEvent.click(primary())
  expect(await screen.findByText('Revised example saved.')).toBeVisible()
})
it('confirms deletion and makes a failed attempt recoverable', async () => {
  launch('delete-error')
  const d = await edit(/Edit Defense 2/)
  const remove = d.getByRole('button', { name: 'Delete lineup' })
  async function confirm() {
    fireEvent.click(remove)
    const ask = await screen.findByRole('dialog', { name: 'Delete lineup?' })
    fireEvent.click(within(ask).getByRole('button', { name: 'Delete lineup' }))
  }
  await confirm()
  expect(await d.findByRole('alert')).toHaveTextContent('Couldn’t delete')
  await confirm()
  expect(await screen.findByText('HQ reserves deleted.')).toBeVisible()
  await waitFor(() =>
    expect(screen.queryByRole('button', { name: /Edit Defense 2/ })).toBeNull()
  )
  const newTeam = await edit('New lineup')
  expect(newTeam.getByRole('textbox', { name: 'Lineup name' })).toHaveValue(
    'Defense 2'
  )
})
it('honors a concurrent update only after discard confirmation', async () => {
  launch('team-conflict')
  const d = await edit(/Edit Defense 1/)
  fireEvent.change(d.getByRole('textbox', { name: 'Lineup name' }), {
    target: { value: 'My notes' }
  })
  fireEvent.click(primary())
  expect(await d.findByRole('alert')).toHaveTextContent('changed elsewhere')
  fireEvent.click(d.getByRole('button', { name: 'Reload lineups' }))
  const ask = await screen.findByRole('dialog', { name: 'Reload lineups?' })
  expect(exitWarning()).toBe(true)
  fireEvent.click(
    within(ask).getByRole('button', { name: 'Discard and reload' })
  )
  expect(await screen.findByText('Updated elsewhere')).toBeVisible()
  expect(exitWarning()).toBe(false)
})
