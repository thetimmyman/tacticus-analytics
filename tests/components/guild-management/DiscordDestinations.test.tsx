import { afterEach, describe, it, expect, vi } from 'vitest'
import {
  fireEvent,
  render,
  screen,
  within,
  waitFor
} from '@testing-library/react'
import { WebhookSettings } from '@/app/(dashboard)/guild-management/settings/WebhookSettings'
import { RoleReconcilerSettings } from '@/app/(dashboard)/guild-management/settings/RoleReconcilerSettings'

const fixedToast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }))
vi.mock('@/app/hooks/useToast', () => ({
  useToast: () => ({ toast: fixedToast })
}))

afterEach(() => {
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

const saved = {
  id: 'example-webhook',
  webhook_type: 'leaderboard',
  webhook_url: '••••',
  description: null,
  enabled: true,
  thread_id: 'example-thread'
}
const props = {
  guildCode: 'EXAMPLE',
  guildName: 'Example Guild',
  canManage: true
}
const button = (name: string | RegExp) => screen.getByRole('button', { name })
async function openSaved() {
  fireEvent.click(await screen.findByRole('button', { name: /^Leaderboard/ }))
}
function fixture() {
  const request = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ success: true, webhooks: [saved] }))
  vi.stubGlobal('fetch', request)
  return request
}

describe('Discord destinations', () => {
  it('changes reminder timing without replacing a saved address', async () => {
    const reminder = { ...saved, webhook_type: 'season_end', thread_id: '42' }
    const request = vi
      .fn()
      .mockResolvedValueOnce(
        Response.json({ success: true, webhooks: [reminder] })
      )
      .mockResolvedValueOnce(
        Response.json({
          success: true,
          webhook: { ...reminder, reminder_minutes: 120 }
        })
      )
    vi.stubGlobal('fetch', request)
    render(<WebhookSettings {...props} />)
    fireEvent.click(
      await screen.findByRole('button', { name: /^Season end reminder/ })
    )
    const lead = screen.getByRole('combobox', {
      name: /Send before Guild Raids close/
    })
    expect(lead).toHaveValue('90')
    fireEvent.change(lead, { target: { value: '120' } })
    expect(button('Save changes')).toBeEnabled()
    fireEvent.click(button('Save changes'))
    await screen.findByText('Changes saved.')
    const body = JSON.parse(request.mock.calls[1]![1].body)
    expect(body).toMatchObject({
      guild_code: props.guildCode,
      webhook_type: 'season_end',
      thread_id: '42',
      reminder_minutes: 120,
      reminder_role_id: null
    })
    expect(body).not.toHaveProperty('webhook_url')
  })
  it('distinguishes failed reads from a guild with no destinations and supports retry', async () => {
    const request = vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 503 }))
      .mockResolvedValueOnce(Response.json({ success: true, webhooks: [] }))
    vi.stubGlobal('fetch', request)
    render(<WebhookSettings {...props} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }))
    await openSaved()
    expect(screen.getByLabelText('Leaderboard webhook URL')).toHaveValue('')
    expect(button('Send test')).toBeDisabled()
    expect(request).toHaveBeenCalledTimes(2)
  })
  it('keeps the saved address and thread when changing delivery, never submits masking characters', async () => {
    const request = fixture().mockResolvedValueOnce(
      Response.json({ success: true, webhook: { ...saved, enabled: false } })
    )
    const onStatusChange = vi.fn()
    render(<WebhookSettings {...props} onStatusChange={onStatusChange} />)
    await openSaved()
    fireEvent.click(
      screen.getByRole('switch', { name: 'Leaderboard delivery' })
    )
    expect(button('Save changes')).toBeEnabled()
    fireEvent.click(button('Save changes'))
    await screen.findByText('Changes saved.')
    const payload = JSON.parse(request.mock.calls[1]![1].body)
    expect(payload).toMatchObject({
      guild_code: 'EXAMPLE',
      enabled: false,
      thread_id: 'example-thread',
      webhook_type: 'leaderboard'
    })
    expect(payload).not.toHaveProperty('webhook_url')
    await waitFor(() => expect(onStatusChange).toHaveBeenLastCalledWith(false))
    expect(request).toHaveBeenCalledTimes(2)
  })
  it('requires confirmation for a message to the saved channel and cancels safely', async () => {
    const request = fixture()
    render(<WebhookSettings {...props} />)
    await openSaved()
    fireEvent.click(button('Send test'))
    const confirm = await screen.findByRole('dialog', { name: /Send a test/ })
    expect(within(confirm).getByText(/saved channel/i)).toBeVisible()
    fireEvent.click(within(confirm).getByRole('button', { name: 'Cancel' }))
    expect(request).toHaveBeenCalledTimes(1)
  })
  it('keeps typed values separate and tests a draft using the replacement address alone', async () => {
    const request = fixture().mockResolvedValueOnce(
      Response.json({ success: true })
    )
    const draft = [
      'https://discord.com',
      'api',
      'webhooks',
      '123',
      'example'
    ].join('/')
    render(<WebhookSettings {...props} />)
    await openSaved()
    fireEvent.click(button('Replace address'))
    const input = screen.getByLabelText('Leaderboard webhook URL')
    expect(input).toHaveAttribute('type', 'password')
    expect(input).toHaveValue('')
    fireEvent.change(input, { target: { value: draft } })
    fireEvent.click(button('Send test'))
    const dialog = await screen.findByRole('dialog', { name: /Send a test/ })
    expect(within(dialog).getByText(/new address/i)).toBeVisible()
    expect(within(dialog).queryByText(draft)).toBeNull()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send test' }))
    await screen.findByText('Test message sent.')
    const data = JSON.parse(request.mock.calls[1]![1].body)
    expect(data.webhook_url).toBe(draft)
    expect(data).not.toHaveProperty('webhook_id')
    expect(input).toHaveValue(draft)
    expect(button('Save changes')).toBeEnabled()
  })
  it('requires a separate confirmation to clear a destination and keeps the saved one on failure', async () => {
    const request = fixture().mockResolvedValueOnce(
      new Response(null, { status: 503 })
    )
    render(<WebhookSettings {...props} />)
    await openSaved()
    fireEvent.click(button('Remove address'))
    const dialog = await screen.findByRole('dialog', { name: /Remove/ })
    expect(request).toHaveBeenCalledTimes(1)
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Remove address' })
    )
    await screen.findByText(/Couldn’t save/)
    expect(button('Replace address')).toBeEnabled()
    expect(JSON.parse(request.mock.calls[1]![1].body)).toMatchObject({
      webhook_url: null,
      thread_id: null,
      enabled: false
    })
  })
  it('keeps edits after a failed save and allows a local discard', async () => {
    const request = fixture().mockResolvedValueOnce(
      Response.json({ success: false })
    )
    render(<WebhookSettings {...props} />)
    await openSaved()
    const toggle = screen.getByRole('switch', { name: 'Leaderboard delivery' })
    fireEvent.click(toggle)
    fireEvent.click(button('Save changes'))
    await screen.findByText(/Couldn’t save/)
    expect(toggle).toHaveAttribute('aria-checked', 'false')
    fireEvent.click(button('Discard'))
    expect(toggle).toHaveAttribute('aria-checked', 'true')
    expect(request).toHaveBeenCalledTimes(2)
  })
  it('does not show the proactive destination unless the feature is available', async () => {
    fixture()
    render(<WebhookSettings {...props} canManage={false} />)
    await openSaved()
    expect(screen.queryByText(/Proactive token/i)).toBeNull()
    expect(screen.getByRole('switch')).toBeDisabled()
    expect(button('Send test')).toBeDisabled()
  })
})

describe('Team roles', () => {
  it('keeps failed reads distinct from paused automation and restores the saved tier after a failed request', async () => {
    const request = vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 503 }))
      .mockResolvedValueOnce(
        Response.json({
          auto_role_assign_enabled: true,
          auto_role_assign_tier: 'strong',
          thresholds: { optimal: 95, strong: 75, suitable: 55 }
        })
      )
      .mockRejectedValueOnce(new Error('Unavailable'))
    vi.stubGlobal('fetch', request)
    render(<RoleReconcilerSettings guildCode="EXAMPLE" canManage />)
    const retry = await screen.findByRole('button', { name: 'Try again' })
    expect(screen.queryByRole('switch')).toBeNull()
    fireEvent.click(retry)
    expect(
      await screen.findByRole('switch', { name: /Assign team roles/i })
    ).toHaveAttribute('aria-checked', 'true')
    fireEvent.click(screen.getByRole('radio', { name: /Optimal/ }))
    await waitFor(() =>
      expect(screen.getByRole('radio', { name: /Strong.*75%/ })).toBeChecked()
    )
    expect(screen.getByRole('alert')).toHaveTextContent(/couldn’t save/i)
  })
})
