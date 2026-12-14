import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import ApiKeyManagementClient from '@/app/(dashboard)/api-keys/ApiKeyManagementClient'

const initialConfig = {
  id: 5,
  guild_code: 'EXAMPLE',
  display_name: 'Example guild',
  api_key_is_valid: false,
  has_api_key: true,
  api_key_last_validated: null,
  updated_at: null,
  enabled: true
}
const page = () =>
  render(<ApiKeyManagementClient initialConfig={initialConfig} canRemove />)
const button = (name: string) => screen.getByRole('button', { name })
const field = () => screen.getByLabelText('Guild API Key') as HTMLInputElement
const fill = (value = 'example input') =>
  fireEvent.change(field(), { target: { value } })
const reply = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status })
afterEach(() => vi.restoreAllMocks())

describe('connection feedback', () => {
  it('keeps the last completed sync separate from a new request, then takes a fresh server reading', async () => {
    const refresh = vi.fn()
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      reply({
        success: true,
        verified_at: '2026-02-14T11:11:00Z',
        details: { validated: true, syncTriggered: true }
      })
    )
    const old = {
      ...initialConfig,
      auto_sync_enabled: false,
      last_successful_sync: '2026-02-10T00:00:00Z'
    }
    const { rerender } = render(
      <ApiKeyManagementClient
        initialConfig={old}
        canRemove
        refreshAction={refresh}
      />
    )
    expect(screen.getByText('Off')).toBeInTheDocument()
    fill()
    fireEvent.click(button('Save API Key'))
    expect(
      await screen.findByText(/A guild sync was requested/)
    ).toBeInTheDocument()
    expect(refresh).toHaveBeenCalledTimes(1)
    expect(screen.getByText('On')).toBeInTheDocument()
    expect(screen.getByTestId('last-sync-display')).toHaveAttribute(
      'dateTime',
      old.last_successful_sync
    )
    const fresh = {
      ...old,
      api_key_is_valid: true,
      auto_sync_enabled: true,
      last_successful_sync: '2026-02-14T12:00:00Z'
    }
    rerender(
      <ApiKeyManagementClient
        initialConfig={fresh}
        canRemove
        refreshAction={refresh}
      />
    )
    expect(screen.getByTestId('last-sync-display')).toHaveAttribute(
      'dateTime',
      fresh.last_successful_sync
    )
    const remove = button('Remove API Key')
    remove.focus()
    fireEvent.click(remove)
    fireEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' })
    )
    expect(remove).toHaveFocus()
    fireEvent.click(button('Refresh status'))
    expect(refresh).toHaveBeenCalledTimes(2)
  })

  it('keeps blank text separate from removal, masks on submit and waits for the save result', async () => {
    let finish!: (response: Response) => void
    const deferred = new Promise<Response>((resolve) => {
      finish = resolve
    })
    const fetcher = vi.spyOn(globalThis, 'fetch').mockReturnValueOnce(deferred)
    page()
    fill('   ')
    expect(button('Save API Key')).toBeDisabled()
    expect(button('Replace + Verify')).toBeDisabled()
    fill()
    fireEvent.click(button('Show key'))
    expect(field().type).toBe('text')
    fireEvent.click(button('Save API Key'))
    expect(field().type).toBe('password')
    expect(field()).toBeDisabled()
    expect(button('Replace + Verify')).toBeDisabled()
    expect(button('Remove API Key')).toBeDisabled()
    expect(fetcher).toHaveBeenCalledTimes(1)
    await act(async () => {
      finish(
        reply({
          success: true,
          verified_at: '2026-01-10T08:00:00Z',
          details: { validated: true, syncTriggered: false }
        })
      )
      await deferred
    })
    expect(
      await screen.findByText(/No immediate sync was confirmed/)
    ).toBeInTheDocument()
    expect(screen.getByTestId('last-verified-display')).toHaveAttribute(
      'dateTime',
      '2026-01-10T08:00:00Z'
    )
    expect(field().value).toBe('')
    expect(screen.getByText('Verified')).toBeInTheDocument()
    fill()
    expect(screen.queryByText(/No immediate sync was confirmed/)).toBeNull()
  })
  it('shows a sync request distinctly from a completed sync', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      reply({
        success: true,
        verified_at: '2026-01-10T08:00:00Z',
        details: { validated: true, syncTriggered: true }
      })
    )
    page()
    fill()
    fireEvent.click(button('Save API Key'))
    expect(
      await screen.findByText(/A guild sync was requested/)
    ).toBeInTheDocument()
    expect(screen.queryByText(/sync completed/i)).toBeNull()
  })
  it('keeps failed text masked, allows clearing it and never echoes the draft in an alert', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      reply({ error: { message: 'Rejected example input' } }, 400)
    )
    page()
    fill()
    fireEvent.click(button('Show key'))
    fireEvent.click(button('Replace + Verify'))
    const alert = await screen.findByRole('alert')
    expect(alert).not.toHaveTextContent('example input')
    expect(field().value).toBe('example input')
    expect(field().type).toBe('password')
    const focusedAfterReset: boolean[] = []
    const input = field()
    input.addEventListener('focus', () => {
      focusedAfterReset.push(
        input.value === '' && input.type === 'password' && !alert.isConnected
      )
    })
    fireEvent.click(button('Clear field'))
    expect(field().value).toBe('')
    expect(field()).toHaveFocus()
    expect(focusedAfterReset).toEqual([true])
  })
  it('only disconnects after confirmation and never sends a pending draft with removal', async () => {
    const fetcher = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(reply({ success: true, removed: true }))
    page()
    fill()
    fireEvent.click(button('Remove API Key'))
    fireEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' })
    )
    expect(fetcher).not.toHaveBeenCalled()
    fireEvent.click(button('Remove API Key'))
    fireEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: 'Remove key'
      })
    )
    expect(await screen.findByText(/Guild API key removed/)).toBeInTheDocument()
    expect(JSON.parse(String(fetcher.mock.calls[0]?.[1]?.body))).toEqual({
      guild_code: 'EXAMPLE',
      remove: true
    })
    expect(button('Remove API Key')).toBeDisabled()
    expect(field()).toHaveValue('')
    expect(screen.getByTestId('last-verified-display')).toHaveTextContent(
      'Never'
    )
  })
  it('does not announce success on an empty or ambiguous response', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(null, { status: 204 })
    )
    page()
    fill()
    fireEvent.click(button('Save API Key'))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      /couldn’t confirm/i
    )
    expect(screen.queryByText(/updated successfully/i)).toBeNull()
    expect(field()).toHaveValue('example input')
  })
})
