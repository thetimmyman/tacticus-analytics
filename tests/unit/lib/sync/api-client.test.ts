import { afterEach, describe, expect, it, vi } from 'vitest'

import { fetchWithAbortTimeout } from '@/app/lib/sync/api-client'

describe('fetchWithAbortTimeout', () => {
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  const installHangingFetch = () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        (_url: string, init?: RequestInit) =>
          new Promise<Response>((_, reject) => {
            init?.signal?.addEventListener(
              'abort',
              () => {
                const error = new Error('aborted by caller')
                error.name = 'AbortError'
                reject(error)
              },
              { once: true }
            )
          })
      )
    )
  }

  it('preserves a native AbortError by default', async () => {
    vi.useFakeTimers()
    installHangingFetch()

    const request = fetchWithAbortTimeout(
      'https://example.test',
      {},
      50,
      'example response'
    )
    const rejection = expect(request).rejects.toMatchObject({
      name: 'AbortError',
      message: 'aborted by caller'
    })

    await vi.advanceTimersByTimeAsync(50)
    await rejection
  })

  it('converts an AbortError only when the caller opts in', async () => {
    vi.useFakeTimers()
    installHangingFetch()

    const request = fetchWithAbortTimeout(
      'https://example.test',
      {},
      75,
      'example response',
      { convertAbortToTimeoutError: true }
    )
    const rejection = expect(request).rejects.toThrow(
      'Request timed out after 75ms'
    )

    await vi.advanceTimersByTimeAsync(75)
    await rejection
  })

  // Headers take 40 ms of a 60 ms limit. The body never ends, even when aborted.
  it.each([
    ['separately by default', {}, 100],
    ['together with limitCoversBody', { limitCoversBody: true }, 60]
  ])('limits headers and body %s', async (_name, behavior, endsAt) => {
    vi.useFakeTimers()
    const aborted = vi.fn()
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init?: RequestInit) => {
        init?.signal?.addEventListener('abort', aborted)
        await new Promise((resolve) => setTimeout(resolve, 40))
        return { ok: true, status: 200, json: () => new Promise(() => {}) }
      })
    )

    const failed = vi.fn()
    void fetchWithAbortTimeout(
      'https://example.test',
      {},
      60,
      'example response',
      behavior
    )
      .then((response) => response.json())
      .catch(failed)

    await vi.advanceTimersByTimeAsync(endsAt - 1)
    expect(aborted).not.toHaveBeenCalled()
    expect(failed).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(aborted).toHaveBeenCalledTimes(1)
    expect(failed).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'TimeoutError' })
    )
  })

  it('ends a body that nobody reads when the limit covers it', async () => {
    vi.useFakeTimers()
    const aborted = vi.fn()
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init?: RequestInit) => {
        init?.signal?.addEventListener('abort', aborted)
        return { ok: false, status: 404 }
      })
    )

    await fetchWithAbortTimeout(
      'https://example.test',
      {},
      60,
      'example response',
      { limitCoversBody: true }
    )
    await vi.advanceTimersByTimeAsync(59)
    expect(aborted).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(aborted).toHaveBeenCalledTimes(1)
  })
})
