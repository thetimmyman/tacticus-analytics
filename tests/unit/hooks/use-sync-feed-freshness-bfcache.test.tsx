import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, renderHook, waitFor } from '@testing-library/react'

/** `pagehide` also fires on entering the bfcache, so each request needs its own AbortController. */

vi.mock('@/app/lib/logging/client', () => ({
  createComponentLogger: () => ({ warn: vi.fn(), error: vi.fn() })
}))

import { useSyncFeedFreshness } from '@/app/lib/hooks/useSyncFeedFreshness'

function freshnessOk() {
  return {
    ok: true,
    status: 200,
    json: async () => ({
      feeds: [{ key: 'raid', ageSeconds: 120, cadenceSeconds: 3600 }],
      guildCode: 'GUILD'
    })
  }
}

describe('useSyncFeedFreshness — bfcache', () => {
  let fetchMock: ReturnType<typeof vi.fn>

  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    fetchMock = vi.fn(async () => freshnessOk())
    global.fetch = fetchMock as unknown as typeof fetch
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('polls with an unaborted signal after a pagehide/restore cycle', async () => {
    renderHook(() => useSyncFeedFreshness(true))

    await waitFor(() => expect(fetchMock).toHaveBeenCalled())

    window.dispatchEvent(new Event('pagehide'))
    fetchMock.mockClear()

    await act(async () => {
      await vi.advanceTimersByTimeAsync(120_000)
    })

    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
    const init = fetchMock.mock.calls[0]?.[1] as { signal: AbortSignal }
    expect(init.signal.aborted).toBe(false)
  })

  it('keeps a failed first read unknown after the next display tick', async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 503 })
    const { result } = renderHook(() => useSyncFeedFreshness(true))
    await act(async () => {
      await vi.advanceTimersByTimeAsync(15_001)
    })
    expect(result.current.readings).toEqual([])
    expect(result.current.unavailable).toBe(true)
    fetchMock.mockResolvedValue(freshnessOk())
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000)
    })
    expect(result.current.readings[0]?.status).toBe('current')
    expect(result.current.unavailable).toBe(false)
  })
  it('drops previous values on loss of access and while switching guilds', async () => {
    const { result, rerender } = renderHook(
      (guild: string) => useSyncFeedFreshness(true, guild),
      { initialProps: 'GUILD' }
    )
    await waitFor(() => expect(result.current.loaded).toBe(true))
    fetchMock.mockResolvedValue({ ok: false, status: 403 })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_001)
    })
    expect(result.current.readings).toEqual([])
    fetchMock.mockResolvedValue(freshnessOk())
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000)
    })
    expect(result.current.readings[0]?.status).toBe('current')
    rerender('OTHER')
    expect(result.current.readings).toEqual([])
    await act(async () => {
      await vi.advanceTimersByTimeAsync(200)
    })
    expect(result.current.readings).toEqual([])
  })
  it('does not rewrite an old reading when rechecking fails', async () => {
    const { result } = renderHook(() => useSyncFeedFreshness(true))
    await waitFor(() => expect(result.current.loaded).toBe(true))
    fetchMock.mockResolvedValue({ ok: false, status: 503 })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(75_000)
    })
    expect(result.current.unavailable).toBe(true)
    expect(result.current.readings[0]?.ageSeconds).toBeGreaterThanOrEqual(180)
  })
  it('still aborts a poll that is genuinely in flight', async () => {
    fetchMock.mockImplementation(
      () => new Promise(() => {}) as unknown as Promise<Response>
    )
    renderHook(() => useSyncFeedFreshness(true))

    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
    const init = fetchMock.mock.calls[0]?.[1] as { signal: AbortSignal }

    window.dispatchEvent(new Event('pagehide'))

    expect(init.signal.aborted).toBe(true)
  })
})
