import {
  cleanup,
  render,
  screen,
  within,
  fireEvent,
  waitFor
} from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import UnifiedWebhookManager from '@/app/(dashboard)/leaderboards/components/UnifiedWebhookManager'
import InlineWebhookManager from '@/app/(dashboard)/leaderboards/components/InlineWebhookManager'
import { GuildWebhookDialog } from '@/app/(dashboard)/leaderboards/components/cluster-management/components/GuildWebhookDialog'
import { GuildDialog } from '@/app/(dashboard)/leaderboards/components/cluster-management/components/GuildDialog'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const address = [
  'https://discord.com',
  'api',
  'webhooks',
  '123',
  'example'
].join('/')
const saved = {
  id: 'example-destination',
  webhook_type: 'overall_leaderboard',
  webhook_url: '••••',
  enabled: true,
  thread_id: '1234'
}
const props = { clusterId: 'example cluster', active: true }
function reads(rows: unknown[] = [saved]) {
  return Response.json({ success: true, webhooks: rows })
}
function prepare(first: Response = reads()) {
  const calls = vi.fn().mockResolvedValueOnce(first)
  vi.stubGlobal('fetch', calls)
  return calls
}
const button = (name: RegExp | string) => screen.getByRole('button', { name })
const open = async (name: RegExp) =>
  fireEvent.click(await screen.findByRole('button', { name }))
const send = async () => {
  fireEvent.click(button('Send test'))
  return screen.findByRole('dialog', { name: /Send a test/ })
}
const confirm = (dialog: HTMLElement) =>
  fireEvent.click(within(dialog).getByRole('button', { name: 'Send test' }))

it('uses the cluster id alone and never infers empty settings from a failed response', async () => {
  const calls = prepare(
    new Response(null, { status: 503 })
  ).mockResolvedValueOnce(reads())
  render(<UnifiedWebhookManager {...props} />)
  expect(await screen.findByRole('alert')).toHaveTextContent(
    /load saved webhooks/i
  )
  expect(screen.queryByText('Not set')).toBeNull()
  fireEvent.click(button('Try again'))
  await screen.findByText('1 of 9 active')
  expect(calls).toHaveBeenCalledTimes(2)
  expect(calls.mock.calls[1]?.[0]).toBe(
    '/api/webhooks/save?cluster_id=example%20cluster'
  )
})
it('edits a forum thread without copying a masked URL, with a local error for invalid input', async () => {
  const calls = prepare().mockResolvedValueOnce(
    Response.json({ success: true, webhook: { ...saved, thread_id: '9876' } })
  )
  render(<UnifiedWebhookManager {...props} />)
  await open(/^Overall leaderboard/)
  const thread = screen.getByRole('textbox', {
    name: 'Overall leaderboard forum thread ID'
  })
  expect(thread).toHaveValue('1234')
  fireEvent.change(thread, { target: { value: 'some text' } })
  expect(thread).toHaveAttribute('aria-invalid', 'true')
  expect(button('Save changes')).toBeDisabled()
  fireEvent.change(thread, { target: { value: ' 9876 ' } })
  fireEvent.click(button('Save changes'))
  await screen.findByText('Changes saved.')
  expect(thread).toHaveValue('9876')
  expect(JSON.parse(calls.mock.calls[1]![1].body)).toEqual({
    cluster_id: props.clusterId,
    thread_id: '9876',
    enabled: true,
    webhook_type: saved.webhook_type
  })
})
it('confirms the destination and tests by saved id without a second write', async () => {
  const calls = prepare().mockResolvedValueOnce(
    Response.json({ success: true })
  )
  render(<UnifiedWebhookManager {...props} />)
  await open(/^Overall leaderboard/)
  const dialog = await send()
  expect(within(dialog).getByText(/thread ID/i)).toBeVisible()
  expect(dialog).not.toHaveTextContent(saved.webhook_url)
  expect(calls).toHaveBeenCalledTimes(1)
  confirm(dialog)
  await screen.findByText('Test message sent.')
  expect(calls).toHaveBeenCalledTimes(2)
  expect(calls.mock.calls[1]![0]).toBe('/api/webhooks/test')
  expect(JSON.parse(calls.mock.calls[1]![1].body)).toMatchObject({
    webhook_id: saved.id,
    custom_message: expect.stringContaining('Overall leaderboard')
  })
})
it('keeps an edited address masked between tabs and clears the old thread on replacement', async () => {
  const calls = prepare().mockResolvedValueOnce(
    new Response(null, { status: 503 })
  )
  const { rerender } = render(<UnifiedWebhookManager {...props} />)
  await open(/^Overall leaderboard/)
  fireEvent.click(button('Replace address'))
  const field = screen.getByLabelText('Overall leaderboard webhook URL')
  fireEvent.change(field, { target: { value: address } })
  expect(
    screen.getByRole('textbox', { name: 'Overall leaderboard forum thread ID' })
  ).toHaveValue('')
  fireEvent.click(button('Show Overall leaderboard URL'))
  expect(field).toHaveAttribute('type', 'text')
  rerender(<UnifiedWebhookManager {...props} active={false} />)
  rerender(<UnifiedWebhookManager {...props} />)
  expect(field).toHaveAttribute('type', 'password')
  fireEvent.click(button('Save changes'))
  await screen.findByText(/Couldn’t save/)
  expect(JSON.parse(calls.mock.calls[1]![1].body)).toMatchObject({
    webhook_url: address,
    thread_id: null
  })
  expect(field).toHaveValue(address)
  fireEvent.click(button('Discard'))
  expect(
    screen.getByRole('textbox', { name: 'Overall leaderboard forum thread ID' })
  ).toHaveValue('1234')
})
it('describes generated summaries without replacing their payload with a custom test', async () => {
  const calls = prepare(
    reads([{ ...saved, webhook_type: 'daily_summary', thread_id: null }])
  ).mockResolvedValueOnce(Response.json({ success: true }))
  render(<UnifiedWebhookManager {...props} />)
  await open(/^Daily summary/)
  const dialog = await send()
  expect(dialog).toHaveTextContent(/sample daily summary/i)
  confirm(dialog)
  await screen.findByText('Test message sent.')
  expect(JSON.parse(calls.mock.calls[1]![1].body)).toEqual({
    webhook_type: 'daily_summary',
    webhook_id: saved.id
  })
})
it('keeps scope, labels, and posting controls separate with both managers mounted', async () => {
  const calls = prepare().mockResolvedValueOnce(
    reads([{ ...saved, webhook_type: 'leaderboard' }])
  )
  render(
    <>
      <UnifiedWebhookManager {...props} />
      <GuildDialog
        title="Guild destinations"
        dirty={false}
        busy={false}
        onCancel={vi.fn()}
      >
        {() => (
          <InlineWebhookManager
            guildCode="EXAMPLE"
            guildName="Example"
            showProactiveTokenManagement={false}
          />
        )}
      </GuildDialog>
    </>
  )
  const guild = await screen.findByRole('dialog')
  fireEvent.click(
    await within(guild).findByRole('button', { name: /^Leaderboard/ })
  )
  expect(calls.mock.calls[1]?.[0]).toBe('/api/webhooks/save?guild_code=EXAMPLE')
  expect(within(guild).queryByText(/Proactive token/)).toBeNull()
  expect(within(guild).queryByText('Refresh now')).toBeNull()
  const ids = Array.from(document.querySelectorAll('[id]'), (el) => el.id)
  expect(new Set(ids).size).toBe(ids.length)
  fireEvent.click(within(guild).getByRole('button', { name: 'Send test' }))
  await screen.findByRole('dialog', { name: /Send a test/ })
  fireEvent.keyDown(document, { key: 'Escape' })
  await waitFor(() => expect(screen.getAllByRole('dialog')).toHaveLength(1))
  expect(guild).toBeVisible()
  expect(calls).toHaveBeenCalledTimes(2)
})

it('keeps one guild draft on dialog cancel and waits for an in-flight save', async () => {
  let finish!: (value: Response) => void
  const pending = new Promise<Response>((resolve) => {
    finish = resolve
  })
  const calls = prepare(
    reads([{ ...saved, webhook_type: 'leaderboard' }])
  ).mockReturnValueOnce(pending)
  const close = vi.fn()
  render(
    <GuildWebhookDialog
      guildCode="EXAMPLE"
      guildName="Vanguard"
      showProactiveTokenManagement
      onClose={close}
    />
  )
  await open(/^Leaderboard/)
  expect(button(/^Proactive token/)).toBeVisible()
  const toggle = screen.getByRole('switch', { name: 'Leaderboard delivery' })
  fireEvent.click(toggle)
  fireEvent.keyDown(document, { key: 'Escape' })
  expect(await screen.findByText('Discard changes?')).toBeVisible()
  fireEvent.click(button('Keep editing'))
  expect(toggle).toHaveAttribute('aria-checked', 'false')
  fireEvent.click(button('Save changes'))
  fireEvent.keyDown(document, { key: 'Escape' })
  expect(close).not.toHaveBeenCalled()
  expect(calls).toHaveBeenCalledTimes(2)
  finish(
    Response.json({
      success: true,
      webhook: { ...saved, webhook_type: 'leaderboard', enabled: false }
    })
  )
  await screen.findByText('Changes saved.')
  fireEvent.keyDown(document, { key: 'Escape' })
  expect(close).toHaveBeenCalledTimes(1)
})

it('never displays old cluster rows after the scope changes or a late read resolves', async () => {
  let finish!: (value: Response) => void
  const pending = new Promise<Response>((resolve) => {
    finish = resolve
  })
  const calls = vi
    .fn()
    .mockReturnValueOnce(pending)
    .mockResolvedValueOnce(reads([]))
  vi.stubGlobal('fetch', calls)
  const { rerender } = render(<UnifiedWebhookManager {...props} />)
  rerender(<UnifiedWebhookManager {...props} clusterId="second" />)
  await screen.findByText('0 of 9 active')
  finish(reads())
  await pending
  await open(/^Overall leaderboard/)
  expect(screen.getByLabelText('Overall leaderboard webhook URL')).toHaveValue(
    ''
  )
  expect(screen.queryByText('1 of 9 active')).toBeNull()
  expect(calls).toHaveBeenCalledTimes(2)
})
