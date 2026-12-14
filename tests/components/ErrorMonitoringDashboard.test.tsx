import { afterEach, describe, it, expect, vi } from 'vitest'
import {
  render,
  fireEvent,
  screen,
  waitFor,
  act,
  cleanup
} from '@testing-library/react'
import { ErrorMonitoringDashboard } from '@/app/(dashboard)/error-monitoring/ErrorMonitoringDashboard'
import ErrorMonitoringPage from '@/app/(dashboard)/error-monitoring/page'
import {
  refreshInterval,
  requestTimeout
} from '@/app/(dashboard)/_components/monitor-report'
import { requireRole } from '@/app/lib/auth'

vi.mock('@/app/lib/auth', () => ({ requireRole: vi.fn() }))
const sample = {
  api_calls_24h: 1024,
  errors_24h: 13,
  last_poll_at: '2026-01-12T03:40:01.987654+00:00',
  poll_cadence_seconds: 60
}
const data = () => Response.json(sample)
const button = (name: RegExp) => screen.getByRole('button', { name })
const refresh = () => fireEvent.click(button(/Refresh|Retry/))
const download = () => button(/Export summary/)
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.clearAllMocks()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe('Webhook health report', () => {
  it('keeps the leader guard and leaves the remote report out of desktop', async () => {
    vi.stubEnv('NEXT_PUBLIC_RUNTIME_PROFILE', 'desktop')
    const fetcher = vi.fn()
    vi.stubGlobal('fetch', fetcher)
    render(await ErrorMonitoringPage())
    expect(requireRole).toHaveBeenCalledWith('leader')
    expect(screen.getByText(/hosted app/i)).toBeTruthy()
    expect(fetcher).not.toHaveBeenCalled()
  })

  it('uses the platform snapshot, with scope, definitions and links to real actions', async () => {
    const fetcher = vi.fn(async () => data())
    vi.stubGlobal('fetch', fetcher)
    render(await ErrorMonitoringPage())
    expect(requireRole).toHaveBeenCalledWith('leader')
    expect(await screen.findByText('1,024')).toBeTruthy()
    expect(fetcher).toHaveBeenCalledWith(
      '/api/health/telemetry',
      expect.objectContaining({
        cache: 'no-store',
        signal: expect.any(AbortSignal)
      })
    )
    expect(screen.getByText('13')).toBeTruthy()
    expect(screen.getByText('1.3%')).toBeTruthy()
    expect(screen.getByText(/Jan 12, 2026, 03:40:01 UTC/)).toBeTruthy()
    expect(screen.getAllByText(/all guilds/i).length).toBeGreaterThan(0)
    expect(screen.getByText(/suppressed/i)).toBeTruthy()
    expect(screen.queryByText(/real-time|simulated|provider calls/i)).toBeNull()
    expect(
      screen.getByRole('link', { name: /Guild settings/i })
    ).toHaveAttribute('href', '/guild-settings')
    expect(
      screen.getByRole('link', { name: /service status/i })
    ).toHaveAttribute('href', '/status')
    expect(download()).not.toBeDisabled()
  })

  it('distinguishes no entries from zero failures and a missing sync', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(
          Response.json({ api_calls_24h: 0, errors_24h: 0, last_poll_at: null })
        )
        .mockResolvedValueOnce(Response.json({ ...sample, errors_24h: 0 }))
    )
    render(<ErrorMonitoringDashboard />)
    expect(await screen.findByText(/No webhook logs/i)).toBeTruthy()
    expect(screen.getByText(/No successful sync recorded/i)).toBeTruthy()
    expect(screen.queryByText('0%')).toBeNull()
    refresh()
    expect(await screen.findByText('0%')).toBeTruthy()
    expect(screen.queryByText(/No webhook logs/i)).toBeNull()
  })
  it('holds exports during refresh, marks previous results and clears them on denied access', async () => {
    let finish!: (data: Response) => void
    const wait = new Promise<Response>((resolve) => {
      finish = resolve
    })
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(data())
      .mockReturnValueOnce(wait)
      .mockResolvedValueOnce(new Response(null, { status: 403 }))
      .mockResolvedValueOnce(data())
    vi.stubGlobal('fetch', fetcher)
    render(<ErrorMonitoringDashboard />)
    await screen.findByText('1,024')
    refresh()
    expect(download()).toBeDisabled()
    refresh()
    expect(fetcher).toHaveBeenCalledTimes(2)
    finish(new Response(null, { status: 503 }))
    expect(await screen.findByText(/previous snapshot/i)).toBeTruthy()
    expect(screen.getByText('1,024')).toBeTruthy()
    expect(download()).toBeDisabled()
    refresh()
    await waitFor(() => expect(screen.queryByText('1,024')).toBeNull())
    expect(screen.getByText(/access/i)).toBeTruthy()
    expect(download()).toBeDisabled()
    refresh()
    await screen.findByText('1,024')
    expect(download()).not.toBeDisabled()
  })

  it('allows a retry after a timeout and ignores a late response', async () => {
    vi.useFakeTimers()
    let finish!: (data: Response) => void
    const fetcher = vi
      .fn()
      .mockImplementationOnce(
        () =>
          new Promise<Response>((resolve) => {
            finish = resolve
          })
      )
      .mockResolvedValueOnce(data())
      .mockResolvedValueOnce(data())
    vi.stubGlobal('fetch', fetcher)
    render(<ErrorMonitoringDashboard />)
    await act(async () => vi.advanceTimersByTimeAsync(requestTimeout))
    expect(fetcher.mock.calls[0]?.[1].signal.aborted).toBe(true)
    expect(download()).toBeDisabled()
    await act(async () => {
      refresh()
    })
    await act(async () =>
      finish(Response.json({ ...sample, api_calls_24h: 10000 }))
    )
    expect(screen.getByText('1,024')).toBeTruthy()
    await act(async () => vi.advanceTimersByTimeAsync(refreshInterval))
    expect(fetcher).toHaveBeenCalledTimes(3)
  })
  it('waits for a visible tab before refreshing a background report', async () => {
    vi.useFakeTimers()
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(false)
    const fetcher = vi.fn(async () => data())
    vi.stubGlobal('fetch', fetcher)
    render(<ErrorMonitoringDashboard />)
    await act(async () => vi.advanceTimersByTimeAsync(0))
    expect(screen.getByText('1,024')).toBeTruthy()
    hidden.mockReturnValue(true)
    await act(async () => vi.advanceTimersByTimeAsync(refreshInterval))
    expect(fetcher).toHaveBeenCalledTimes(1)
    hidden.mockReturnValue(false)
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    expect(fetcher).toHaveBeenCalledTimes(2)
  })
  it('checks for expiry before downloading and recovers when file creation fails', async () => {
    vi.useFakeTimers()
    const fetcher = vi.fn(async () => data())
    vi.stubGlobal('fetch', fetcher)
    const make = vi.spyOn(URL, 'createObjectURL').mockImplementation(() => {
      throw new Error('No download')
    })
    render(<ErrorMonitoringDashboard />)
    await act(async () => vi.advanceTimersByTimeAsync(0))
    vi.setSystemTime(Date.now() + refreshInterval)
    await act(async () => {
      fireEvent.click(download())
    })
    expect(make).not.toHaveBeenCalled()
    expect(fetcher).toHaveBeenCalledTimes(2)
    fireEvent.click(download())
    expect(screen.getByText(/couldn’t start the download/i)).toBeTruthy()
    expect(download()).not.toBeDisabled()
  })
  it('aborts outstanding work on exit and refuses an inconsistent snapshot', async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ ...sample, errors_24h: 2000 }))
      .mockImplementationOnce(() => new Promise(() => {}))
    vi.stubGlobal('fetch', fetcher)
    const view = render(<ErrorMonitoringDashboard />)
    expect(await screen.findByText(/couldn’t load/i)).toBeTruthy()
    expect(download()).toBeDisabled()
    expect(screen.queryByText('1,024')).toBeNull()
    refresh()
    view.unmount()
    expect(fetcher.mock.calls[1]?.[1].signal.aborted).toBe(true)
  })
})
