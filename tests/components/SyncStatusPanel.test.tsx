import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  render,
  screen,
  fireEvent,
  waitFor,
  within
} from '@testing-library/react'
import { useEffect } from 'react'
import { SyncStatusPanel } from '@/app/components/ui/SyncStatusPanel'
import {
  StatusSlot,
  HostedStatusScope,
  CornerDockProvider,
  useCornerDock
} from '@/app/providers/CornerDockContext'

const mockToastError = vi.fn()
const mockToastSuccess = vi.fn()
const mockToastWarning = vi.fn()
let mockGuildCode = ''

vi.mock('@/app/hooks/useToast', () => ({
  useToast: () => ({
    toast: {
      success: mockToastSuccess,
      error: mockToastError,
      info: vi.fn(),
      warning: mockToastWarning
    }
  })
}))

vi.mock('@/app/hooks/useClusterContext', () => ({
  useGuildCode: () => mockGuildCode
}))

vi.mock('@/app/lib/logging/client', () => ({
  createComponentLogger: () => ({
    warn: vi.fn(),
    error: vi.fn()
  })
}))

/** `current` under 2h, `overdue` over 6h against a 1-hour cadence. */
function freshnessResponse(ageSeconds: number | null) {
  return {
    ok: true,
    status: 200,
    json: async () => ({
      feeds: [{ key: 'raid', ageSeconds, cadenceSeconds: 3600 }],
      guildCode: 'GUILD'
    })
  }
}

const syncFailed = {
  ok: false,
  status: 500,
  json: async () => ({ error: 'Sync failed' })
}

const syncOk = {
  ok: true,
  status: 200,
  json: async () => ({ success: true, battles_synced: 0 })
}

/** Routes by URL so the ingest feed and manual sync can disagree. */
function mockFetch(options: {
  freshness?: unknown
  sync?: unknown
  health?: unknown
}): ReturnType<typeof vi.fn> {
  const fn = vi.fn(async (url: string, _init?: RequestInit) => {
    if (String(url).includes('/api/sync/freshness')) {
      return options.freshness ?? freshnessResponse(null)
    }
    if (String(url) === '/api/health/status')
      return options.health ?? syncFailed
    return options.sync ?? syncFailed
  })
  global.fetch = fn as unknown as typeof fetch
  return fn
}

function RegisteredDockProbe() {
  const { dockActive, registerDock } = useCornerDock()

  useEffect(() => registerDock(), [registerDock])

  return <div>{dockActive ? 'dock active' : 'dock inactive'}</div>
}

async function expandPanel() {
  const toggle = await screen.findByRole('button', {
    name: /open sync status panel/i
  })
  fireEvent.click(toggle)
}

describe('SyncStatusPanel', () => {
  beforeEach(() => {
    mockGuildCode = ''
    mockToastError.mockClear()
    mockToastSuccess.mockClear()
    mockToastWarning.mockClear()

    Object.defineProperty(navigator, 'onLine', {
      value: true,
      configurable: true
    })

    mockFetch({})
  })

  it('renders collapsed indicator after mount', async () => {
    render(<SyncStatusPanel />)

    expect(await screen.findByText('Sync')).toBeInTheDocument()
    expect(screen.queryByText('Guild sync')).toBeNull()
  })

  it('names the sync button, focuses the panel and restores focus after Escape', async () => {
    render(<SyncStatusPanel />)
    const trigger = await screen.findByRole('button', {
      name: /open sync status panel/i
    })
    expect(trigger).toHaveTextContent('Sync')
    fireEvent.click(trigger)
    const collapse = await screen.findByRole('button', {
      name: /collapse sync status panel/i
    })
    await waitFor(() => expect(collapse).toHaveFocus())
    const focus = vi.spyOn(trigger, 'focus')
    fireEvent.keyDown(collapse, { key: 'Escape' })
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: /open sync status panel/i })
      ).toHaveFocus()
    )
    expect(focus).toHaveBeenCalledWith({ preventScroll: true })
    expect(screen.queryByRole('dialog', { name: /guild sync/i })).toBeNull()
  })

  it('hides the floating sync control while a corner dock is active', async () => {
    render(
      <CornerDockProvider>
        <RegisteredDockProbe />
        <SyncStatusPanel />
      </CornerDockProvider>
    )

    expect(await screen.findByText('dock active')).toBeInTheDocument()
    expect(screen.queryByText('Sync')).toBeNull()
  })

  it('moves the same check into the active header and distinguishes a failed check from an outage', async () => {
    mockGuildCode = 'GUILD'
    const requests = mockFetch({
      freshness: freshnessResponse(12),
      health: {
        ok: false,
        status: 503,
        json: async () => ({ state: 'red', summary: 'Status check failed' })
      }
    })
    render(
      <CornerDockProvider>
        <header>
          <StatusSlot layout="mobile" />
          <StatusSlot layout="desktop" />
        </header>
        <HostedStatusScope />
        <SyncStatusPanel />
      </CornerDockProvider>
    )
    const header = within(screen.getByRole('banner'))
    expect(
      await header.findByRole('button', { name: /open sync status panel/i })
    ).toBeVisible()
    expect(
      screen.getAllByRole('button', { name: /open sync status panel/i })
    ).toHaveLength(1)
    await expandPanel()
    expect(await screen.findByText('Service status unavailable')).toBeVisible()
    expect(screen.queryByText('Down')).toBeNull()
    expect(screen.getByText('Feeds current')).toBeVisible()
    const retry = screen.getByRole('button', { name: 'Check again' })
    requests.mockImplementation(async (url: string) =>
      url === '/api/health/status'
        ? {
            ok: true,
            json: async () => ({
              state: 'yellow',
              summary: 'Updates delayed across the service'
            })
          }
        : freshnessResponse(10)
    )
    fireEvent.click(retry)
    expect(
      await screen.findByText('Updates delayed across the service')
    ).toBeVisible()
    expect(screen.getByText('Degraded')).toBeVisible()
    expect(
      requests.mock.calls.every(([, init]) => init?.method !== 'POST')
    ).toBe(true)
  })
  it('keeps invalid service reports and failed guild checks out of the outage state', async () => {
    mockGuildCode = 'GUILD'
    mockFetch({
      freshness: syncFailed,
      health: { ok: true, json: async () => ({ state: 'blue' }) }
    })
    render(
      <CornerDockProvider>
        <HostedStatusScope />
        <SyncStatusPanel />
      </CornerDockProvider>
    )
    await expandPanel()
    expect(await screen.findByText('Service status unavailable')).toBeVisible()
    expect(screen.getByText('Update time unavailable')).toBeVisible()
    expect(screen.queryByText(/Feeds stopped|No data yet|^Down$/)).toBeNull()
  })
  it.each([
    [
      202,
      { success: true, skipped: 'sync_in_progress' },
      'A guild sync is already running.'
    ],
    [
      200,
      { success: true, partial: true },
      'Only part of the guild data was updated.'
    ],
    [
      429,
      { error: { metadata: { retryAfter: 73 } } },
      'Please wait 73 seconds before syncing again.'
    ],
    [
      500,
      { error: { metadata: { requiresNewKey: true } } },
      'Ask a guild leader to check the saved API key.'
    ],
    [
      503,
      {
        error: {
          message: 'Synthetic reset notice.',
          metadata: { resetPause: true }
        }
      },
      'Synthetic reset notice.'
    ]
  ] as const)(
    'never reports completion for a non-final response %s',
    async (status, body, notice) => {
      mockGuildCode = 'GUILD'
      const requests = mockFetch({
        freshness: freshnessResponse(120),
        sync: { status, ok: status < 300, json: async () => body }
      })
      render(<SyncStatusPanel />)
      await expandPanel()
      const sync = await screen.findByTitle('Click to sync guild data')
      fireEvent.click(sync)
      expect(await screen.findByText(notice)).toBeVisible()
      expect(mockToastSuccess).not.toHaveBeenCalled()
      expect(screen.queryByText('Sync completed')).toBeNull()
      expect(screen.getByText('Feeds current')).toBeVisible()
      if (status === 202 || status === 429) expect(sync).toBeDisabled()
      expect(
        requests.mock.calls.filter(([, init]) => init?.method === 'POST')
      ).toHaveLength(1)
    }
  )
  it('keeps one service check during guild resolution and aborts an old request before an account change', async () => {
    const requests = mockFetch({ freshness: freshnessResponse(120) })
    requests.mockImplementation(async (url: string) => {
      if (url === '/api/guild/trigger-sync') return new Promise(() => {})
      if (url === '/api/sync/freshness') return freshnessResponse(120)
      return {
        ok: true,
        json: async () => ({ state: 'green', summary: 'Last sync 2m ago' })
      }
    })
    const shell = () => (
      <CornerDockProvider>
        <HostedStatusScope />
        <SyncStatusPanel />
      </CornerDockProvider>
    )
    const { rerender } = render(shell())
    await screen.findByRole('button', { name: /Operational/ })
    mockGuildCode = 'GUILD'
    rerender(shell())
    await screen.findByRole('button', { name: /Up to date/ })
    await expandPanel()
    const sync = await screen.findByTitle('Click to sync guild data')
    fireEvent.click(sync)
    fireEvent.click(sync)
    const posts = requests.mock.calls.filter(
      ([, init]) => init?.method === 'POST'
    )
    expect(posts).toHaveLength(1)
    expect(posts[0]?.[1]?.signal?.aborted).toBe(false)
    mockGuildCode = 'OTHER'
    rerender(shell())
    expect(posts[0]?.[1]?.signal?.aborted).toBe(true)
    await screen.findByRole('button', { name: /Update time unavailable/i })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(
      requests.mock.calls.filter(([url]) => url === '/api/health/status')
    ).toHaveLength(1)
  })
  it('expands and triggers manual sync', async () => {
    mockGuildCode = 'GUILD'
    const fetchMock = mockFetch({})

    render(<SyncStatusPanel />)
    await expandPanel()

    const syncButton = await screen.findByTitle('Click to sync guild data')
    fireEvent.click(syncButton)

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/guild/trigger-sync',
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({ guild_code: 'GUILD', use_stored_key: true })
        })
      )
    )
    await waitFor(() => expect(mockToastError).toHaveBeenCalled())
  })

  it('aborts an IN-FLIGHT freshness poll before a hard navigation', async () => {
    mockGuildCode = 'GUILD'
    const fetchMock = vi.fn(
      (_input: RequestInfo | URL, _init?: RequestInit) =>
        new Promise(() => {}) as unknown as Promise<Response>
    )
    global.fetch = fetchMock as unknown as typeof fetch

    render(<SyncStatusPanel />)

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/sync/freshness',
        expect.objectContaining({ signal: expect.any(AbortSignal) })
      )
    )
    const init = fetchMock.mock.calls[0]?.[1] as { signal: AbortSignal }
    window.dispatchEvent(new Event('beforeunload'))

    expect(init.signal.aborted).toBe(true)
  })

  it('reports a stopped ingest feed even while offering a sync', async () => {
    mockGuildCode = 'GUILD'
    mockFetch({ freshness: freshnessResponse(5 * 24 * 60 * 60) })

    render(<SyncStatusPanel />)
    await expandPanel()

    expect(await screen.findByText('Feeds stopped')).toBeInTheDocument()
    expect(screen.getByText('Updates stopped')).toBeInTheDocument()
    expect(screen.getByText('5 days ago')).toBeInTheDocument()
  })

  it('does not let a successful button press claim the feed is healthy', async () => {
    mockGuildCode = 'GUILD'
    // A successful sync press is not evidence about ingest.
    mockFetch({
      freshness: freshnessResponse(5 * 24 * 60 * 60),
      sync: syncOk
    })

    render(<SyncStatusPanel />)
    await expandPanel()

    fireEvent.click(await screen.findByTitle('Click to sync guild data'))

    await waitFor(() => expect(mockToastSuccess).toHaveBeenCalled())
    expect(await screen.findByText('Sync completed')).toBeInTheDocument()
    expect(screen.getByText('Feeds stopped')).toBeInTheDocument()
    expect(screen.getByText('Updates stopped')).toBeInTheDocument()
  })

  it('never claims API degradation the way the old panel did on a healthy feed', async () => {
    mockGuildCode = 'GUILD'
    mockFetch({ freshness: freshnessResponse(120) })

    render(<SyncStatusPanel />)
    await expandPanel()

    expect(await screen.findByText('Feeds current')).toBeInTheDocument()
    expect(screen.getByText('Up to date')).toBeInTheDocument()
    expect(screen.queryByText(/API.+(?:down|degraded|unavailable)/i)).toBeNull()
  })

  it('surfaces a failed manual sync without touching the ingest verdict', async () => {
    mockGuildCode = 'GUILD'
    mockFetch({ freshness: freshnessResponse(120), sync: syncFailed })

    render(<SyncStatusPanel />)
    await expandPanel()

    fireEvent.click(await screen.findByTitle('Click to sync guild data'))

    await waitFor(() => expect(mockToastError).toHaveBeenCalled())
    expect(await screen.findByText('Sync failed')).toBeInTheDocument()
    expect(screen.getByText('Feeds current')).toBeInTheDocument()
    expect(screen.queryByText('Sync completed')).toBeNull()
  })
})
