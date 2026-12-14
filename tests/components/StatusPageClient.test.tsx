import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import StatusPageClient from '@/app/(public)/status/StatusPageClient'

interface DeferredResponse {
  promise: Promise<Response>
  resolve: (response: Response) => void
  reject: (reason?: unknown) => void
  signal?: AbortSignal
}

function createDeferredResponse(signal?: AbortSignal): DeferredResponse {
  let resolve!: (response: Response) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<Response>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject, signal }
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' }
  })
}

function healthyPayload(overrides: Record<string, unknown> = {}) {
  return {
    status: 'healthy',
    timestamp: '2026-12-13T12:00:00.000Z',
    checks: {
      database: {
        status: 'pass',
        responseTime: 12,
        details: { connected: true }
      },
      auth: { status: 'pass', responseTime: 8, details: { validated: true } },
      calculations: {
        status: 'pass',
        responseTime: 15,
        details: { probe: 'ok' }
      }
    },
    responseTime: 35,
    requestId: 'req-synthetic-1',
    ...overrides
  }
}

function degradedEmptyDatabasePayload(overrides: Record<string, unknown> = {}) {
  return {
    status: 'degraded',
    timestamp: '2026-12-13T12:01:00.000Z',
    checks: {
      database: { status: 'fail', responseTime: 24, details: {} },
      auth: { status: 'pass', responseTime: 9, details: { validated: true } },
      calculations: {
        status: 'pass',
        responseTime: 14,
        details: { probe: 'ok' }
      }
    },
    responseTime: 47,
    requestId: 'req-synthetic-2',
    ...overrides
  }
}

async function flushMicrotasks() {
  await act(async () => {
    await Promise.resolve()
    await Promise.resolve()
  })
}

describe('StatusPageClient', () => {
  const originalFetch = globalThis.fetch

  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-13T12:00:00.000Z'))
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
    globalThis.fetch = originalFetch
  })

  it('loads initial status, refreshes on the 30s interval, and cleans up on unmount', async () => {
    const requests: DeferredResponse[] = []
    const fetchMock = vi.fn((_input: RequestInfo | URL, init?: RequestInit) => {
      const deferred = createDeferredResponse(init?.signal ?? undefined)
      requests.push(deferred)
      return deferred.promise
    })
    globalThis.fetch = fetchMock as unknown as typeof fetch

    const { unmount } = render(<StatusPageClient />)

    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent(
      'Checking...'
    )
    expect(screen.getByRole('button', { name: /refresh/i })).toBeDisabled()
    expect(fetchMock).toHaveBeenCalledTimes(1)

    requests[0]!.resolve(jsonResponse(healthyPayload()))
    await flushMicrotasks()

    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent(
      'All Systems Operational'
    )
    expect(screen.getByText('Connected')).toBeInTheDocument()
    expect(screen.getByText('Operational')).toBeInTheDocument()
    const metrics = screen.getByRole('article', {
      name: 'Metrics & Token State'
    })
    expect(
      within(metrics).getByText('Calculations available')
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /refresh/i })).toBeEnabled()

    // Periodic 30s poll updates status when a new report arrives
    await act(async () => {
      vi.advanceTimersByTime(30_000)
    })
    expect(fetchMock).toHaveBeenCalledTimes(2)

    requests[1]!.resolve(jsonResponse(degradedEmptyDatabasePayload()))
    await flushMicrotasks()

    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent(
      'Partial Service Disruption'
    )

    // Start one more poll and unmount while it is in flight
    await act(async () => {
      vi.advanceTimersByTime(30_000)
    })
    expect(fetchMock).toHaveBeenCalledTimes(3)
    const inflightSignal = requests[2]!.signal

    unmount()

    expect(inflightSignal?.aborted).toBe(true)

    await act(async () => {
      vi.advanceTimersByTime(60_000)
    })
    expect(fetchMock).toHaveBeenCalledTimes(3)
  })

  it('keeps prior cards marked historical during connection loss and pending retry without reporting premature recovery', async () => {
    const requests: DeferredResponse[] = []
    const fetchMock = vi.fn((_input: RequestInfo | URL, init?: RequestInit) => {
      const deferred = createDeferredResponse(init?.signal ?? undefined)
      requests.push(deferred)
      return deferred.promise
    })
    globalThis.fetch = fetchMock as unknown as typeof fetch

    render(<StatusPageClient />)

    // 1. Initial healthy load
    requests[0]!.resolve(jsonResponse(healthyPayload()))
    await flushMicrotasks()

    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent(
      'All Systems Operational'
    )
    expect(screen.queryByText(/historical/i)).not.toBeInTheDocument()

    // 2. Scheduled poll loses connection
    await act(async () => {
      vi.advanceTimersByTime(30_000)
    })
    expect(fetchMock).toHaveBeenCalledTimes(2)

    requests[1]!.resolve(jsonResponse({ error: 'upstream down' }, 503))
    await flushMicrotasks()

    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent(
      'Unable to connect'
    )
    expect(
      screen.queryByText('All Systems Operational')
    ).not.toBeInTheDocument()
    expect(
      screen.getByText(/^Last confirmed .* \(historical\)$/)
    ).toBeInTheDocument()
    expect(
      screen.getByText('Historical — last confirmed report')
    ).toBeInTheDocument()
    for (const serviceName of [
      'Database',
      'Authentication',
      'Metrics & Token State'
    ]) {
      const card = screen.getByRole('article', { name: serviceName })
      expect(within(card).getByText('Historical')).toBeInTheDocument()
      expect(within(card).getByText(/\(last known\)$/)).toBeInTheDocument()
    }
    expect(screen.getByRole('button', { name: /refresh/i })).toBeEnabled()

    // 3. Manual retry held open — must NOT announce All Systems Operational yet
    fireEvent.click(screen.getByRole('button', { name: /refresh/i }))
    expect(fetchMock).toHaveBeenCalledTimes(3)

    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent(
      'Reconnecting...'
    )
    expect(
      screen.queryByText('All Systems Operational')
    ).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /refresh/i })).toBeDisabled()
    expect(
      screen.getByText(/^Last confirmed .* \(historical\)$/)
    ).toBeInTheDocument()
    for (const serviceName of [
      'Database',
      'Authentication',
      'Metrics & Token State'
    ]) {
      const card = screen.getByRole('article', { name: serviceName })
      expect(within(card).getByText('Historical')).toBeInTheDocument()
    }

    // 4. Recovery completes cleanly
    requests[2]!.resolve(
      jsonResponse(healthyPayload({ requestId: 'req-recovered' }))
    )
    await flushMicrotasks()

    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent(
      'All Systems Operational'
    )
    expect(screen.queryByText(/historical/i)).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /refresh/i })).toBeEnabled()
  })

  it('ignores out-of-order older healthy and failed responses after a newer poll completes', async () => {
    const requests: DeferredResponse[] = []
    const fetchMock = vi.fn((_input: RequestInfo | URL, init?: RequestInit) => {
      const deferred = createDeferredResponse(init?.signal ?? undefined)
      requests.push(deferred)
      return deferred.promise
    })
    globalThis.fetch = fetchMock as unknown as typeof fetch

    render(<StatusPageClient />)

    // Initial load completes cleanly
    requests[0]!.resolve(jsonResponse(healthyPayload()))
    await flushMicrotasks()

    // Wait 20s, then trigger a manual refresh (Request 1) that stays pending
    await act(async () => {
      vi.advanceTimersByTime(20_000)
    })
    fireEvent.click(screen.getByRole('button', { name: /refresh/i }))
    expect(fetchMock).toHaveBeenCalledTimes(2)

    // 10s later (before the 15s request timeout), the 30s interval starts Request 2
    await act(async () => {
      vi.advanceTimersByTime(10_000)
    })
    expect(fetchMock).toHaveBeenCalledTimes(3)

    // Newer Request 2 resolves first with a degraded status
    requests[2]!.resolve(jsonResponse(degradedEmptyDatabasePayload()))
    await flushMicrotasks()

    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent(
      'Partial Service Disruption'
    )
    expect(screen.getByRole('button', { name: /refresh/i })).toBeEnabled()

    // Older Request 1 resolves later with healthy — must NOT erase newer degradation
    requests[1]!.resolve(jsonResponse(healthyPayload()))
    await flushMicrotasks()

    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent(
      'Partial Service Disruption'
    )
    expect(
      screen.queryByText('All Systems Operational')
    ).not.toBeInTheDocument()

    // Wait 20s, start manual Request 3 (slow), then overlap 10s later with Request 4 (newer healthy)
    await act(async () => {
      vi.advanceTimersByTime(20_000)
    })
    fireEvent.click(screen.getByRole('button', { name: /refresh/i }))
    expect(fetchMock).toHaveBeenCalledTimes(4)

    await act(async () => {
      vi.advanceTimersByTime(10_000)
    })
    expect(fetchMock).toHaveBeenCalledTimes(5)

    // Newer Request 4 resolves healthy first
    requests[4]!.resolve(
      jsonResponse(healthyPayload({ requestId: 'req-latest' }))
    )
    await flushMicrotasks()

    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent(
      'All Systems Operational'
    )

    // Older Request 3 rejects late — must NOT replace newer healthy with an error
    requests[3]!.reject(new Error('late network error'))
    await flushMicrotasks()

    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent(
      'All Systems Operational'
    )
    expect(screen.queryByText('Unable to connect')).not.toBeInTheDocument()
  })

  it('reports a timeout failure and marks prior cards historical before the next 30s poll starts', async () => {
    const requests: DeferredResponse[] = []
    const fetchMock = vi.fn((_input: RequestInfo | URL, init?: RequestInit) => {
      const deferred = createDeferredResponse(init?.signal ?? undefined)
      requests.push(deferred)
      return deferred.promise
    })
    globalThis.fetch = fetchMock as unknown as typeof fetch

    render(<StatusPageClient />)

    // Initial healthy report
    requests[0]!.resolve(jsonResponse(healthyPayload()))
    await flushMicrotasks()
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent(
      'All Systems Operational'
    )

    // Next 30s poll hangs past the 15s per-request timeout
    await act(async () => {
      vi.advanceTimersByTime(30_000)
    })
    expect(fetchMock).toHaveBeenCalledTimes(2)

    await act(async () => {
      vi.advanceTimersByTime(15_000)
    })

    expect(requests[1]!.signal?.aborted).toBe(true)
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent(
      'Unable to connect'
    )
    expect(
      screen.queryByText('All Systems Operational')
    ).not.toBeInTheDocument()
    expect(
      screen.getByText('Historical — last confirmed report')
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /refresh/i })).toBeEnabled()

    // Even if the timed-out request later resolves with healthy, it is ignored
    requests[1]!.resolve(jsonResponse(healthyPayload()))
    await flushMicrotasks()
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent(
      'Unable to connect'
    )

    // Subsequent poll at the 30s mark stays pending (Reconnecting...) until confirmed
    await act(async () => {
      vi.advanceTimersByTime(15_000)
    })
    expect(fetchMock).toHaveBeenCalledTimes(3)
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent(
      'Reconnecting...'
    )
    expect(
      screen.queryByText('All Systems Operational')
    ).not.toBeInTheDocument()
  })

  it('shows a finished generic failure label when a completed failed check has empty public details', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(jsonResponse(degradedEmptyDatabasePayload()))
    globalThis.fetch = fetchMock as unknown as typeof fetch

    render(<StatusPageClient />)
    await flushMicrotasks()

    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent(
      'Partial Service Disruption'
    )

    const databaseCard = screen.getByRole('article', { name: 'Database' })
    expect(within(databaseCard).getByText('Check failed')).toBeInTheDocument()
    expect(
      within(databaseCard).queryByText('Checking...')
    ).not.toBeInTheDocument()
    expect(screen.queryByText('Checking...')).not.toBeInTheDocument()
  })

  it('preserves sanitized public probe details when provided on a failed check', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse(
        degradedEmptyDatabasePayload({
          checks: {
            database: {
              status: 'pass',
              responseTime: 10,
              details: { connected: true }
            },
            auth: {
              status: 'pass',
              responseTime: 8,
              details: { validated: true }
            },
            calculations: {
              status: 'fail',
              responseTime: 22,
              details: { failedProbe: 'token_state' }
            }
          }
        })
      )
    )
    globalThis.fetch = fetchMock as unknown as typeof fetch

    render(<StatusPageClient />)
    await flushMicrotasks()

    const metricsCard = screen.getByRole('article', {
      name: 'Metrics & Token State'
    })
    expect(
      within(metricsCard).getByText('Failed probe: token_state')
    ).toBeInTheDocument()
  })

  it('does not leave service cards showing Checking... after an initial connection failure', async () => {
    const requests: DeferredResponse[] = []
    const fetchMock = vi.fn((_input: RequestInfo | URL, init?: RequestInit) => {
      const deferred = createDeferredResponse(init?.signal ?? undefined)
      requests.push(deferred)
      return deferred.promise
    })
    globalThis.fetch = fetchMock as unknown as typeof fetch

    render(<StatusPageClient />)

    requests[0]!.reject(new Error('Network unavailable'))
    await flushMicrotasks()

    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent(
      'Unable to connect'
    )
    expect(screen.queryByText('Checking...')).not.toBeInTheDocument()
    expect(screen.getAllByText('Unavailable')).toHaveLength(3)

    // Retrying from initial failure shows Reconnecting... until confirmed
    fireEvent.click(screen.getByRole('button', { name: /refresh/i }))
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent(
      'Reconnecting...'
    )
    expect(
      screen.queryByText('All Systems Operational')
    ).not.toBeInTheDocument()
  })
  it('keeps a manual check in keyboard order while the refresh button is disabled', async () => {
    globalThis.fetch = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(healthyPayload()))
      .mockResolvedValueOnce(jsonResponse({}, 503))
    render(<StatusPageClient />)
    await flushMicrotasks()
    const refresh = screen.getByRole('button', { name: /refresh/i })
    refresh.focus()
    fireEvent.click(refresh, { detail: 0 })
    await flushMicrotasks()
    expect(screen.getByRole('heading', { level: 1 })).toHaveFocus()
    expect(refresh).toBeEnabled()
  })

  it('uses the report time, counts a cached sample once and keeps zero millisecond readings', async () => {
    const first = healthyPayload({
      timestamp: '2026-12-13T11:59:59Z',
      responseTime: 0
    })
    globalThis.fetch = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(first))
      .mockResolvedValueOnce(
        jsonResponse({ ...first, requestId: 'another-sample' })
      )
      .mockResolvedValueOnce(jsonResponse(degradedEmptyDatabasePayload()))
    render(<StatusPageClient />)
    await flushMicrotasks()
    const reportTime = screen.getByText(/^Checked /)
    expect(reportTime).toHaveAttribute('dateTime', first.timestamp)
    expect(screen.getByText('0 ms')).toBeTruthy()
    expect(screen.queryByText('N/A')).toBeNull()
    expect(screen.queryByText('Environment')).toBeNull()
    const refresh = screen.getByRole('button', { name: /refresh/i })
    fireEvent.click(refresh)
    await flushMicrotasks()
    expect(screen.queryByText(/Recent reports/)).toBeNull()
    fireEvent.click(refresh)
    await flushMicrotasks()
    fireEvent.click(screen.getByText('Recent reports'))
    const samples = screen.getByRole('list', { name: 'Reports on this page' })
    const rows = within(samples).getAllByRole('listitem')
    expect(rows).toHaveLength(2)
    expect(rows[0]?.textContent).toContain('Disruption')
    expect(rows[1]?.textContent).toContain('0 ms')
  })
  it('retains only the ten most recent distinct reports from this visit', async () => {
    let i = 0
    globalThis.fetch = vi.fn(async () =>
      jsonResponse(
        healthyPayload({
          timestamp: new Date(Date.now() + i++ * 30000).toISOString()
        })
      )
    )
    render(<StatusPageClient />)
    await flushMicrotasks()
    for (let n = 0; n < 12; n++) {
      fireEvent.click(screen.getByRole('button', { name: /refresh/i }))
      await flushMicrotasks()
    }
    fireEvent.click(screen.getByText('Recent reports'))
    const samples = screen.getByRole('list', { name: 'Reports on this page' })
    expect(within(samples).getAllByRole('listitem')).toHaveLength(10)
    expect(samples.querySelector('time')?.dateTime).toBe(
      new Date(Date.now() + 12 * 30000).toISOString()
    )
  })
  it('keeps the previous status historical if the latest report cannot be read', async () => {
    globalThis.fetch = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(healthyPayload()))
      .mockResolvedValueOnce(
        jsonResponse({ status: 'healthy', checks: {}, timestamp: 'unreadable' })
      )
    render(<StatusPageClient />)
    await flushMicrotasks()
    fireEvent.click(screen.getByRole('button', { name: /refresh/i }))
    await flushMicrotasks()
    expect(screen.getByText('Historical — last confirmed report')).toBeTruthy()
    expect(screen.queryByText('All Systems Operational')).toBeNull()
    expect(screen.getByText('Connected (last known)')).toBeTruthy()
  })
  it('explains additional service issues without printing diagnostics or private fields', async () => {
    const sample = healthyPayload()
    const payload = {
      ...sample,
      status: 'degraded',
      checks: {
        ...sample.checks,
        writeQueue: {
          status: 'fail',
          details: { error: 'sample note for staff' }
        }
      },
      environment: 'example deployment'
    }
    globalThis.fetch = vi.fn().mockResolvedValueOnce(jsonResponse(payload))
    render(<StatusPageClient />)
    await flushMicrotasks()
    expect(screen.getByText('Pending updates')).toBeTruthy()
    expect(
      screen.queryByText(/sample note for staff|example deployment/)
    ).toBeNull()
  })
})
