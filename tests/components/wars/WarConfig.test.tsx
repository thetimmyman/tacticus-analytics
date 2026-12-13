import {
  cleanup,
  fireEvent,
  render,
  screen,
  within
} from '@testing-library/react'
import { afterEach, it, expect, vi } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import ConfigClient from '@/app/(dashboard)/wars/config/ConfigClient'
import {
  configScene,
  configTable,
  resetConfigExample
} from '../../../.storybook/fixtures/war-config'
const reads = vi.fn()
vi.mock('@/app/lib/db/client', () => ({
  dbClient: () => ({
    from: (table: string) => {
      reads(table)
      return configTable(configScene(), table)
    }
  })
}))
vi.mock('@/app/(dashboard)/wars/config/MyLineups', () => ({
  default: () => null
}))
afterEach(() => {
  cleanup()
  reads.mockClear()
  window.history.replaceState(null, '', '/')
})
function openConfig(scene: string) {
  window.history.replaceState(null, '', '/?id=ui-war-config--' + scene)
  resetConfigExample()
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } }
  })
  render(
    <QueryClientProvider client={client}>
      <ConfigClient
        userId="example-member"
        guildCode={scene === 'unguilded' ? '' : 'EXAMPLE'}
        userRole={scene === 'member' ? 'member' : 'officer'}
      />
    </QueryClientProvider>
  )
  return client
}
const button = (name: string | RegExp) => screen.getByRole('button', { name })
const tab = (name: string) => screen.getByRole('tab', { name })
const notes = () => screen.findByRole('textbox', { name: 'Strategy notes' })
const select = (name: string) =>
  fireEvent.click(screen.getByRole('radio', { name }))
const leaving = () =>
  !window.dispatchEvent(new Event('beforeunload', { cancelable: true }))
it('keeps notes on tab changes and shares the saved default with the planner', async () => {
  const client = openConfig('active')
  const input = await notes()
  expect(button('Save strategy')).toBeDisabled()
  expect(screen.getByRole('radio', { name: 'BF4' })).toHaveAttribute(
    'aria-checked',
    'true'
  )
  fireEvent.change(input, { target: { value: 'Keep two slots open.' } })
  select('BF1')
  fireEvent.click(tab('Manual import'))
  expect(leaving()).toBe(true)
  fireEvent.click(tab('Strategy'))
  expect(input).toHaveValue('Keep two slots open.')
  fireEvent.click(button('Save strategy'))
  expect(await screen.findByText('Strategy saved.')).toBeVisible()
  expect(client.getQueryData(['guildWarSettings', 'EXAMPLE'])).toEqual({
    preferred_battlefield_level: 1
  })
  expect(leaving()).toBe(false)
})
it('supports a first save and clearing an explicit level', async () => {
  const client = openConfig('new-guild')
  const input = await notes()
  expect(input).toHaveValue('')
  select('BF2')
  fireEvent.click(button('Save strategy'))
  expect(await screen.findByText('Strategy saved.')).toBeVisible()
  select('Auto')
  fireEvent.click(button('Save strategy'))
  expect(await screen.findByText('Strategy saved.')).toBeVisible()
  expect(client.getQueryData(['guildWarSettings', 'EXAMPLE'])).toEqual({
    preferred_battlefield_level: null
  })
})
it('keeps settings unavailable until a failed query can retry', async () => {
  openConfig('retry')
  const retry = await screen.findByRole('button', { name: 'Retry strategy' })
  expect(screen.queryByRole('textbox')).toBeNull()
  fireEvent.click(retry)
  expect(await notes()).toBeVisible()
})
it('preserves unsaved changes after failed saves', async () => {
  openConfig('save-error')
  const input = await notes()
  fireEvent.change(input, { target: { value: 'Save this note.' } })
  fireEvent.click(button('Save strategy'))
  expect(await screen.findByRole('alert')).toHaveTextContent('Couldn’t save')
  expect(input).toHaveValue('Save this note.')
  fireEvent.click(button('Save strategy'))
  expect(await screen.findByText('Strategy saved.')).toBeInTheDocument()
})
it('reloads a concurrent change only after explicit confirmation', async () => {
  openConfig('conflict')
  const input = await notes()
  fireEvent.change(input, { target: { value: 'My edit.' } })
  fireEvent.click(button('Save strategy'))
  expect(await screen.findByRole('alert')).toHaveTextContent('changed')
  expect(input).toHaveValue('My edit.')
  fireEvent.click(button('Reload strategy'))
  const dialog = within(await screen.findByRole('dialog'))
  fireEvent.click(dialog.getByRole('button', { name: 'Discard and reload' }))
  expect(
    await screen.findByDisplayValue('New plan from another officer.')
  ).toBeVisible()
  expect(leaving()).toBe(false)
})
it('starts members at their personal lineups and explains who can edit the guild strategy', () => {
  openConfig('member')
  expect(tab('My lineups')).toHaveAttribute('aria-selected', 'true')
  fireEvent.click(tab('Strategy'))
  expect(screen.getByText(/Officers and leaders/)).toBeInTheDocument()
  expect(reads).not.toHaveBeenCalledWith('guild_war_settings')
  expect(screen.queryByRole('textbox')).toBeNull()
})
it('does not load guild settings without a guild', () => {
  openConfig('unguilded')
  expect(screen.getByText(/Join a guild/)).toBeInTheDocument()
  expect(reads).not.toHaveBeenCalled()
})
