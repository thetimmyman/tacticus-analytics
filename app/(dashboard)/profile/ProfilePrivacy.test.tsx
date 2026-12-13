import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  act,
  render,
  renderHook,
  screen,
  waitFor,
  within
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useDataExport } from './useDataExport'
import DeleteAccountButton from './DeleteAccountButton'
import RequestMyDataButton from './RequestMyDataButton'

vi.mock('@/app/lib/db/client', () => ({ dbClient: () => ({ auth: {} }) }))
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const path = '/api/gdpr/my-data'
const requestId = '00000000-0000-4000-8000-000000000012'
const check = path + '/' + requestId
const downloadUrl = 'https://data.example.invalid/export.json'
const completed = { status: 'completed', requestId }
const ready = () => Response.json({ ...completed, downloadUrl })
const pending = () => Response.json({ status: 'pending', requestId })
const unavailable = () => Response.json({}, { status: 503 })

function setup(local = false) {
  const user = userEvent.setup()
  const send = vi.fn<typeof fetch>()
  vi.stubGlobal('fetch', send)
  render(<RequestMyDataButton local={local} />)
  const open = () =>
    user.click(
      screen.getByRole('button', {
        name: local ? 'Export Local Profile Data' : 'Request My Data (GDPR)'
      })
    )
  const choose = (name: string) =>
    user.click(within(screen.getByRole('dialog')).getByRole('button', { name }))
  return { send, user, open, choose }
}

describe('Personal data', () => {
  it('polls serially, pauses after a minute and resumes the original request', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const send = vi.fn<typeof fetch>().mockImplementation(async () => pending())
    vi.stubGlobal('fetch', send)
    const { result } = renderHook(() => useDataExport(false))
    await act(async () => {
      result.current.changeOpen(true)
    })
    await act(async () => {
      await result.current.request()
    })
    expect(send).toHaveBeenCalledTimes(2)
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2999)
    })
    expect(send).toHaveBeenCalledTimes(2)
    await act(async () => {
      await vi.advanceTimersByTimeAsync(57001)
    })
    expect(result.current.state.kind).toBe('checkError')
    const count = send.mock.calls.length
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60000)
    })
    expect(send).toHaveBeenCalledTimes(count)
    send.mockResolvedValueOnce(ready())
    await act(async () => {
      result.current.retry()
    })
    expect(result.current.state.kind).toBe('ready')
    expect(
      send.mock.calls.filter(([, init]) => init?.method === 'POST')
    ).toHaveLength(1)
  })
  it('checks a completed response without a link again and retains the same request', async () => {
    const { send, open, choose } = setup()
    send
      .mockResolvedValueOnce(pending())
      .mockResolvedValueOnce(Response.json(completed))
      .mockResolvedValueOnce(ready())
    await open()
    await choose('Request My Data')
    await screen.findByRole('alert')
    expect(screen.queryByRole('link')).toBeNull()
    await choose('Check again')
    expect(
      await screen.findByRole('link', { name: 'Download JSON' })
    ).toBeTruthy()
    expect(send.mock.calls.map(([url]) => url)).toEqual([path, check, check])
  })
  it('retries unavailable local history without creating an export', async () => {
    const { send, open, choose } = setup(true)
    send
      .mockResolvedValueOnce(unavailable())
      .mockResolvedValueOnce(Response.json({ status: 'idle', requestId: null }))
    await open()
    expect((await screen.findByRole('alert')).textContent).toMatch(
      /local export/i
    )
    await choose('Check again')
    expect(
      await screen.findByRole('button', { name: 'Request My Data' })
    ).toBeTruthy()
    expect(send.mock.calls.map(([, init]) => init?.method ?? 'GET')).toEqual([
      'GET',
      'GET'
    ])
  })

  it('gets the download link even when creation already says completed', async () => {
    const { send, open, choose } = setup()
    send
      .mockResolvedValueOnce(Response.json(completed))
      .mockResolvedValueOnce(ready())
    await open()
    expect(send).not.toHaveBeenCalled()
    await choose('Request My Data')
    const link = await screen.findByRole('link', { name: 'Download JSON' })
    expect(link.getAttribute('href')).toBe(downloadUrl)
    expect(link.getAttribute('target')).toBe('_blank')
    expect(
      send.mock.calls.map(([url, init]) => [url, init?.method ?? 'GET'])
    ).toEqual([
      [path, 'POST'],
      [check, 'GET']
    ])
    await choose('New export')
    expect(screen.queryByRole('link')).toBeNull()
    expect(send).toHaveBeenCalledTimes(2)
  })
  it('retries a failed check without creating another request', async () => {
    const { send, open, choose } = setup()
    send
      .mockResolvedValueOnce(pending())
      .mockResolvedValueOnce(unavailable())
      .mockResolvedValueOnce(ready())
    await open()
    await choose('Request My Data')
    expect((await screen.findByRole('alert')).textContent).toMatch(/check/i)
    await choose('Check again')
    expect(
      await screen.findByRole('link', { name: 'Download JSON' })
    ).toBeTruthy()
    expect(send.mock.calls.map(([url]) => url)).toEqual([path, check, check])
  })
  it('dismisses a pending export and checks the same job on return, ignoring the old response', async () => {
    const { send, user, open, choose } = setup()
    let release!: (r: Response) => void
    const slow = new Promise<Response>((resolve) => {
      release = resolve
    })
    send
      .mockResolvedValueOnce(pending())
      .mockReturnValueOnce(slow)
      .mockResolvedValueOnce(ready())
    await open()
    await choose('Request My Data')
    await waitFor(() => expect(send).toHaveBeenCalledTimes(2))
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(send.mock.calls[1]?.[1]?.signal?.aborted).toBe(true)
    await open()
    const link = await screen.findByRole('link', { name: 'Download JSON' })
    await act(async () => {
      release(unavailable())
      await slow
    })
    expect(link.isConnected).toBe(true)
    expect(send.mock.calls.map(([url]) => url)).toEqual([path, check, check])
  })
  it('never shows an expired file as ready', async () => {
    const { send, open, choose } = setup()
    send.mockResolvedValueOnce(pending()).mockResolvedValueOnce(
      Response.json({
        ...completed,
        downloadUrl,
        expiresAt: '2000-01-01T00:00:00Z'
      })
    )
    await open()
    await choose('Request My Data')
    expect((await screen.findByRole('alert')).textContent).toMatch(/expired/i)
    expect(screen.queryByRole('link')).toBeNull()
    await choose('New export')
    expect(screen.getByRole('button', { name: 'Request My Data' })).toBeTruthy()
  })
  it('restores a local export with the session download and no new request', async () => {
    const { send, open } = setup(true)
    send
      .mockResolvedValueOnce(
        Response.json({ ...completed, downloadUrl: check + '/download' })
      )
      .mockResolvedValueOnce(
        Response.json({ ...completed, downloadUrl: check + '/download' })
      )
    await open()
    const link = await screen.findByRole('link', { name: 'Download JSON' })
    expect(link.getAttribute('href')).toBe(check + '/download')
    expect(link.getAttribute('download')).toBe('local-profile-data.json')
    expect(link.getAttribute('target')).toBeNull()
    expect(
      send.mock.calls.map(([url, init]) => [url, init?.method ?? 'GET'])
    ).toEqual([
      [path, 'GET'],
      [check, 'GET']
    ])
  })
  it('clears the confirmation text on Escape and restores focus to Delete Account', async () => {
    const user = userEvent.setup()
    const send = vi.fn()
    vi.stubGlobal('fetch', send)
    render(<DeleteAccountButton userId="example-member" />)
    const trigger = screen.getByRole('button', { name: 'Delete Account' })
    await user.click(trigger)
    await user.type(screen.getByRole('textbox'), 'DELETE')
    expect(
      screen
        .getByRole('button', { name: 'Permanently Delete' })
        .hasAttribute('disabled')
    ).toBe(false)
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await waitFor(() => expect(document.activeElement).toBe(trigger))
    await user.click(trigger)
    expect((screen.getByRole('textbox') as HTMLInputElement).value).toBe('')
    expect(
      screen
        .getByRole('button', { name: 'Permanently Delete' })
        .hasAttribute('disabled')
    ).toBe(true)
    expect(send).not.toHaveBeenCalled()
  })
})
